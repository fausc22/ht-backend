import request from 'supertest';
import { describe, expect, it } from 'vitest';
import {
  buildPageMeta,
  PAGINATION,
  paginationQuerySchema,
  toSkipTake,
} from '../../src/core/http/pagination.js';
import { sendOk } from '../../src/core/http/respond.js';
import { getValidated, validate } from '../../src/core/http/validate.js';
import { createProbeApp } from '../helpers/probe-app.js';

describe('paginationQuerySchema', () => {
  it('applies the defaults', () => {
    expect(paginationQuerySchema.parse({})).toEqual({ page: 1, pageSize: 20 });
  });

  it('coerces query strings', () => {
    expect(paginationQuerySchema.parse({ page: '3', pageSize: '50' })).toEqual({
      page: 3,
      pageSize: 50,
    });
  });

  it.each([
    { page: '0' },
    { page: '-1' },
    { page: '1.5' },
    { page: 'abc' },
    { page: String(PAGINATION.maxPage + 1) },
    { pageSize: '0' },
    { pageSize: String(PAGINATION.maxPageSize + 1) },
    { pageSize: '1e3' },
  ])('rejects %j', (input) => {
    expect(paginationQuerySchema.safeParse(input).success).toBe(false);
  });

  it('accepts the maximum page size', () => {
    expect(paginationQuerySchema.parse({ pageSize: '100' }).pageSize).toBe(100);
  });
});

describe('page metadata', () => {
  it('computes the number of pages', () => {
    expect(buildPageMeta({ page: 2, pageSize: 20 }, 45)).toEqual({
      page: 2,
      pageSize: 20,
      total: 45,
      totalPages: 3,
    });
  });

  it('reports zero pages for an empty collection', () => {
    expect(buildPageMeta({ page: 1, pageSize: 20 }, 0).totalPages).toBe(0);
  });

  it('computes skip and take', () => {
    expect(toSkipTake({ page: 3, pageSize: 25 })).toEqual({ skip: 50, take: 25 });
    expect(toSkipTake({ page: 1, pageSize: 20 })).toEqual({ skip: 0, take: 20 });
  });
});

describe('paginated route', () => {
  const schemas = { query: paginationQuerySchema };
  const app = createProbeApp((router) => {
    router.get('/things', validate(schemas), (req, res) => {
      const { query } = getValidated<typeof schemas>(req);
      sendOk(res, [{ id: '1' }], buildPageMeta(query, 1));
    });
  });

  it('returns the data and meta envelope', async () => {
    const response = await request(app).get('/things?page=1&pageSize=10');

    expect(response.status).toBe(200);
    expect(response.body).toEqual({
      data: [{ id: '1' }],
      meta: { page: 1, pageSize: 10, total: 1, totalPages: 1 },
    });
  });

  it('answers 422 for an out-of-range page size', async () => {
    const response = await request(app).get('/things?pageSize=101');

    expect(response.status).toBe(422);
    expect(response.body.errors[0].path).toBe('query.pageSize');
  });
});
