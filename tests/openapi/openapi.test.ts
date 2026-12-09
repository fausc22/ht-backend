import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { pino } from 'pino';
import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { createApp } from '../../src/app.js';
import { PROBLEM_CODES } from '../../src/core/errors/http-error.js';
import { API_CONTRACT_VERSION, serializeOpenApiDocument } from '../../src/core/openapi/document.js';
import { createApplicationOpenApiDocument } from '../../src/openapi/application-document.js';
import { testConfig } from '../helpers/config.js';

const artifact = path.resolve(import.meta.dirname, '../../openapi/openapi.json');

async function appFor(nodeEnv: 'development' | 'test' | 'production') {
  return createApp({
    config: testConfig({ NODE_ENV: nodeEnv }),
    logger: pino({ level: 'silent' }),
  });
}

describe('OpenAPI document', () => {
  const document = createApplicationOpenApiDocument();

  it('is OpenAPI 3.1 with the contract version', () => {
    expect(document.openapi).toBe('3.1.0');
    expect(document.info.version).toBe(API_CONTRACT_VERSION);
    expect(document.info.title).toContain('ERP HT');
  });

  it('describes the health endpoints without the data envelope', () => {
    const live = document.paths?.['/api/v1/health/live']?.get;
    const ready = document.paths?.['/api/v1/health/ready']?.get;

    expect(live?.operationId).toBe('getHealthLive');
    expect(live?.responses?.['200']).toMatchObject({
      content: { 'application/json': { schema: { $ref: '#/components/schemas/HealthLive' } } },
    });
    expect(document.components?.schemas?.HealthLive).toMatchObject({
      type: 'object',
      required: ['status'],
    });

    expect(ready?.operationId).toBe('getHealthReady');
    expect(ready?.responses?.['200']).toMatchObject({
      content: { 'application/json': { schema: { $ref: '#/components/schemas/HealthReady' } } },
    });
    expect(ready?.responses?.['503']).toMatchObject({
      $ref: '#/components/responses/ServiceUnavailable',
    });
  });

  it('publishes the Problem Details and pagination components', () => {
    const schemas = document.components?.schemas ?? {};

    expect(Object.keys(schemas).sort()).toEqual(
      expect.arrayContaining([
        'FieldError',
        'HealthLive',
        'HealthReady',
        'PageMeta',
        'ProblemDetails',
        'AuthUser',
        'AuthLoginRequest',
        'AuthLoginResponse',
      ]),
    );
    expect(schemas.ProblemDetails).toMatchObject({
      required: expect.arrayContaining(['type', 'title', 'status', 'code', 'requestId']),
    });
    expect(Object.keys(document.components?.parameters ?? {}).sort()).toEqual([
      'Page',
      'PageSize',
      'XEmpresaId',
    ]);
    expect(document.components?.parameters?.PageSize).toMatchObject({
      in: 'query',
      schema: { type: 'integer', minimum: 1, maximum: 100, default: 20 },
    });
  });

  it('declares one application/problem+json response per problem code', () => {
    const responses = document.components?.responses ?? {};

    expect(Object.keys(responses)).toHaveLength(PROBLEM_CODES.length);
    for (const response of Object.values(responses)) {
      expect(response).toMatchObject({
        content: {
          'application/problem+json': {
            schema: { $ref: '#/components/schemas/ProblemDetails' },
          },
        },
        headers: { 'X-Request-ID': { $ref: '#/components/headers/XRequestId' } },
      });
    }
  });

  it('has no dangling $ref', () => {
    const text = JSON.stringify(document);
    const refs = [...text.matchAll(/"\$ref":"#\/components\/([^/]+)\/([^"]+)"/g)];
    const components = document.components as unknown as Record<string, Record<string, unknown>>;

    expect(refs.length).toBeGreaterThan(0);
    for (const [, kind, name] of refs) {
      expect(components[kind as string]?.[name as string], `${kind}/${name}`).toBeDefined();
    }
  });

  it('matches the versioned artifact in openapi/openapi.json', async () => {
    const committed = await readFile(artifact, 'utf8');

    expect(serializeOpenApiDocument(document)).toBe(committed);
  });
});

describe('OpenAPI and Scalar exposure', () => {
  it('serves the contract and the explorer in development', async () => {
    const app = await appFor('development');

    const json = await request(app).get('/api/v1/openapi.json');
    expect(json.status).toBe(200);
    expect(json.body.openapi).toBe('3.1.0');

    const docs = await request(app).get('/api/v1/docs');
    expect(docs.status).toBe(200);
    expect(docs.headers['content-type']).toMatch(/text\/html/);
    expect(docs.text).toContain('/api/v1/openapi.json');
    expect(docs.text).toContain('@scalar/api-reference@');
  });

  it('gives the docs page its own nonce-based CSP without touching other routes', async () => {
    const app = await appFor('development');

    const first = await request(app).get('/api/v1/docs');
    const second = await request(app).get('/api/v1/docs');
    const nonceOf = (header: string | undefined) => /'nonce-([^']+)'/.exec(header ?? '')?.[1];

    const nonce = nonceOf(first.headers['content-security-policy']);
    expect(nonce).toBeDefined();
    expect(nonce).not.toBe(nonceOf(second.headers['content-security-policy']));
    expect(first.text).toContain(`nonce="${nonce}"`);
    expect(first.headers['content-security-policy']).not.toMatch(/script-src[^;]*unsafe-inline/);

    const health = await request(app).get('/api/v1/health/live');
    expect(health.headers['content-security-policy']).not.toContain('nonce-');
  });

  it.each(['test', 'production'] as const)('does not mount docs or contract in %s', async (env) => {
    const app = await appFor(env);

    for (const route of ['/api/v1/docs', '/api/v1/openapi.json']) {
      const response = await request(app).get(route);

      expect(response.status).toBe(404);
      expect(response.headers['content-type']).toMatch(/^application\/problem\+json/);
      expect(response.body.code).toBe('not_found');
    }
  });
});
