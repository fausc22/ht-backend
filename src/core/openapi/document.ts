import { OpenAPIRegistry, OpenApiGeneratorV31 } from '@asteasolutions/zod-to-openapi';
import { z } from 'zod';
import { PROBLEM_CODES, PROBLEM_DEFINITIONS, type ProblemCode } from '../errors/http-error.js';
import { PROBLEM_CONTENT_TYPE, fieldErrorSchema, problemDetailsSchema } from '../errors/problem.js';
import { healthLiveResponseSchema, healthReadyResponseSchema } from '../http/health.js';
import { pageMetaSchema, paginationQuerySchema } from '../http/pagination.js';
import { REQUEST_ID_HEADER } from '../http/request-id.js';
import { API_BASE_PATH, HEALTH_LIVE_PATH, HEALTH_READY_PATH } from '../http/routes.js';

/**
 * Semantic version of the published contract (`openapi/openapi.json`).
 * Additive changes raise the minor version. A breaking change is not allowed
 * inside `/api/v1`: it requires a new `/api/v2` surface.
 */
export const API_CONTRACT_VERSION = '0.5.2';

const REQUEST_ID_HEADER_REF = { $ref: '#/components/headers/XRequestId' };

const PROBLEM_RESPONSE_NAMES: Readonly<Record<ProblemCode, string>> = {
  bad_request: 'BadRequest',
  unauthorized: 'Unauthorized',
  forbidden: 'Forbidden',
  not_found: 'NotFound',
  conflict: 'Conflict',
  payload_too_large: 'PayloadTooLarge',
  validation_failed: 'ValidationFailed',
  too_many_requests: 'TooManyRequests',
  internal_error: 'InternalError',
  service_unavailable: 'ServiceUnavailable',
};

const BASE_COMPONENT_SCHEMAS = [
  fieldErrorSchema,
  problemDetailsSchema,
  pageMetaSchema,
  healthLiveResponseSchema,
  healthReadyResponseSchema,
];

export interface OpenApiDocumentOptions {
  readonly extraSchemas?: readonly z.ZodType[];
  readonly register?: (registry: OpenAPIRegistry) => void;
  readonly extraTags?: ReadonlyArray<{ name: string; description: string }>;
  readonly extraDescription?: string;
}

/** Query parameter component derived from the same Zod field the validator uses. */
function queryParameter(name: string, description: string, schema: z.ZodType) {
  const { $schema: _dialect, ...jsonSchema } = z.toJSONSchema(schema, {
    target: 'draft-2020-12',
    io: 'input',
  });

  return {
    name,
    in: 'query' as const,
    required: false,
    description,
    schema: JSON.parse(JSON.stringify(jsonSchema)),
  };
}

function buildRegistry(register?: (registry: OpenAPIRegistry) => void): OpenAPIRegistry {
  const registry = new OpenAPIRegistry();

  registry.registerComponent('headers', 'XRequestId', {
    description:
      'Correlation id of the request. A well-formed UUID sent by the client in `X-Request-ID` is echoed back; any other value is replaced by a generated UUID.',
    schema: { type: 'string', format: 'uuid' },
  });

  registry.registerComponent(
    'parameters',
    'Page',
    queryParameter('page', 'Page number, starting at 1.', paginationQuerySchema.shape.page),
  );
  registry.registerComponent(
    'parameters',
    'PageSize',
    queryParameter('pageSize', 'Items per page.', paginationQuerySchema.shape.pageSize),
  );

  for (const code of PROBLEM_CODES) {
    const definition = PROBLEM_DEFINITIONS[code];
    registry.registerComponent('responses', PROBLEM_RESPONSE_NAMES[code], {
      description: `${definition.title} (RFC 9457 Problem Details, code \`${code}\`).`,
      headers: { [REQUEST_ID_HEADER]: REQUEST_ID_HEADER_REF },
      content: {
        [PROBLEM_CONTENT_TYPE]: { schema: { $ref: '#/components/schemas/ProblemDetails' } },
      },
    });
  }

  registry.registerPath({
    method: 'get',
    path: HEALTH_LIVE_PATH,
    operationId: 'getHealthLive',
    tags: ['Health'],
    summary: 'Liveness probe',
    description:
      'Reports that the process answers. It does not depend on MySQL and is not rate limited. This technical endpoint is not wrapped in `data`.',
    responses: {
      200: {
        description: 'The process is alive.',
        headers: { [REQUEST_ID_HEADER]: REQUEST_ID_HEADER_REF },
        content: { 'application/json': { schema: healthLiveResponseSchema } },
      },
      500: { $ref: `#/components/responses/${PROBLEM_RESPONSE_NAMES.internal_error}` },
    },
  });

  registry.registerPath({
    method: 'get',
    path: HEALTH_READY_PATH,
    operationId: 'getHealthReady',
    tags: ['Health'],
    summary: 'Readiness probe',
    description:
      'Reports that the process can reach MySQL with a cheap `SELECT 1`. It never writes, never queries commercial tables and never returns connection details. This technical endpoint is not wrapped in `data`.',
    responses: {
      200: {
        description: 'The process is ready to handle persistence-backed work.',
        headers: { [REQUEST_ID_HEADER]: REQUEST_ID_HEADER_REF },
        content: { 'application/json': { schema: healthReadyResponseSchema } },
      },
      503: { $ref: `#/components/responses/${PROBLEM_RESPONSE_NAMES.service_unavailable}` },
      500: { $ref: `#/components/responses/${PROBLEM_RESPONSE_NAMES.internal_error}` },
    },
  });

  register?.(registry);
  return registry;
}

export function createOpenApiDocument(options: OpenApiDocumentOptions = {}) {
  const schemas = [...BASE_COMPONENT_SCHEMAS, ...(options.extraSchemas ?? [])];
  const generator = new OpenApiGeneratorV31([
    ...schemas.map((schema) => ({ type: 'schema' as const, schema })),
    ...buildRegistry(options.register).definitions,
  ]);

  const description = [
    `REST API served under \`${API_BASE_PATH}\`.`,
    'Errors use RFC 9457 Problem Details (`application/problem+json`) with the `code`, `requestId` and `errors` extensions.',
    'Successful JSON resources and collections use `{ "data": ..., "meta": ... }`.',
    'BIGINT and DECIMAL values are serialized as JSON strings.',
    ...(options.extraDescription === undefined ? [] : [options.extraDescription]),
  ].join('\n\n');

  return generator.generateDocument({
    openapi: '3.1.0',
    info: {
      title: 'ERP HT Semillas / Mahonega API',
      version: API_CONTRACT_VERSION,
      description,
    },
    servers: [{ url: '/', description: 'Same origin, behind the reverse proxy.' }],
    tags: [
      { name: 'Health', description: 'Technical process checks.' },
      ...(options.extraTags ?? []),
    ],
  });
}

/** Stable serialization used for the versioned artifact and for the consistency check. */
export function serializeOpenApiDocument(
  document: ReturnType<typeof createOpenApiDocument>,
): string {
  return `${JSON.stringify(document, null, 2)}\n`;
}
