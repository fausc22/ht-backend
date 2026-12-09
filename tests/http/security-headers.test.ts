import { pino } from 'pino';
import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { createApp } from '../../src/app.js';
import { testConfig } from '../helpers/config.js';

async function appFor(nodeEnv: 'development' | 'test' | 'production') {
  return createApp({
    config: testConfig({
      NODE_ENV: nodeEnv,
      AUTH_COOKIE_SECURE: nodeEnv === 'production',
      ...(nodeEnv === 'production'
        ? { AUTH_CSRF_SECRET: 'production-test-csrf-secret-32chars-min!!' }
        : {}),
    }),
    logger: pino({ level: 'silent' }),
  });
}

describe('security headers', () => {
  it.each(['development', 'test', 'production'] as const)(
    'sets the Helmet baseline in %s',
    async (nodeEnv) => {
      const response = await request(await appFor(nodeEnv)).get('/api/v1/health/live');

      expect(response.headers['x-content-type-options']).toBe('nosniff');
      expect(response.headers['x-frame-options']).toBe('SAMEORIGIN');
      expect(response.headers['referrer-policy']).toBe('no-referrer');
      expect(response.headers['content-security-policy']).toContain("default-src 'self'");
      expect(response.headers['x-powered-by']).toBeUndefined();
    },
  );

  it('enables HSTS and upgrade-insecure-requests in production', async () => {
    const response = await request(await appFor('production')).get('/api/v1/health/live');

    expect(response.headers['strict-transport-security']).toMatch(/max-age=\d+/);
    expect(response.headers['content-security-policy']).toContain('upgrade-insecure-requests');
  });

  it.each(['development', 'test'] as const)(
    'does not send HSTS or upgrade-insecure-requests in %s',
    async (nodeEnv) => {
      const response = await request(await appFor(nodeEnv)).get('/api/v1/health/live');

      expect(response.headers['strict-transport-security']).toBeUndefined();
      expect(response.headers['content-security-policy']).not.toContain(
        'upgrade-insecure-requests',
      );
    },
  );
});
