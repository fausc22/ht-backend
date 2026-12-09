import mariadb from 'mariadb';
import type { PrismaClient } from '../../generated/prisma/client.js';
import { parseDatabaseUrl } from '../../infrastructure/database/url.js';
import { normalizeEmail } from '../../shared/email.js';
import { createUuidV7 } from '../../shared/uuid-v7.js';
import { hashPassword } from './credentials.js';
import { evaluatePasswordPolicy } from './password-policy.js';

export const BOOTSTRAP_LOCK_NAME = 'erp_ht_bootstrap_technical_admin';
export const BOOTSTRAP_ALLOWED_HOST = '127.0.0.1';
export const BOOTSTRAP_ALLOWED_PORT = 3307;
export const BOOTSTRAP_ALLOWED_DATABASE = 'erp_ht_dev';

export type BootstrapFailure =
  | 'production_env'
  | 'unauthorized_target'
  | 'invalid_email'
  | 'weak_password'
  | 'password_mismatch'
  | 'admin_exists'
  | 'email_exists'
  | 'lock_unavailable';

export class BootstrapError extends Error {
  readonly code: BootstrapFailure;

  constructor(code: BootstrapFailure, message: string) {
    super(message);
    this.name = 'BootstrapError';
    this.code = code;
  }
}

export interface BootstrapTarget {
  host: string;
  port: number;
  database: string;
}

export function describeBootstrapTarget(databaseUrl: string): BootstrapTarget {
  const parsed = parseDatabaseUrl(databaseUrl, 'DATABASE_URL');
  return { host: parsed.host, port: parsed.port, database: parsed.database };
}

/** Real CLI gate: only the local development schema is allowed. */
export function assertBootstrapCliTarget(input: {
  nodeEnv: string;
  databaseUrl: string;
}): BootstrapTarget {
  if (input.nodeEnv === 'production') {
    throw new BootstrapError('production_env', 'Bootstrap is not allowed in production.');
  }

  const target = describeBootstrapTarget(input.databaseUrl);
  if (
    target.host !== BOOTSTRAP_ALLOWED_HOST ||
    target.port !== BOOTSTRAP_ALLOWED_PORT ||
    target.database !== BOOTSTRAP_ALLOWED_DATABASE
  ) {
    throw new BootstrapError(
      'unauthorized_target',
      `Bootstrap CLI only accepts ${BOOTSTRAP_ALLOWED_HOST}:${BOOTSTRAP_ALLOWED_PORT}/${BOOTSTRAP_ALLOWED_DATABASE}.`,
    );
  }

  return target;
}

export interface BootstrapCreateInput {
  email: string;
  password: string;
  passwordConfirmation: string;
  firstName?: string;
  lastName?: string;
}

export interface BootstrapCreateResult {
  publicId: string;
  email: string;
}

/**
 * Creates the first technical administrator. Callable from tests against
 * `erp_ht_test` without the CLI destination gate.
 *
 * Mutual exclusion uses MySQL `GET_LOCK` on a dedicated connection (Prisma
 * interactive transactions do not reliably pin advisory locks to the same
 * pooled connection under the MariaDB adapter).
 */
export async function createFirstTechnicalAdmin(
  prisma: PrismaClient,
  input: BootstrapCreateInput,
  options: { databaseUrl: string },
): Promise<BootstrapCreateResult> {
  let email: string;
  try {
    email = normalizeEmail(input.email);
  } catch {
    throw new BootstrapError('invalid_email', 'Email is invalid.');
  }

  if (input.password !== input.passwordConfirmation) {
    throw new BootstrapError('password_mismatch', 'Password confirmation does not match.');
  }

  const policy = evaluatePasswordPolicy(input.password);
  if (!policy.ok) {
    throw new BootstrapError('weak_password', policy.message);
  }

  const passwordHash = await hashPassword(input.password);
  const parsed = parseDatabaseUrl(options.databaseUrl, 'DATABASE_URL');
  const lockConnection = await mariadb.createConnection({
    host: parsed.host,
    port: parsed.port,
    user: parsed.user,
    password: parsed.password,
    database: parsed.database,
  });

  try {
    const lockRows = await lockConnection.query<Array<{ acquired: number | bigint | null }>>(
      'SELECT GET_LOCK(?, 10) AS acquired',
      [BOOTSTRAP_LOCK_NAME],
    );
    const acquired = lockRows[0]?.acquired;
    if (acquired === null || acquired === undefined || Number(acquired) !== 1) {
      throw new BootstrapError(
        'lock_unavailable',
        'Could not acquire the bootstrap lock. Try again.',
      );
    }

    try {
      return await prisma.$transaction(async (tx) => {
        const adminCount = await tx.administradorTecnico.count();
        if (adminCount > 0) {
          throw new BootstrapError('admin_exists', 'A technical administrator already exists.');
        }

        const existing = await tx.usuario.findUnique({ where: { email } });
        if (existing !== null) {
          throw new BootstrapError(
            'email_exists',
            'A user with that email already exists and will not be elevated.',
          );
        }

        const publicId = createUuidV7();
        const user = await tx.usuario.create({
          data: {
            publicId,
            email,
            firstName: input.firstName ?? 'Admin',
            lastName: input.lastName ?? 'Técnico',
            passwordHash,
            credentialsUpdatedAt: new Date(),
            technicalAdmin: { create: {} },
          },
        });

        return { publicId: user.publicId, email: user.email };
      });
    } finally {
      await lockConnection.query('SELECT RELEASE_LOCK(?) AS released', [BOOTSTRAP_LOCK_NAME]);
    }
  } finally {
    await lockConnection.end();
  }
}
