import type { PrismaClient } from '../../generated/prisma/client.js';
import { parseDatabaseUrl } from '../../infrastructure/database/url.js';
import { CORE_PERMISSION_CODE_SET, CORE_PERMISSIONS } from './catalog.js';

export const SYNC_ALLOWED_HOST = '127.0.0.1';
export const SYNC_ALLOWED_PORT = 3307;
export const SYNC_ALLOWED_DATABASE = 'erp_ht_dev';

export type SyncFailure = 'production_env' | 'unauthorized_target';

export class PermissionSyncError extends Error {
  readonly code: SyncFailure;

  constructor(code: SyncFailure, message: string) {
    super(message);
    this.name = 'PermissionSyncError';
    this.code = code;
  }
}

export interface PermissionSyncResult {
  inserted: string[];
  updated: string[];
  unchanged: string[];
  unknownInDatabase: string[];
}

/** CLI gate: only the local development schema is allowed. */
export function assertPermissionSyncCliTarget(input: { nodeEnv: string; databaseUrl: string }): {
  host: string;
  port: number;
  database: string;
} {
  if (input.nodeEnv === 'production') {
    throw new PermissionSyncError(
      'production_env',
      'Permission catalog sync is not allowed in production.',
    );
  }

  const parsed = parseDatabaseUrl(input.databaseUrl, 'DATABASE_URL');
  if (
    parsed.host !== SYNC_ALLOWED_HOST ||
    parsed.port !== SYNC_ALLOWED_PORT ||
    parsed.database !== SYNC_ALLOWED_DATABASE
  ) {
    throw new PermissionSyncError(
      'unauthorized_target',
      `Permission sync CLI only accepts ${SYNC_ALLOWED_HOST}:${SYNC_ALLOWED_PORT}/${SYNC_ALLOWED_DATABASE}.`,
    );
  }

  return { host: parsed.host, port: parsed.port, database: parsed.database };
}

/**
 * Idempotent upsert of the Core permission catalog. Never deletes rows or
 * role assignments. Callable from tests against `erp_ht_test` without the CLI gate.
 */
export async function syncPermissionCatalog(prisma: PrismaClient): Promise<PermissionSyncResult> {
  const inserted: string[] = [];
  const updated: string[] = [];
  const unchanged: string[] = [];

  for (const permission of CORE_PERMISSIONS) {
    const existing = await prisma.permiso.findUnique({
      where: { code: permission.code },
    });

    if (existing === null) {
      await prisma.permiso.create({
        data: {
          code: permission.code,
          description: permission.description,
        },
      });
      inserted.push(permission.code);
      continue;
    }

    if (existing.description !== permission.description) {
      await prisma.permiso.update({
        where: { code: permission.code },
        data: { description: permission.description },
      });
      updated.push(permission.code);
      continue;
    }

    unchanged.push(permission.code);
  }

  const allRows = await prisma.permiso.findMany({
    select: { code: true },
    orderBy: { code: 'asc' },
  });
  const unknownInDatabase = allRows
    .map((row) => row.code)
    .filter((code) => !CORE_PERMISSION_CODE_SET.has(code));

  return { inserted, updated, unchanged, unknownInDatabase };
}
