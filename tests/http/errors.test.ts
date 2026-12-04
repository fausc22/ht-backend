import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { HttpError, httpErrors } from '../../src/core/errors/http-error.js';
import { createLogCapture, createProbeApp } from '../helpers/probe-app.js';

const PROBLEM_JSON = /^application\/problem\+json/;

const factoryCases = [
  ['unauthorized', 401, 'Unauthorized', httpErrors.unauthorized('Credentials are required.')],
  ['forbidden', 403, 'Forbidden', httpErrors.forbidden('Not allowed.')],
  ['not_found', 404, 'Not Found', httpErrors.notFound('No such record.')],
  ['conflict', 409, 'Conflict', httpErrors.conflict('Already exists.')],
  ['too_many_requests', 429, 'Too Many Requests', httpErrors.tooManyRequests('Slow down.')],
  ['service_unavailable', 503, 'Service Unavailable', httpErrors.serviceUnavailable('Later.')],
  ['bad_request', 400, 'Bad Request', httpErrors.badRequest('Malformed.')],
  ['payload_too_large', 413, 'Content Too Large', httpErrors.payloadTooLarge('Too big.')],
] as const;

describe('Problem Details for controlled errors', () => {
  const app = createProbeApp((router) => {
    for (const [code, , , error] of factoryCases) {
      router.get(`/${code}`, (_request, _response, next) => {
        next(error);
      });
    }
    router.get('/with-headers', (_request, _response, next) => {
      next(httpErrors.serviceUnavailable('Try later.', { headers: { 'Retry-After': '30' } }));
    });
  });

  it.each(factoryCases)('serializes %s as %i %s', async (code, status, title, error) => {
    const response = await request(app).get(`/${code}?q=1`);

    expect(response.status).toBe(status);
    expect(response.headers['content-type']).toMatch(PROBLEM_JSON);
    expect(response.body).toEqual({
      type: `/problems/${code}`,
      title,
      status,
      detail: error.detail,
      instance: `/${code}`,
      code,
      requestId: response.headers['x-request-id'],
    });
  });

  it('sends extra headers declared by the error', async () => {
    const response = await request(app).get('/with-headers');

    expect(response.status).toBe(503);
    expect(response.headers['retry-after']).toBe('30');
  });

  it('exposes only the documented fields', () => {
    const error = new HttpError('conflict', { detail: 'x', cause: new Error('internal') });

    expect(error).toMatchObject({ code: 'conflict', status: 409, title: 'Conflict', detail: 'x' });
    expect(error.cause).toBeInstanceOf(Error);
  });
});

describe('unexpected failures', () => {
  it('answers a generic 500 and never leaks the original error', async () => {
    const { logger, entries } = createLogCapture();
    const app = createProbeApp(
      (router) => {
        router.get('/boom', () => {
          throw new Error('connect ECONNREFUSED mysql://user:hunter2@db:3306');
        });
        router.get('/async-boom', async () => {
          await Promise.resolve();
          throw new TypeError('secret-token-123');
        });
      },
      { logger },
    );

    for (const path of ['/boom', '/async-boom']) {
      const response = await request(app).get(path);
      const serialized = JSON.stringify(response.body);

      expect(response.status).toBe(500);
      expect(response.headers['content-type']).toMatch(PROBLEM_JSON);
      expect(response.body).toMatchObject({
        type: '/problems/internal_error',
        code: 'internal_error',
        detail: 'An unexpected error occurred.',
      });
      expect(serialized).not.toMatch(/hunter2|secret-token|ECONNREFUSED|stack| at /);
    }

    const errorLogs = entries.filter((entry) => entry.msg === 'Unhandled request error');
    expect(errorLogs).toHaveLength(2);
  });

  it('treats an explicit internal_error like an unexpected one', async () => {
    const app = createProbeApp((router) => {
      router.get('/explicit', (_request, _response, next) => {
        next(new HttpError('internal_error', { detail: 'sql: SELECT * FROM users' }));
      });
    });

    const response = await request(app).get('/explicit');

    expect(response.status).toBe(500);
    expect(response.body.detail).toBe('An unexpected error occurred.');
    expect(JSON.stringify(response.body)).not.toMatch(/SELECT/);
  });

  it('does not log expected client errors as unhandled', async () => {
    const { logger, entries } = createLogCapture();
    const app = createProbeApp(
      (router) => {
        router.get('/missing', (_request, _response, next) => {
          next(httpErrors.notFound('No such record.'));
        });
      },
      { logger },
    );

    await request(app).get('/missing');

    expect(entries.some((entry) => entry.msg === 'Unhandled request error')).toBe(false);
  });

  it('logs expected 5xx errors', async () => {
    const { logger, entries } = createLogCapture();
    const app = createProbeApp(
      (router) => {
        router.get('/down', (_request, _response, next) => {
          next(httpErrors.serviceUnavailable('Dependency unavailable.'));
        });
      },
      { logger },
    );

    const response = await request(app).get('/down');

    expect(response.status).toBe(503);
    expect(response.body.detail).toBe('Dependency unavailable.');
    expect(entries.some((entry) => entry.msg === 'Unhandled request error')).toBe(true);
  });
});

describe('body parsing failures', () => {
  const app = createProbeApp((router) => {
    router.post('/echo', (request, response) => {
      response.json(request.body);
    });
  });

  it('answers 400 for malformed JSON', async () => {
    const response = await request(app)
      .post('/echo')
      .set('Content-Type', 'application/json')
      .send('{"a": ');

    expect(response.status).toBe(400);
    expect(response.headers['content-type']).toMatch(PROBLEM_JSON);
    expect(response.body).toMatchObject({ code: 'bad_request', status: 400 });
    expect(JSON.stringify(response.body)).not.toMatch(/SyntaxError|Unexpected|position/);
  });

  it('answers 413 when the body exceeds the limit', async () => {
    const response = await request(app)
      .post('/echo')
      .set('Content-Type', 'application/json')
      .send(JSON.stringify({ blob: 'x'.repeat(200_000) }));

    expect(response.status).toBe(413);
    expect(response.headers['content-type']).toMatch(PROBLEM_JSON);
    expect(response.body).toMatchObject({
      type: '/problems/payload_too_large',
      code: 'payload_too_large',
      status: 413,
    });
  });

  it('accepts a body below the limit', async () => {
    const response = await request(app).post('/echo').send({ ok: true });

    expect(response.status).toBe(200);
    expect(response.body).toEqual({ ok: true });
  });
});

describe('unknown routes', () => {
  it('answers a Problem Details 404 with the path only as instance', async () => {
    const app = createProbeApp(() => {});

    const response = await request(app).get('/nothing/here?apiKey=secret');

    expect(response.status).toBe(404);
    expect(response.body.instance).toBe('/nothing/here');
    expect(JSON.stringify(response.body)).not.toMatch(/apiKey|secret/);
  });
});
