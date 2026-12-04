import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { sendCreated, sendNoContent, sendOk } from '../../src/core/http/respond.js';
import { createProbeApp } from '../helpers/probe-app.js';

const app = createProbeApp((router) => {
  router.get('/one', (_req, res) => {
    sendOk(res, { id: '9007199254740993', total: '10.50' });
  });
  router.get('/many', (_req, res) => {
    sendOk(res, [{ id: '1' }], { page: 1 });
  });
  router.post('/things', (_req, res) => {
    sendCreated(res, { id: '7' }, '/things/7');
  });
  router.post('/things-no-location', (_req, res) => {
    sendCreated(res, { id: '8' });
  });
  router.delete('/things/7', (_req, res) => {
    sendNoContent(res);
  });
});

describe('success envelope', () => {
  it('wraps a resource in data and keeps big numbers as strings', async () => {
    const response = await request(app).get('/one');

    expect(response.status).toBe(200);
    expect(response.headers['content-type']).toMatch(/application\/json/);
    expect(response.body).toEqual({ data: { id: '9007199254740993', total: '10.50' } });
    expect(response.body).not.toHaveProperty('meta');
  });

  it('adds meta only when provided', async () => {
    const response = await request(app).get('/many');

    expect(response.body).toEqual({ data: [{ id: '1' }], meta: { page: 1 } });
  });

  it('answers 201 with a Location header', async () => {
    const response = await request(app).post('/things');

    expect(response.status).toBe(201);
    expect(response.headers.location).toBe('/things/7');
    expect(response.body).toEqual({ data: { id: '7' } });
  });

  it('answers 201 without Location when none is given', async () => {
    const response = await request(app).post('/things-no-location');

    expect(response.status).toBe(201);
    expect(response.headers.location).toBeUndefined();
  });

  it('answers 204 without a body', async () => {
    const response = await request(app).delete('/things/7');

    expect(response.status).toBe(204);
    expect(response.text).toBe('');
  });
});
