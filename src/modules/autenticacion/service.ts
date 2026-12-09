import type { Prisma, PrismaClient } from '../../generated/prisma/client.js';
import { HttpError, httpErrors } from '../../core/errors/http-error.js';
import {
  PERSISTENCE_UNAVAILABLE_DETAIL,
  toPersistenceError,
} from '../../infrastructure/database/errors.js';
import { normalizeEmail } from '../../shared/email.js';
import type { AuthRateLimiter } from './auth-rate-limit.js';
import type { Clock } from './clock.js';
import {
  createDummyPasswordHash,
  hashPassword,
  needsRehash,
  verifyPassword,
  type HashRunner,
} from './credentials.js';
import { deriveCsrfToken, type CsrfSecrets, verifyCsrfToken } from './csrf.js';
import { evaluatePasswordPolicy, PASSWORD_MAX_CODE_POINTS } from './password-policy.js';
import {
  createSessionRecord,
  credentialsInvalidateSession,
  findSessionByTokenHash,
  isSessionTemporallyValid,
  revokeAllUserSessions,
  revokeSession,
  touchSessionActivity,
  type SessionPolicy,
  type SessionRow,
} from './sessions.js';
import { hashSessionToken, isSessionTokenFormat } from './tokens.js';
import { recordInTransaction, recordSecurityEvent } from '../auditoria/index.js';
import type { AuthenticatedIdentity, PublicUser, SessionRevocationReason } from './types.js';

type TxClient = Prisma.TransactionClient;

export interface AuthServiceDeps {
  readonly prisma: PrismaClient;
  readonly clock: Clock;
  readonly sessionPolicy: SessionPolicy;
  readonly csrfSecrets: CsrfSecrets;
  readonly hashRunner: HashRunner;
  readonly rateLimiter: AuthRateLimiter;
  readonly dummyPasswordHash: string;
}

export interface LoginResult {
  readonly user: PublicUser;
  readonly csrfToken: string;
  readonly sessionToken: string;
  readonly expiresAt: Date;
}

export interface ChangePasswordResult {
  readonly csrfToken: string;
  readonly sessionToken: string;
  readonly expiresAt: Date;
}

interface LockedUser {
  id: bigint;
  publicId: string;
  email: string;
  firstName: string;
  lastName: string;
  passwordHash: string | null;
  credentialsUpdatedAt: Date | null;
  mustChangePassword: boolean;
  active: boolean;
  technicalAdmin: boolean;
}

async function withPersistence<T>(work: () => Promise<T>): Promise<T> {
  try {
    return await work();
  } catch (error) {
    if (error instanceof HttpError) {
      throw error;
    }
    throw httpErrors.serviceUnavailable(PERSISTENCE_UNAVAILABLE_DETAIL, {
      cause: toPersistenceError(error),
    });
  }
}

function toPublicUser(user: LockedUser): PublicUser {
  return {
    id: user.publicId,
    email: user.email,
    firstName: user.firstName,
    lastName: user.lastName,
    technicalAdmin: user.technicalAdmin,
    mustChangePassword: user.mustChangePassword,
  };
}

async function lockUserById(tx: TxClient, userId: bigint): Promise<LockedUser | null> {
  const rows = await tx.$queryRaw<
    Array<{
      id: bigint;
      publicId: string;
      email: string;
      firstName: string;
      lastName: string;
      passwordHash: string | null;
      credentialsUpdatedAt: Date | null;
      mustChangePassword: number | boolean;
      active: number | boolean;
      technicalAdmin: number | boolean;
    }>
  >`
    SELECT
      u.id,
      u.id_publico AS publicId,
      u.email,
      u.nombre AS firstName,
      u.apellido AS lastName,
      u.hash_contrasena AS passwordHash,
      u.credenciales_actualizadas_en AS credentialsUpdatedAt,
      u.debe_cambiar_contrasena AS mustChangePassword,
      u.activo AS active,
      CASE WHEN a.usuario_id IS NULL THEN 0 ELSE 1 END AS technicalAdmin
    FROM usuarios u
    LEFT JOIN administradores_tecnicos a ON a.usuario_id = u.id
    WHERE u.id = ${userId}
    FOR UPDATE
  `;

  const row = rows[0];
  if (!row) {
    return null;
  }

  return {
    id: row.id,
    publicId: row.publicId,
    email: row.email,
    firstName: row.firstName,
    lastName: row.lastName,
    passwordHash: row.passwordHash,
    credentialsUpdatedAt: row.credentialsUpdatedAt,
    mustChangePassword: Boolean(row.mustChangePassword),
    active: Boolean(row.active),
    technicalAdmin: Boolean(row.technicalAdmin),
  };
}

