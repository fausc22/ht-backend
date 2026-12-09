import type { OpenAPIRegistry } from '@asteasolutions/zod-to-openapi';
import { z } from 'zod';
import { AUTH_BASE_PATH } from '../../core/http/routes.js';
import {
  authorizedCompaniesResponseSchema,
  authorizedCompanySchema,
  authorizedContextSchema,
} from './schemas.js';
import { COMPANY_ID_HEADER_NAME } from './types.js';

const dataEnvelope = (schema: z.ZodType, id: string) => z.object({ data: schema }).meta({ id });

export const authorizedCompaniesDataSchema = dataEnvelope(
  authorizedCompaniesResponseSchema,
  'AuthorizedCompaniesData',
);
export const authorizedContextDataSchema = dataEnvelope(
  authorizedContextSchema,
  'AuthorizedContextData',
);

export const authzOpenApiSchemas = [
  authorizedCompanySchema,
  authorizedCompaniesResponseSchema,
  authorizedContextSchema,
  authorizedCompaniesDataSchema,
  authorizedContextDataSchema,
] as const;

function problemRef(name: string) {
  return { $ref: `#/components/responses/${name}` };
}

export function registerAuthzOpenApi(registry: OpenAPIRegistry): void {
  registry.registerComponent('parameters', 'XEmpresaId', {
    name: COMPANY_ID_HEADER_NAME,
    in: 'header',
    required: true,
    description:
      'Public UUID of the company selected for this request. Not stored in the session; each tab may send a different value.',
    schema: { type: 'string', format: 'uuid' },
  });

  const requestId = { $ref: '#/components/headers/XRequestId' };
  const authHeaders = {
    'X-Request-ID': requestId,
    'Cache-Control': { $ref: '#/components/headers/CacheControlNoStore' },
  };

  registry.registerPath({
    method: 'get',
    path: `${AUTH_BASE_PATH}/empresas`,
    operationId: 'authListCompanies',
    tags: ['Authorization'],
    summary: 'List companies available to the authenticated user',
    description:
      'Returns only active companies with an active membership for the current user. Public UUIDs only.',
    security: [{ SessionCookie: [] }],
    responses: {
      200: {
        description: 'Authorized companies.',
        headers: authHeaders,
        content: { 'application/json': { schema: authorizedCompaniesDataSchema } },
      },
      401: problemRef('Unauthorized'),
      503: problemRef('ServiceUnavailable'),
      500: problemRef('InternalError'),
    },
  });

  registry.registerPath({
    method: 'get',
    path: `${AUTH_BASE_PATH}/contexto`,
    operationId: 'authGetCompanyContext',
    tags: ['Authorization'],
    summary: 'Resolve company context and effective permissions',
    description:
      'Requires authentication and `X-Empresa-Id`. Returns the authorized company and the union of active role permissions from the Core catalog. Missing membership, inactive company, or foreign company share a generic 403.',
    security: [{ SessionCookie: [] }],
    parameters: [{ $ref: '#/components/parameters/XEmpresaId' }],
    responses: {
      200: {
        description: 'Authorized company context.',
        headers: authHeaders,
        content: { 'application/json': { schema: authorizedContextDataSchema } },
      },
      401: problemRef('Unauthorized'),
      403: problemRef('Forbidden'),
      422: problemRef('ValidationFailed'),
      503: problemRef('ServiceUnavailable'),
      500: problemRef('InternalError'),
    },
  });
}
