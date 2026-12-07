import { afterEach, describe, expect, it } from 'vitest';
import { assertTestDatabaseTarget } from '../../src/infrastructure/database/guard.js';

describe('assertTestDatabaseTarget', () => {
  const previousDatabaseUrl = process.env.DATABASE_URL;

  afterEach(() => {
    if (previousDatabaseUrl === undefined) {
      delete process.env.DATABASE_URL;
    } else {
      process.env.DATABASE_URL = previousDatabaseUrl;
    }
  });

  it('accepts the isolated test database on an approved host', () => {
    delete process.env.DATABASE_URL;
    expect(
      assertTestDatabaseTarget(
        'mysql://erp_ht_local:x@127.0.0.1:3307/erp_ht_test',
        'TEST_DATABASE_URL',
      ).database,
    ).toBe('erp_ht_test');
  });

  it('accepts the CI service hostname', () => {
    delete process.env.DATABASE_URL;
    expect(assertTestDatabaseTarget('mysql://erp_ht_test:x@mysql:3306/erp_ht_test').host).toBe(
      'mysql',
    );
  });

  it('accepts test when DATABASE_URL points at a different database on the same host', () => {
    expect(
      assertTestDatabaseTarget(
        'mysql://erp_ht_local:x@127.0.0.1:3307/erp_ht_test',
        'TEST_DATABASE_URL',
        'mysql://erp_ht_local:x@127.0.0.1:3307/erp_ht_dev',
      ).database,
    ).toBe('erp_ht_test');
  });

  it.each([
    ['mysql://erp_ht_local:x@127.0.0.1:3307/erp_ht_dev', /erp_ht_test/],
    ['mysql://erp_ht_local:x@127.0.0.1:3307/erp_ht_prod', /erp_ht_test/],
    ['mysql://erp_ht_local:x@db.example.com:3307/erp_ht_test', /host/],
    ['mysql://root:x@127.0.0.1:3307/erp_ht_test', /root/],
  ])('rejects %s', (url, pattern) => {
    delete process.env.DATABASE_URL;
    expect(() => assertTestDatabaseTarget(url)).toThrow(pattern);
  });

  it('rejects the same host, port and database as DATABASE_URL', () => {
    expect(() =>
      assertTestDatabaseTarget(
        'mysql://erp_ht_test:ci@127.0.0.1:3306/erp_ht_test',
        'TEST_DATABASE_URL',
        'mysql://erp_ht_test:ci@127.0.0.1:3306/erp_ht_test',
      ),
    ).toThrow(/same host, port and database/);
  });

  it('does not trust NODE_ENV=test alone', () => {
    process.env.NODE_ENV = 'test';
    delete process.env.DATABASE_URL;
    expect(() =>
      assertTestDatabaseTarget('mysql://erp_ht_local:x@127.0.0.1:3307/erp_ht_dev'),
    ).toThrow(/erp_ht_test/);
  });
});
