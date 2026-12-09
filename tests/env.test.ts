import { describe, expect, it } from 'vitest';
import { AUTH_CSRF_SECRET_EXAMPLE, parseEnv } from '../src/config/env.js';
import { TEST_PLACEHOLDER_DATABASE_URL } from './helpers/config.js';

const valid = {
  DATABASE_URL: TEST_PLACEHOLDER_DATABASE_URL,
  AUTH_CSRF_SECRET: AUTH_CSRF_SECRET_EXAMPLE,
  AUTH_ALLOWED_ORIGINS: 'http://localhost:3000,http://127.0.0.1:3000',
};

const authDefaults = {
  AUTH_CSRF_SECRET: AUTH_CSRF_SECRET_EXAMPLE,
  AUTH_ALLOWED_ORIGINS: 'http://localhost:3000,http://127.0.0.1:3000',
  AUTH_ALLOWED_ORIGINS_LIST: ['http://localhost:3000', 'http://127.0.0.1:3000'],
  AUTH_COOKIE_SECURE: false,
  AUTH_SESSION_IDLE_MS: 3_600_000,
  AUTH_SESSION_ABSOLUTE_MS: 43_200_000,
  AUTH_ACTIVITY_WRITE_INTERVAL_MS: 300_000,
  AUTH_HASH_CONCURRENCY: 2,
  AUTH_HASH_QUEUE_MAX: 8,
  AUTH_HASH_QUEUE_TIMEOUT_MS: 2_000,
  AUTH_LOGIN_WINDOW_MS: 900_000,
  AUTH_LOGIN_IP_MAX: 20,
  AUTH_LOGIN_EMAIL_FAILURE_MAX: 10,
  AUTH_RATE_LIMIT_MAX_KEYS: 10_000,
};

describe('parseEnv', () => {
  it('applies defaults when optional variables are absent', () => {
    expect(parseEnv(valid)).toEqual({
      NODE_ENV: 'development',
      PORT: 3001,
      HOST: '127.0.0.1',
      LOG_LEVEL: 'info',
      RATE_LIMIT_WINDOW_MS: 60_000,
      RATE_LIMIT_MAX: 300,
      DATABASE_URL: TEST_PLACEHOLDER_DATABASE_URL,
      ...authDefaults,
    });
  });

  it('parses a valid explicit configuration', () => {
    expect(
      parseEnv({
        ...valid,
        NODE_ENV: 'production',
        PORT: '8080',
        HOST: '0.0.0.0',
        LOG_LEVEL: 'warn',
        AUTH_CSRF_SECRET: 'production-csrf-secret-value-32chars-ok',
        AUTH_COOKIE_SECURE: 'true',
      }),
    ).toEqual({
      NODE_ENV: 'production',
      PORT: 8080,
      HOST: '0.0.0.0',
      LOG_LEVEL: 'warn',
      RATE_LIMIT_WINDOW_MS: 60_000,
      RATE_LIMIT_MAX: 300,
      DATABASE_URL: TEST_PLACEHOLDER_DATABASE_URL,
      ...authDefaults,
      AUTH_CSRF_SECRET: 'production-csrf-secret-value-32chars-ok',
      AUTH_COOKIE_SECURE: true,
    });
  });

  it('requires DATABASE_URL and rejects an invalid mysql URL safely', () => {
    expect(() => parseEnv({})).toThrow(/DATABASE_URL/);
    expect(() => parseEnv({ ...valid, DATABASE_URL: 'postgres://x' })).toThrow(/DATABASE_URL/);
    expect(() =>
      parseEnv({ ...valid, DATABASE_URL: 'mysql://user:secret@127.0.0.1:3307/' }),
    ).toThrow(/DATABASE_URL/);

    try {
      parseEnv({ ...valid, DATABASE_URL: 'mysql://user:super-secret@db.internal:3307/' });
      throw new Error('expected parseEnv to throw');
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      expect(message).toMatch(/DATABASE_URL/);
      expect(message).not.toMatch(/super-secret|db\.internal|user/);
    }
  });

  it('parses the rate limit settings', () => {
    const config = parseEnv({ ...valid, RATE_LIMIT_WINDOW_MS: '30000', RATE_LIMIT_MAX: '50' });

    expect(config.RATE_LIMIT_WINDOW_MS).toBe(30_000);
    expect(config.RATE_LIMIT_MAX).toBe(50);
  });

  it('rejects insecure cookies and example CSRF secrets in production', () => {
    expect(() =>
      parseEnv({
        ...valid,
        NODE_ENV: 'production',
        AUTH_COOKIE_SECURE: 'false',
        AUTH_CSRF_SECRET: 'production-csrf-secret-value-32chars-ok',
      }),
    ).toThrow(/AUTH_COOKIE_SECURE/);

    expect(() =>
      parseEnv({
        ...valid,
        NODE_ENV: 'production',
        AUTH_COOKIE_SECURE: 'true',
        AUTH_CSRF_SECRET: AUTH_CSRF_SECRET_EXAMPLE,
      }),
    ).toThrow(/AUTH_CSRF_SECRET/);
  });

  it.each([
    ['RATE_LIMIT_WINDOW_MS', '10'],
    ['RATE_LIMIT_WINDOW_MS', 'abc'],
    ['RATE_LIMIT_MAX', '0'],
    ['RATE_LIMIT_MAX', '1000000'],
  ])('rejects %s=%s', (name, value) => {
    expect(() => parseEnv({ ...valid, [name]: value })).toThrow(
      /Invalid environment configuration/,
    );
  });

  it('rejects an invalid port', () => {
    expect(() => parseEnv({ ...valid, PORT: '70000' })).toThrow(
      /Invalid environment configuration/,
    );
  });

  it('rejects an invalid environment name', () => {
    expect(() => parseEnv({ ...valid, NODE_ENV: 'staging' })).toThrow(
      /Invalid environment configuration/,
    );
  });
});
