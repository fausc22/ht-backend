import { describe, expect, it } from 'vitest';
import {
  CORE_PERMISSION_CODES,
  CORE_PERMISSION_CODE_SET,
  CORE_PERMISSIONS,
  isCorePermissionCode,
} from '../../src/modules/autorizacion/catalog.js';
import { sortedActivePermissions } from '../../src/modules/autorizacion/resolve.js';
import {
  assertPermissionSyncCliTarget,
  PermissionSyncError,
} from '../../src/modules/autorizacion/sync.js';

describe('Core permission catalog', () => {
  it('exposes stable company-scoped codes without duplicates', () => {
    expect(CORE_PERMISSIONS.length).toBe(9);
    expect(new Set(CORE_PERMISSION_CODES).size).toBe(CORE_PERMISSION_CODES.length);
    expect(CORE_PERMISSION_CODE_SET.has('empresas.consultar')).toBe(true);
    expect(CORE_PERMISSION_CODE_SET.has('auditoria.consultar')).toBe(true);
    expect(isCorePermissionCode('usuarios.administrar')).toBe(true);
    expect(isCorePermissionCode('ventas.consultar')).toBe(false);
  });

  it('sorts and drops unknown codes when building the response list', () => {
    const permissions = new Set([
      'roles.consultar',
      'legacy.orphaned',
      'empresas.consultar',
      'roles.consultar',
    ]);
    expect(sortedActivePermissions(permissions)).toEqual(['empresas.consultar', 'roles.consultar']);
  });
});

describe('permission sync CLI gate', () => {
  it('accepts only 127.0.0.1:3307/erp_ht_dev outside production', () => {
    expect(
      assertPermissionSyncCliTarget({
        nodeEnv: 'development',
        databaseUrl: 'mysql://erp_ht_local:x@127.0.0.1:3307/erp_ht_dev',
      }),
    ).toEqual({ host: '127.0.0.1', port: 3307, database: 'erp_ht_dev' });
  });

  it('rejects production and unauthorized destinations', () => {
    expect(() =>
      assertPermissionSyncCliTarget({
        nodeEnv: 'production',
        databaseUrl: 'mysql://erp_ht_local:x@127.0.0.1:3307/erp_ht_dev',
      }),
    ).toThrow(PermissionSyncError);

    expect(() =>
      assertPermissionSyncCliTarget({
        nodeEnv: 'development',
        databaseUrl: 'mysql://erp_ht_local:x@127.0.0.1:3307/erp_ht_test',
      }),
    ).toThrow(/erp_ht_dev/);
  });
});
