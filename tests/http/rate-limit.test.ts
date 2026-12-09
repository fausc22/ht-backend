import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { createApp } from '../../src/app.js';
import { createProbeApp } from '../helpers/probe-app.js';
import { testConfig } from '../helpers/config.js';
import { pino } from 'pino';

const limited = { RATE_LIMIT_MAX: 3, RATE_LIMIT_WINDOW_MS: 60_000 } as const;

describe('rate limiting', () => {
  it('answers 429 Problem Details once the limit is exceeded', async () => {
    const app = createProbeApp(
      (router) => {
        router.get('/ping', (_req, res) => {
          res.json({ ok: true });
        });
      },
      { config: limited },
    );

    for (let attempt = 0; attempt < 3; attempt += 1) {
      const response = await request(app).get('/ping');
      expect(response.status).toBe(200);
    }

    const blocked = await request(app).get('/ping');

    expect(blocked.status).toBe(429);
    expect(blocked.headers['content-type']).toMatch(/^application\/problem\+json/);
    expect(blocked.body).toMatchObject({
      type: '/problems/too_many_requests',
      code: 'too_many_requests',
      status: 429,
      requestId: blocked.headers['x-request-id'],
    });
    expect(blocked.headers['retry-after']).toMatch(/^\d+$/);
    expect(blocked.headers.ratelimit).toMatch(/limit=3, remaining=0/);
  });

  it('exposes the standard rate limit headers on normal responses', async () => {
    const app = createProbeApp(
      (router) => {
        router.get('/ping', (_req, res) => {
          res.json({ ok: true });
        });
      },
      { config: limited },
    );

    const response = await request(app).get('/ping');

    expect(response.headers['ratelimit-policy']).toBe('3;w=60');
    expect(response.headers.ratelimit).toMatch(/limit=3, remaining=2/);
    expect(response.headers['x-ratelimit-limit']).toBeUndefined();
  });

  it('keeps answering the health check while other routes are throttled', async () => {
    const app = await createApp({
      config: testConfig(limited),
      logger: pino({ level: 'silent' }),
    });

    for (let attempt = 0; attempt < 3; attempt += 1) {
      await request(app).get('/api/v1/unknown');
    }

    expect((await request(app).get('/api/v1/unknown')).status).toBe(429);

    for (let attempt = 0; attempt < 5; attempt += 1) {
      const health = await request(app).get('/api/v1/health/live');
      expect(health.status).toBe(200);
      expect(health.body).toEqual({ status: 'ok' });
    }
  });

  it('ignores X-Forwarded-For because trust proxy is not enabled', async () => {
    const app = createProbeApp(
      (router) => {
        router.get('/ping', (_req, res) => {
          res.json({ ok: true });
        });
      },
      { config: limited },
    );

    for (let attempt = 0; attempt < 3; attempt += 1) {
      await request(app).get('/ping').set('X-Forwarded-For', `10.0.0.${attempt}`);
    }

    const blocked = await request(app).get('/ping').set('X-Forwarded-For', '10.9.9.9');

    expect(blocked.status).toBe(429);
  });
});
