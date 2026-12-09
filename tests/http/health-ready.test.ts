import request from 'supertest';
import { describe, expect, it, vi } from 'vitest';
import { pino } from 'pino';
import { createApp } from '../../src/app.js';
import { PersistenceError } from '../../src/infrastructure/database/errors.js';
import { testConfig } from '../helpers/config.js';

const logger = pino({ level: 'silent' });

describe('GET /api/v1/health/ready', () => {
  it('returns 503 when no probe is configured (unit tests without MySQL)', async () => {
    const app = await createApp({ config: testConfig(), logger });
    const response = await request(app).get('/api/v1/health/ready');

    expect(response.status).toBe(503);
    expect(response.headers['content-type']).toMatch(/application\/problem\+json/);
    expect(response.body.code).toBe('service_unavailable');
    expect(response.body.requestId).toMatch(/^[0-9a-f-]{36}$/);
    expect(JSON.stringify(response.body)).not.toMatch(
      /mysql:\/\/|password|secret|3307|erp_ht_|stack/i,
    );
  });

  it('returns 200 when the probe succeeds', async () => {
    const probe = vi.fn(async () => undefined);
    const app = await createApp({ config: testConfig(), logger, probe });
    const response = await request(app).get('/api/v1/health/ready');

    expect(response.status).toBe(200);
    expect(response.body).toEqual({ status: 'ok' });
    expect(probe).toHaveBeenCalledTimes(1);
  });

  it('returns 503 when the probe fails, without connection details', async () => {
    const app = await createApp({
      config: testConfig(),
      logger,
      probe: async () => {
        throw new PersistenceError('timeout', 'Database connectivity timed out.');
      },
    });
    const response = await request(app).get('/api/v1/health/ready');

    expect(response.status).toBe(503);
    expect(response.body.code).toBe('service_unavailable');
    expect(response.body.title).toBe('Service Unavailable');
    expect(JSON.stringify(response.body)).not.toMatch(/timeout|mysql|127\.0\.0\.1|password/i);
  });
});

describe('GET /api/v1/health/live with a failing probe', () => {
  it('stays available even when readiness would fail', async () => {
    const app = await createApp({
      config: testConfig(),
      logger,
      probe: async () => {
        throw new PersistenceError('unavailable', 'Database is unavailable.');
      },
    });

    const live = await request(app).get('/api/v1/health/live');
    const ready = await request(app).get('/api/v1/health/ready');

    expect(live.status).toBe(200);
    expect(live.body).toEqual({ status: 'ok' });
    expect(ready.status).toBe(503);
  });
});
