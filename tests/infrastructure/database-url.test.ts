import { describe, expect, it } from 'vitest';
import { parseDatabaseUrl } from '../../src/infrastructure/database/url.js';

describe('parseDatabaseUrl', () => {
  it('parses a complete mysql URL', () => {
    expect(
      parseDatabaseUrl('mysql://erp_ht_local:s3cret@127.0.0.1:3307/erp_ht_dev', 'DATABASE_URL'),
    ).toEqual({
      host: '127.0.0.1',
      port: 3307,
      user: 'erp_ht_local',
      password: 's3cret',
      database: 'erp_ht_dev',
    });
  });

  it('defaults the port to 3306', () => {
    expect(parseDatabaseUrl('mysql://u:p@localhost/erp_ht_dev').port).toBe(3306);
  });

  it('never includes credentials in error messages', () => {
    expect(() => parseDatabaseUrl('mysql://user:hunter2@db.host:3307/', 'DATABASE_URL')).toThrow(
      /DATABASE_URL/,
    );

    try {
      parseDatabaseUrl('not-a-url', 'TEST_DATABASE_URL');
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      expect(message).toMatch(/TEST_DATABASE_URL/);
      expect(message).not.toMatch(/hunter2|db\.host|user|not-a-url/);
    }
  });
});
