import type { OpenAPIRegistry } from '@asteasolutions/zod-to-openapi';
import { z } from 'zod';
import { pageMetaSchema } from '../../core/http/pagination.js';
import { ADMIN_AUDITORIA_PATH, CORE_AUDITORIA_PATH } from '../../core/http/routes.js';
import { auditEventSchema, auditListQuerySchema } from './schemas.js';

const listEnvelope = z
  .object({ data: z.array(auditEventSchema), meta: pageMetaSchema })
  .meta({ id: 'AuditEventListData' });

export const auditoriaOpenApiSchemas = [
  auditEventSchema,
  auditListQuerySchema,
  listEnvelope,
] as const;

function problemRef(name: string) {
  return { $ref: `#/components/responses/${name}` };
}

const auditQueryParams = [
  { $ref: '#/components/parameters/Page' },
  { $ref: '#/components/parameters/PageSize' },
  {
    name: 'from',
    in: 'query' as const,
    required: false,
    description: 'Start instant (ISO-8601 UTC).',
    schema: { type: 'string' as const, format: 'date-time' },
  },
  {
    name: 'to',
    in: 'query' as const,
    required: false,
    description: 'End instant (ISO-8601 UTC).',
    schema: { type: 'string' as const, format: 'date-time' },
  },
  {
    name: 'actorId',
    in: 'query' as const,
    required: false,
    description: 'Actor public UUID.',
    schema: { type: 'string' as const, format: 'uuid' },
  },
  {
    name: 'action',
    in: 'query' as const,
    required: false,
    description: 'Exact audit action code.',
    schema: { type: 'string' as const, minLength: 1, maxLength: 80 },
  },
  {
    name: 'resourceType',
    in: 'query' as const,
    required: false,
    description: 'Exact resource type.',
    schema: { type: 'string' as const, minLength: 1, maxLength: 64 },
  },
  {
    name: 'resourceId',
    in: 'query' as const,
    required: false,
    description: 'Target resource public UUID.',
    schema: { type: 'string' as const, format: 'uuid' },
  },
];

export function registerAuditoriaOpenApi(registry: OpenAPIRegistry): void {
  const headers = {
    'X-Request-ID': { $ref: '#/components/headers/XRequestId' },
    'Cache-Control': { $ref: '#/components/headers/CacheControlNoStore' },
  };

  registry.registerPath({
    method: 'get',
    path: ADMIN_AUDITORIA_PATH,
    operationId: 'adminListAuditEvents',
    tags: ['AdminAudit'],
    summary: 'List audit events (technical admin)',
    security: [{ SessionCookie: [] }],
    parameters: auditQueryParams,
    responses: {
      200: {
        description: 'Paginated audit events.',
        headers,
        content: { 'application/json': { schema: listEnvelope } },
      },
      401: problemRef('Unauthorized'),
      403: problemRef('Forbidden'),
      422: problemRef('ValidationFailed'),
    },
  });

  registry.registerPath({
    method: 'get',
    path: CORE_AUDITORIA_PATH,
    operationId: 'coreListAuditEvents',
    tags: ['CoreAudit'],
    summary: 'List company-scoped audit events',
    security: [{ SessionCookie: [] }],
    parameters: [{ $ref: '#/components/parameters/XEmpresaId' }, ...auditQueryParams],
    responses: {
      200: {
        description: 'Paginated company audit events.',
        headers,
        content: { 'application/json': { schema: listEnvelope } },
      },
      401: problemRef('Unauthorized'),
      403: problemRef('Forbidden'),
      422: problemRef('ValidationFailed'),
    },
  });
}
