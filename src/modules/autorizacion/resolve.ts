import type { Prisma, PrismaClient } from '../../generated/prisma/client.js';
import { HttpError, httpErrors } from '../../core/errors/http-error.js';
import {
  PERSISTENCE_UNAVAILABLE_DETAIL,
  toPersistenceError,
} from '../../infrastructure/database/errors.js';
import { CORE_PERMISSION_CODE_SET, type CorePermissionCode } from './catalog.js';
import type { AuthorizedCompanySummary, CompanyContext } from './types.js';

type DbClient = PrismaClient | Prisma.TransactionClient;

const COMPANY_ACCESS_DENIED = 'You do not have access to this company.';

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

interface ResolutionRow {
  companyId: bigint;
  companyPublicId: string;
  companyCode: string;
  companyName: string;
  membershipId: bigint;
  membershipPublicId: string;
  technicalAdmin: number | boolean;
  permissionCode: string | null;
}

/**
 * Resolves membership and effective permissions for one user and company public id.
 * Unknown/inactive/unauthorized cases share the same 403 to avoid enumeration.
 */
export async function resolveCompanyContext(
  prisma: DbClient,
  userId: bigint,
  companyPublicId: string,
): Promise<CompanyContext> {
  const rows = await withPersistence(
    () =>
      prisma.$queryRaw<ResolutionRow[]>`
      SELECT
        e.id AS companyId,
        e.id_publico AS companyPublicId,
        e.codigo AS companyCode,
        e.nombre AS companyName,
        m.id AS membershipId,
        m.id_publico AS membershipPublicId,
        CASE WHEN a.usuario_id IS NULL THEN 0 ELSE 1 END AS technicalAdmin,
        p.codigo AS permissionCode
      FROM usuarios u
      INNER JOIN empresas e
        ON e.id_publico = ${companyPublicId}
        AND e.activo = TRUE
      INNER JOIN membresias m
        ON m.empresa_id = e.id
        AND m.usuario_id = u.id
        AND m.activo = TRUE
      LEFT JOIN administradores_tecnicos a
        ON a.usuario_id = u.id
      LEFT JOIN membresia_roles mr
        ON mr.membresia_id = m.id
        AND mr.empresa_id = e.id
      LEFT JOIN roles r
        ON r.id = mr.rol_id
        AND r.empresa_id = e.id
        AND r.activo = TRUE
      LEFT JOIN rol_permisos rp
        ON rp.rol_id = r.id
      LEFT JOIN permisos p
        ON p.id = rp.permiso_id
      WHERE u.id = ${userId}
        AND u.activo = TRUE
    `,
  );

  if (rows.length === 0) {
    throw httpErrors.forbidden(COMPANY_ACCESS_DENIED);
  }

  const first = rows[0]!;
  const permissions = new Set<string>();
  for (const row of rows) {
    if (row.permissionCode !== null && CORE_PERMISSION_CODE_SET.has(row.permissionCode)) {
      permissions.add(row.permissionCode);
    }
  }

  return {
    userId,
    companyId: first.companyId,
    membershipId: first.membershipId,
    companyPublicId: first.companyPublicId,
    membershipPublicId: first.membershipPublicId,
    companyCode: first.companyCode,
    companyName: first.companyName,
    permissions,
    technicalAdmin: Boolean(first.technicalAdmin),
  };
}

/** Re-resolve after a sensitive mutation so revoked grants cannot be used mid-request. */
export async function reloadCompanyContext(
  prisma: DbClient,
  context: CompanyContext,
): Promise<CompanyContext> {
  return resolveCompanyContext(prisma, context.userId, context.companyPublicId);
}

export async function listAuthorizedCompanies(
  prisma: DbClient,
  userId: bigint,
): Promise<AuthorizedCompanySummary[]> {
  const rows = await withPersistence(
    () =>
      prisma.$queryRaw<
        Array<{
          companyPublicId: string;
          companyCode: string;
          companyName: string;
          membershipPublicId: string;
        }>
      >`
      SELECT
        e.id_publico AS companyPublicId,
        e.codigo AS companyCode,
        e.nombre AS companyName,
        m.id_publico AS membershipPublicId
      FROM membresias m
      INNER JOIN empresas e
        ON e.id = m.empresa_id
        AND e.activo = TRUE
      INNER JOIN usuarios u
        ON u.id = m.usuario_id
        AND u.activo = TRUE
      WHERE m.usuario_id = ${userId}
        AND m.activo = TRUE
      ORDER BY e.nombre ASC, e.codigo ASC
    `,
  );

  return rows.map((row) => ({
    id: row.companyPublicId,
    code: row.companyCode,
    name: row.companyName,
    membershipId: row.membershipPublicId,
  }));
}

export function sortedActivePermissions(permissions: ReadonlySet<string>): CorePermissionCode[] {
  return [...permissions]
    .filter((code): code is CorePermissionCode => CORE_PERMISSION_CODE_SET.has(code))
    .sort((left, right) => left.localeCompare(right));
}

export async function isTechnicalAdmin(prisma: PrismaClient, userId: bigint): Promise<boolean> {
  const row = await withPersistence(() =>
    prisma.administradorTecnico.findUnique({ where: { userId } }),
  );
  return row !== null;
}

export { COMPANY_ACCESS_DENIED };