async function lockUserByEmail(tx: TxClient, email: string): Promise<LockedUser | null> {
  const rows = await tx.$queryRaw<
    Array<{
      id: bigint;
      publicId: string;
      email: string;
      firstName: string;
      lastName: string;
      passwordHash: string | null;
      credentialsUpdatedAt: Date | null;
      mustChangePassword: number | boolean;
      active: number | boolean;
      technicalAdmin: number | boolean;
    }>
  >`
    SELECT
      u.id,
      u.id_publico AS publicId,
      u.email,
      u.nombre AS firstName,
      u.apellido AS lastName,
      u.hash_contrasena AS passwordHash,
      u.credenciales_actualizadas_en AS credentialsUpdatedAt,
      u.debe_cambiar_contrasena AS mustChangePassword,
      u.activo AS active,
      CASE WHEN a.usuario_id IS NULL THEN 0 ELSE 1 END AS technicalAdmin
    FROM usuarios u
    LEFT JOIN administradores_tecnicos a ON a.usuario_id = u.id
    WHERE u.email = ${email}
    FOR UPDATE
  `;

  const row = rows[0];
  if (!row) {
    return null;
  }

  return {
    id: row.id,
    publicId: row.publicId,
    email: row.email,
    firstName: row.firstName,
    lastName: row.lastName,
    passwordHash: row.passwordHash,
    credentialsUpdatedAt: row.credentialsUpdatedAt,
    mustChangePassword: Boolean(row.mustChangePassword),
    active: Boolean(row.active),
    technicalAdmin: Boolean(row.technicalAdmin),
  };
}

export class AuthService {
  constructor(private readonly deps: AuthServiceDeps) {}

  async login(input: {
    email: string;
    password: string;
    ip: string;
    requestId: string;
  }): Promise<LoginResult> {
    let email: string;
    try {
      email = normalizeEmail(input.email);
    } catch {
      throw httpErrors.validation([{ path: 'body.email', message: 'Invalid email.' }]);
    }

    if ([...input.password].length > PASSWORD_MAX_CODE_POINTS) {
      throw httpErrors.validation([
        {
          path: 'body.password',
          message: `Password must be at most ${PASSWORD_MAX_CODE_POINTS} characters.`,
        },
      ]);
    }

    this.deps.rateLimiter.assertLoginAllowed(input.ip, email);

    const user = await withPersistence(() =>
      this.deps.prisma.usuario.findUnique({
        where: { email },
        include: { technicalAdmin: true },
      }),
    );

    const passwordHash = user?.passwordHash ?? this.deps.dummyPasswordHash;
    const passwordOk = await verifyPassword(passwordHash, input.password, this.deps.hashRunner);

    if (!user || !user.active || user.passwordHash === null || !passwordOk) {
      this.deps.rateLimiter.recordLoginAttempt(input.ip, email, false);
      await recordSecurityEvent(this.deps.prisma, {
        actorUserId: user?.id ?? null,
        action: 'auth.login.failure',
        resourceType: 'auth',
        after: { email, outcome: 'failure' },
        requestId: input.requestId,
        occurredAt: this.deps.clock(),
      });
      throw httpErrors.unauthorized('Invalid email or password.');
    }

    let rehashValue: string | undefined;
    if (needsRehash(user.passwordHash)) {
      rehashValue = await hashPassword(input.password, this.deps.hashRunner);
    }

    const verifiedHash = user.passwordHash;

    const result = await withPersistence(() =>
      this.deps.prisma.$transaction(async (tx) => {
        const locked = await lockUserByEmail(tx, email);
        if (
          locked === null ||
          !locked.active ||
          locked.passwordHash === null ||
          locked.passwordHash !== verifiedHash
        ) {
          throw httpErrors.unauthorized('Invalid email or password.');
        }

        if (rehashValue !== undefined && locked.passwordHash === verifiedHash) {
          await tx.usuario.update({
            where: { id: locked.id },
            data: { passwordHash: rehashValue },
          });
        }

        const now = this.deps.clock();
        const created = await createSessionRecord(tx, locked.id, now, this.deps.sessionPolicy);
        await recordInTransaction(tx, {
          actorUserId: locked.id,
          action: 'auth.login.success',
          resourceType: 'auth',
          resourcePublicId: locked.publicId,
          after: { email: locked.email, outcome: 'success' },
          requestId: input.requestId,
          occurredAt: now,
        });
        return {
          user: toPublicUser(locked),
          csrfToken: deriveCsrfToken(created.token, this.deps.csrfSecrets.current),
          sessionToken: created.token,
          expiresAt: created.session.expiresAt,
        };
      }),
    );

    this.deps.rateLimiter.recordLoginAttempt(input.ip, email, true);
    return result;
  }

