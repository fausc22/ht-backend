import { describe, expect, it } from 'vitest';
import {
  assertBootstrapCliTarget,
  BootstrapError,
} from '../../src/modules/autenticacion/bootstrap.js';

describe('bootstrap CLI target gate', () => {
  it('accepts only 127.0.0.1:3307/erp_ht_dev', () => {
    expect(
      assertBootstrapCliTarget({
        nodeEnv: 'development',
        databaseUrl: 'mysql://erp_ht_local:x@127.0.0.1:3307/erp_ht_dev',
      }),
    ).toEqual({ host: '127.0.0.1', port: 3307, database: 'erp_ht_dev' });
  });

  it('rejects production and unauthorized destinations', () => {
    expect(() =>
      assertBootstrapCliTarget({
        nodeEnv: 'production',
        databaseUrl: 'mysql://erp_ht_local:x@127.0.0.1:3307/erp_ht_dev',
      }),
    ).toThrow(BootstrapError);

    expect(() =>
      assertBootstrapCliTarget({
        nodeEnv: 'development',
        databaseUrl: 'mysql://erp_ht_local:x@127.0.0.1:3307/erp_ht_test',
      }),
    ).toThrow(/erp_ht_dev/);
  });
});
