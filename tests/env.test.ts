import { describe, expect, it } from 'vitest';
import { parseEnv } from '../src/config/env.js';

describe('parseEnv', () => {
  it('applies defaults when variables are absent', () => {
    expect(parseEnv({})).toEqual({
      NODE_ENV: 'development',
      PORT: 3001,
      HOST: '127.0.0.1',
      LOG_LEVEL: 'info',
      RATE_LIMIT_WINDOW_MS: 60_000,
      RATE_LIMIT_MAX: 300,
    });
  });

  it('parses a valid explicit configuration', () => {
    expect(
      parseEnv({
        NODE_ENV: 'production',
        PORT: '8080',
        HOST: '0.0.0.0',
        LOG_LEVEL: 'warn',
      }),
    ).toEqual({
      NODE_ENV: 'production',
      PORT: 8080,
      HOST: '0.0.0.0',
      LOG_LEVEL: 'warn',
      RATE_LIMIT_WINDOW_MS: 60_000,
      RATE_LIMIT_MAX: 300,
    });
  });

  it('ignores the database URL because the API does not require MySQL', () => {
    const config = parseEnv({
      DATABASE_URL:
        'mysql://erp_ht_placeholder:not-a-real-secret@127.0.0.1:3306/erp_ht_not_created',
    });

    expect(config).toEqual({
      NODE_ENV: 'development',
      PORT: 3001,
      HOST: '127.0.0.1',
      LOG_LEVEL: 'info',
      RATE_LIMIT_WINDOW_MS: 60_000,
      RATE_LIMIT_MAX: 300,
    });
    expect(config).not.toHaveProperty('DATABASE_URL');
  });

  it('parses the rate limit settings', () => {
    const config = parseEnv({ RATE_LIMIT_WINDOW_MS: '30000', RATE_LIMIT_MAX: '50' });

    expect(config.RATE_LIMIT_WINDOW_MS).toBe(30_000);
    expect(config.RATE_LIMIT_MAX).toBe(50);
  });

  it.each([
    ['RATE_LIMIT_WINDOW_MS', '10'],
    ['RATE_LIMIT_WINDOW_MS', 'abc'],
    ['RATE_LIMIT_MAX', '0'],
    ['RATE_LIMIT_MAX', '1000000'],
  ])('rejects %s=%s', (name, value) => {
    expect(() => parseEnv({ [name]: value })).toThrow(/Invalid environment configuration/);
  });

  it('rejects an invalid port', () => {
    expect(() => parseEnv({ PORT: '70000' })).toThrow(/Invalid environment configuration/);
  });

  it('rejects an invalid environment name', () => {
    expect(() => parseEnv({ NODE_ENV: 'staging' })).toThrow(/Invalid environment configuration/);
  });
});