  async resolveIdentity(sessionToken: string | undefined): Promise<AuthenticatedIdentity | null> {
    if (sessionToken === undefined || !isSessionTokenFormat(sessionToken)) {
      return null;
    }

    const tokenHash = hashSessionToken(sessionToken);
    const session = await withPersistence(() =>
      findSessionByTokenHash(this.deps.prisma, tokenHash),
    );
    if (session === null) {
      return null;
    }

    const now = this.deps.clock();
    if (!isSessionTemporallyValid(session, now, this.deps.sessionPolicy)) {
      return null;
    }

    const user = await withPersistence(() =>
      this.deps.prisma.usuario.findUnique({
        where: { id: session.userId },
        include: { technicalAdmin: true },
      }),
    );

    if (user === null || !user.active) {
      return null;
    }

    if (credentialsInvalidateSession(session.createdAt, user.credentialsUpdatedAt)) {
      return null;
    }

    const touch = await withPersistence(() =>
      touchSessionActivity(this.deps.prisma, session, now, this.deps.sessionPolicy),
    );
    if (touch === 'invalid') {
      return null;
    }

    return {
      userId: user.id,
      publicId: user.publicId,
      email: user.email,
      firstName: user.firstName,
      lastName: user.lastName,
      technicalAdmin: user.technicalAdmin !== null,
      mustChangePassword: user.mustChangePassword,
      sessionId: session.id,
      sessionToken,
    };
  }

  csrfTokenFor(sessionToken: string): string {
    return deriveCsrfToken(sessionToken, this.deps.csrfSecrets.current);
  }

  assertCsrf(sessionToken: string, presented: string | undefined): void {
    if (presented === undefined || presented.length === 0) {
      throw httpErrors.forbidden('CSRF token is required.');
    }
    if (!verifyCsrfToken(sessionToken, presented, this.deps.csrfSecrets)) {
      throw httpErrors.forbidden('CSRF token is invalid.');
    }
  }

  async logout(sessionId: bigint, requestId: string, actorUserId?: bigint): Promise<void> {
    const now = this.deps.clock();
    await withPersistence(async () => {
      await revokeSession(this.deps.prisma, sessionId, now, 'logout');
      await recordSecurityEvent(this.deps.prisma, {
        actorUserId: actorUserId ?? null,
        action: 'auth.logout',
        resourceType: 'session',
        after: { outcome: 'success' },
        requestId,
        occurredAt: now,
      });
    });
  }

  async logoutAll(userId: bigint, requestId: string): Promise<number> {
    const now = this.deps.clock();
    return withPersistence(() =>
      this.deps.prisma.$transaction(async (tx) => {
        const locked = await lockUserById(tx, userId);
        if (locked === null) {
          throw httpErrors.unauthorized('Authentication required.');
        }
        const count = await revokeAllUserSessions(tx, userId, now, 'logout_all');
        await recordInTransaction(tx, {
          actorUserId: userId,
          action: 'auth.logout_all',
          resourceType: 'session',
          resourcePublicId: locked.publicId,
          after: { outcome: 'success' },
          requestId,
          occurredAt: now,
        });
        return count;
      }),
    );
  }

