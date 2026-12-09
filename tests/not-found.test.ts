import type { Express } from 'express';
import { pino } from 'pino';
import request from 'supertest';
import { beforeAll, describe, expect, it } from 'vitest';
import { createApp } from '../src/app.js';
import { testConfig } from './helpers/config.js';

describe('unknown routes in the real application', () => {
  let app: Express;

  beforeAll(async () => {
    app = await createApp({ config: testConfig(), logger: pino({ level: 'silent' }) });
  });

  it('returns a Problem Details 404', async () => {
    const response = await request(app).get('/api/v1/does-not-exist?token=abc');

    expect(response.status).toBe(404);
    expect(response.headers['content-type']).toMatch(/^application\/problem\+json/);
    expect(response.body).toEqual({
      type: '/problems/not_found',
      title: 'Not Found',
      status: 404,
      detail: 'The requested resource does not exist.',
      instance: '/api/v1/does-not-exist',
      code: 'not_found',
      requestId: response.headers['x-request-id'],
    });
    expect(JSON.stringify(response.body)).not.toMatch(/stack|token=abc/i);
  });

  it('returns a Problem Details 400 for malformed JSON without echoing the payload', async () => {
    const response = await request(app)
      .post('/api/v1/health/live')
      .set('Content-Type', 'application/json')
      .send('{"secret": ');

    expect(response.status).toBe(400);
    expect(response.headers['content-type']).toMatch(/^application\/problem\+json/);
    expect(response.body).toMatchObject({
      code: 'bad_request',
      status: 400,
      detail: 'The request body is not valid JSON.',
    });
    expect(JSON.stringify(response.body)).not.toMatch(/stack|SyntaxError|secret/i);
  });
});
