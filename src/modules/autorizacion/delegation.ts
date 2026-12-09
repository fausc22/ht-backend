import type { Prisma } from '../../generated/prisma/client.js';
import { httpErrors } from '../../core/errors/http-error.js';
import { CORE_PERMISSION_CODE_SET } from './catalog.js';
import { reloadCompanyContext } from './resolve.js';
import type { CompanyContext } from './types.js';

type TxClient = Prisma.TransactionClient;

/** True when every candidate code is present in the actor ceiling. */
export function isPermissionSubset(
  candidate: ReadonlySet<string> | readonly string[],
  ceiling: ReadonlySet<string>,
): boolean {
  for (const code of candidate) {
    if (!ceiling.has(code)) {
      return false;
    }
  }
  return true;
}

/** Ensures every candidate code is in the Core catalog and under the actor ceiling. */
export function assertDelegationCeiling(
  candidate: ReadonlySet<string> | readonly string[],
  ceiling: ReadonlySet<string>,
): void {
  for (const code of candidate) {
    if (!CORE_PERMISSION_CODE_SET.has(code)) {
      throw httpErrors.validation([
        { path: 'body.permissions', message: `Unknown permission code: ${code}` },
      ]);
    }
  }
  if (!isPermissionSubset(candidate, ceiling)) {
    throw httpErrors.forbidden('Cannot grant a permission outside your effective set.');
  }
}

export async function reloadCeilingInTransaction(
  tx: TxClient,
  context: CompanyContext,
): Promise<ReadonlySet<string>> {
  const refreshed = await reloadCompanyContext(tx, context);
  return refreshed.permissions;
}

/**
 * True when at least one other active membership in the company still holds
 * both `membresias.administrar` and `roles.administrar` via active roles.
 */
export async function hasOtherCompanyAdmin(
  tx: TxClient,
  companyId: bigint,
  excludingMembershipId: bigint,
): Promise<boolean> {
  const rows = await tx.$queryRaw<Array<{ membershipId: bigint }>>`
    SELECT DISTINCT m.id AS membershipId
    FROM membresias m
    INNER JOIN membresia_roles mr
      ON mr.membresia_id = m.id
      AND mr.empresa_id = m.empresa_id
    INNER JOIN roles r
      ON r.id = mr.rol_id
      AND r.empresa_id = m.empresa_id
      AND r.activo = TRUE
    INNER JOIN rol_permisos rp ON rp.rol_id = r.id
    INNER JOIN permisos p ON p.id = rp.permiso_id
    WHERE m.empresa_id = ${companyId}
      AND m.activo = TRUE
      AND m.id <> ${excludingMembershipId}
    GROUP BY m.id
    HAVING
      SUM(CASE WHEN p.codigo = 'membresias.administrar' THEN 1 ELSE 0 END) > 0
      AND SUM(CASE WHEN p.codigo = 'roles.administrar' THEN 1 ELSE 0 END) > 0
  `;
  return rows.length > 0;
}

export async function membershipEffectivePermissions(
  tx: TxClient,
  membershipId: bigint,
  companyId: bigint,
): Promise<Set<string>> {
  const rows = await tx.$queryRaw<Array<{ code: string | null }>>`
    SELECT p.codigo AS code
    FROM membresias m
    LEFT JOIN membresia_roles mr
      ON mr.membresia_id = m.id
      AND mr.empresa_id = m.empresa_id
    LEFT JOIN roles r
      ON r.id = mr.rol_id
      AND r.empresa_id = m.empresa_id
      AND r.activo = TRUE
    LEFT JOIN rol_permisos rp ON rp.rol_id = r.id
    LEFT JOIN permisos p ON p.id = rp.permiso_id
    WHERE m.id = ${membershipId}
      AND m.empresa_id = ${companyId}
      AND m.activo = TRUE
  `;
  const permissions = new Set<string>();
  for (const row of rows) {
    if (row.code !== null && CORE_PERMISSION_CODE_SET.has(row.code)) {
      permissions.add(row.code);
    }
  }
  return permissions;
}

export async function rolePermissionCodes(tx: TxClient, roleId: bigint): Promise<Set<string>> {
  const rows = await tx.rolPermiso.findMany({
    where: { roleId },
    include: { permission: { select: { code: true } } },
  });
  const codes = new Set<string>();
  for (const row of rows) {
    if (CORE_PERMISSION_CODE_SET.has(row.permission.code)) {
      codes.add(row.permission.code);
    }
  }
  return codes;
}