  async noteSecurityDenial(input: {
    actorUserId: bigint;
    requestId: string;
    reason: string;
    companyId?: bigint | null;
  }): Promise<void> {
    await recordSecurityEvent(this.deps.prisma, {
      actorUserId: input.actorUserId,
      companyId: input.companyId ?? null,
      action: 'authz.permission_denied',
      resourceType: 'auth',
      after: { outcome: 'denied', reason: input.reason },
      requestId: input.requestId,
      occurredAt: this.deps.clock(),
    });
  }

  /** Administrative or deactivation revocation of every active session. */
  async revokeAllSessionsForUser(
    userId: bigint,
    reason: Extract<SessionRevocationReason, 'admin_revoke' | 'user_deactivated'>,
    tx?: TxClient,
  ): Promise<number> {
    const now = this.deps.clock();
    const client = tx ?? this.deps.prisma;
    return withPersistence(() => revokeAllUserSessions(client, userId, now, reason));
  }

  async changePassword(input: {
    identity: AuthenticatedIdentity;
    currentPassword: string;
    newPassword: string;
    requestId: string;
  }): Promise<ChangePasswordResult> {
    const policy = evaluatePasswordPolicy(input.newPassword);
    if (!policy.ok) {
      throw httpErrors.validation([{ path: 'body.newPassword', message: policy.message }]);
    }

    const user = await withPersistence(() =>
      this.deps.prisma.usuario.findUnique({ where: { id: input.identity.userId } }),
    );
    if (user === null || user.passwordHash === null || !user.active) {
      throw httpErrors.unauthorized('Authentication required.');
    }

    const currentOk = await verifyPassword(
      user.passwordHash,
      input.currentPassword,
      this.deps.hashRunner,
    );
    if (!currentOk) {
      throw httpErrors.validation([
        { path: 'body.currentPassword', message: 'Current password is incorrect.' },
      ]);
    }

    const newHash = await hashPassword(input.newPassword, this.deps.hashRunner);
    const verifiedHash = user.passwordHash;

    return withPersistence(() =>
      this.deps.prisma.$transaction(async (tx) => {
        const locked = await lockUserById(tx, input.identity.userId);
        if (
          locked === null ||
          !locked.active ||
          locked.passwordHash === null ||
          locked.passwordHash !== verifiedHash
        ) {
          throw httpErrors.conflict('Credentials changed concurrently. Try again.');
        }

        const now = this.deps.clock();
        await tx.usuario.update({
          where: { id: locked.id },
          data: {
            passwordHash: newHash,
            credentialsUpdatedAt: now,
            mustChangePassword: false,
          },
        });

        await revokeAllUserSessions(tx, locked.id, now, 'password_change');
        const created = await createSessionRecord(tx, locked.id, now, this.deps.sessionPolicy);
        await recordInTransaction(tx, {
          actorUserId: locked.id,
          action: 'auth.password_change',
          resourceType: 'usuario',
          resourcePublicId: locked.publicId,
          after: { id: locked.publicId, mustChangePassword: false },
          requestId: input.requestId,
          occurredAt: now,
        });

        return {
          csrfToken: deriveCsrfToken(created.token, this.deps.csrfSecrets.current),
          sessionToken: created.token,
          expiresAt: created.session.expiresAt,
        };
      }),
    );
  }

  /** Exposed for concurrency tests that need a raw session row. */
  async getSessionByToken(sessionToken: string): Promise<SessionRow | null> {
    return findSessionByTokenHash(this.deps.prisma, hashSessionToken(sessionToken));
  }
}

export async function createAuthService(
  deps: Omit<AuthServiceDeps, 'dummyPasswordHash'> & { dummyPasswordHash?: string },
): Promise<AuthService> {
  const dummyPasswordHash = deps.dummyPasswordHash ?? (await createDummyPasswordHash());
  return new AuthService({ ...deps, dummyPasswordHash });
}
