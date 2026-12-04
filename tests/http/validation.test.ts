import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { z } from 'zod';
import { getValidated, validate } from '../../src/core/http/validate.js';
import { createProbeApp } from '../helpers/probe-app.js';

const schemas = {
  params: z.object({ id: z.coerce.number().int().min(1) }),
  query: z.object({ active: z.enum(['true', 'false']).default('true'), q: z.string().optional() }),
  body: z.object({ name: z.string().min(2), tags: z.array(z.string()).default([]) }),
};

const app = createProbeApp((router) => {
  router.post('/items/:id', validate(schemas), (req, res) => {
    const { params, query, body } = getValidated<typeof schemas>(req);
    res.json({ params, query, body, rawQuery: req.query });
  });
  router.get('/query-only', validate({ query: schemas.query }), (req, res) => {
    res.json(getValidated<{ query: typeof schemas.query }>(req));
  });
  router.get('/forgot-validate', (req, res) => {
    getValidated(req);
    res.end();
  });
});

describe('validate middleware', () => {
  it('passes parsed and coerced values to the handler', async () => {
    const response = await request(app).post('/items/42?q=abc').send({ name: 'Maíz' });

    expect(response.status).toBe(200);
    expect(response.body.params).toEqual({ id: 42 });
    expect(response.body.query).toEqual({ active: 'true', q: 'abc' });
    expect(response.body.body).toEqual({ name: 'Maíz', tags: [] });
    // Express 5 `req.query` stays untouched (read-only getter).
    expect(response.body.rawQuery).toEqual({ q: 'abc' });
  });

  it('answers 422 with a field list for an invalid body', async () => {
    const response = await request(app)
      .post('/items/1')
      .send({ name: 'x', tags: [1] });

    expect(response.status).toBe(422);
    expect(response.headers['content-type']).toMatch(/^application\/problem\+json/);
    expect(response.body).toMatchObject({
      type: '/problems/validation_failed',
      code: 'validation_failed',
      status: 422,
      detail: 'The request failed validation.',
    });
    const paths = response.body.errors.map((error: { path: string }) => error.path).sort();
    expect(paths).toEqual(['body.name', 'body.tags.0']);
    for (const error of response.body.errors) {
      expect(error.message).toEqual(expect.any(String));
    }
  });

  it('answers 422 when the body is missing', async () => {
    const response = await request(app).post('/items/1');

    expect(response.status).toBe(422);
    expect(response.body.errors.map((error: { path: string }) => error.path)).toContain(
      'body.name',
    );
  });

  it('rejects unknown body keys', async () => {
    const response = await request(app).post('/items/1').send({ name: 'Maíz', isAdmin: true });

    expect(response.status).toBe(422);
    expect(response.body.errors).toEqual([
      { path: 'body', message: expect.stringContaining('isAdmin') },
    ]);
  });

  it('rejects unknown query keys', async () => {
    const response = await request(app).get('/query-only?active=true&sort=name');

    expect(response.status).toBe(422);
    expect(response.body.errors).toEqual([
      { path: 'query', message: expect.stringContaining('sort') },
    ]);
  });

  it('rejects invalid query values', async () => {
    const response = await request(app).get('/query-only?active=maybe');

    expect(response.status).toBe(422);
    expect(response.body.errors[0].path).toBe('query.active');
  });

  it('rejects invalid route parameters', async () => {
    const response = await request(app).post('/items/abc').send({ name: 'Maíz' });

    expect(response.status).toBe(422);
    expect(response.body.errors[0].path).toBe('params.id');
  });

  it('reports errors from every location at once', async () => {
    const response = await request(app).post('/items/0?active=maybe').send({ name: 'x' });
    const paths = response.body.errors.map((error: { path: string }) => error.path).sort();

    expect(response.status).toBe(422);
    expect(paths).toEqual(['body.name', 'params.id', 'query.active']);
  });

  it('applies defaults for an absent query', async () => {
    const response = await request(app).get('/query-only');

    expect(response.status).toBe(200);
    expect(response.body.query).toEqual({ active: 'true' });
  });

  it('does not echo submitted values in error messages', async () => {
    const response = await request(app)
      .post('/items/1')
      .send({ name: 'Maíz', tags: ['ok'], password: 'hunter2-super-secret' });

    expect(response.status).toBe(422);
    expect(JSON.stringify(response.body)).not.toContain('hunter2-super-secret');
  });

  it('fails loudly when a route forgets the middleware', async () => {
    const response = await request(app).get('/forgot-validate');

    expect(response.status).toBe(500);
    expect(response.body.detail).toBe('An unexpected error occurred.');
  });
});
