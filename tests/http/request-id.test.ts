import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { httpErrors } from '../../src/core/errors/http-error.js';
import { resolveRequestId } from '../../src/core/http/request-id.js';
import { createLogCapture, createProbeApp } from '../helpers/probe-app.js';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const INCOMING = '7f9c1d2e-3b4a-4c5d-8e6f-0123456789ab';

describe('resolveRequestId', () => {
  it('reuses a canonical UUID', () => {
    expect(resolveRequestId(INCOMING)).toBe(INCOMING);
  });

  it.each([
    ['empty string', ''],
    ['free text', 'my-request'],
    ['oversized value', 'a'.repeat(500)],
    ['uuid with trailing data', `${INCOMING}-extra`],
    ['uuid with injected newline', `${INCOMING}\nSet-Cookie: x=1`],
    ['repeated header', [INCOMING, INCOMING]],
    ['missing header', undefined],
  ])('replaces %s with a generated UUID', (_label, value) => {
    const resolved = resolveRequestId(value);

    expect(resolved).toMatch(UUID);
    expect(resolved).not.toBe(value);
  });
});

describe('X-Request-ID in responses', () => {
  const app = createProbeApp((router) => {
    router.get('/ok', (_request, response) => {
      response.json({ ok: true });
    });
    router.get('/fail', (_request, _response, next) => {
      next(httpErrors.conflict('Already exists.'));
    });
  });

  it('generates an id when the client sends none', async () => {
    const response = await request(app).get('/ok');

    expect(response.headers['x-request-id']).toMatch(UUID);
  });

  it('generates a different id on every request', async () => {
    const first = await request(app).get('/ok');
    const second = await request(app).get('/ok');

    expect(first.headers['x-request-id']).not.toBe(second.headers['x-request-id']);
  });

  it('echoes a valid UUID sent by the client', async () => {
    const response = await request(app).get('/ok').set('X-Request-ID', INCOMING);

    expect(response.headers['x-request-id']).toBe(INCOMING);
  });

  it('replaces an invalid id sent by the client', async () => {
    const response = await request(app).get('/ok').set('X-Request-ID', 'not a uuid');

    expect(response.headers['x-request-id']).toMatch(UUID);
    expect(response.headers['x-request-id']).not.toBe('not a uuid');
  });

  it('uses the same id in the header and in the Problem Details body', async () => {
    const response = await request(app).get('/fail').set('X-Request-ID', INCOMING);

    expect(response.status).toBe(409);
    expect(response.headers['x-request-id']).toBe(INCOMING);
    expect(response.body.requestId).toBe(INCOMING);
  });

  it('uses the same id in the access log, the error log and the response', async () => {
    const { logger, entries } = createLogCapture();
    const logged = createProbeApp(
      (router) => {
        router.get('/boom', () => {
          throw new Error('database password is hunter2');
        });
      },
      { logger },
    );

    const response = await request(logged).get('/boom').set('X-Request-ID', INCOMING);
    const id = response.body.requestId;

    expect(id).toBe(INCOMING);
    expect(response.headers['x-request-id']).toBe(id);

    const requestLogs = entries.filter(
      (entry) => (entry.req as { id?: string } | undefined)?.id === id,
    );
    expect(requestLogs.length).toBeGreaterThanOrEqual(2);
    expect(requestLogs.some((entry) => entry.msg === 'Unhandled request error')).toBe(true);
    // pino-http reports a 5xx access entry as `request errored`.
    expect(requestLogs.some((entry) => entry.msg === 'request errored')).toBe(true);
  });
});
