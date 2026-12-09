import request from 'supertest';
import { beforeAll, describe, expect, it } from 'vitest';
import { pino } from 'pino';
import type { Express } from 'express';
import { createApp } from '../src/app.js';
import { testConfig } from './helpers/config.js';

describe('GET /api/v1/health/live', () => {
  let app: Express;

  beforeAll(async () => {
    app = await createApp({ config: testConfig(), logger: pino({ level: 'silent' }) });
  });

  it('returns 200 and a minimal JSON body that is not wrapped in data', async () => {
    const response = await request(app).get('/api/v1/health/live');

    expect(response.status).toBe(200);
    expect(response.headers['content-type']).toMatch(/application\/json/);
    expect(response.body).toEqual({ status: 'ok' });
    expect(JSON.stringify(response.body)).not.toMatch(/password|secret|database|stack/i);
  });

  it('carries a request id header', async () => {
    const response = await request(app).get('/api/v1/health/live');

    expect(response.headers['x-request-id']).toMatch(/^[0-9a-f-]{36}$/);
  });
});
