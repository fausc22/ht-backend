import type { OpenAPIRegistry } from '@asteasolutions/zod-to-openapi';
import { z } from 'zod';
import { ADMIN_EMPRESAS_PATH } from '../../core/http/routes.js';
import { pageMetaSchema } from '../../core/http/pagination.js';
import {
  bootstrapCompanyAdminBodySchema,
  companySchema,
  createCompanyBodySchema,
  updateCompanyBodySchema,
} from './schemas.js';

const companyDataSchema = z.object({ data: companySchema }).meta({ id: 'CompanyData' });
const listEnvelope = z
  .object({ data: z.array(companySchema), meta: pageMetaSchema })
  .meta({ id: 'CompanyListData' });
const bootstrapAdminResultSchema = z
  .object({
    membershipId: z.string().uuid(),
    roleId: z.string().uuid(),
    userId: z.string().uuid(),
  })
  .meta({ id: 'BootstrapCompanyAdminResult' });
const bootstrapAdminDataSchema = z
  .object({ data: bootstrapAdminResultSchema })
  .meta({ id: 'BootstrapCompanyAdminData' });

export const empresasOpenApiSchemas = [
  companySchema,
  createCompanyBodySchema,
  updateCompanyBodySchema,
  bootstrapCompanyAdminBodySchema,
  bootstrapAdminResultSchema,
  bootstrapAdminDataSchema,
  companyDataSchema,
  listEnvelope,
] as const;

function problemRef(name: string) {
  return { $ref: `#/components/responses/${name}` };
}

const idParam = {
  name: 'id',
  in: 'path' as const,
  required: true,
  description: 'Public UUID of the company.',
  schema: { type: 'string' as const, format: 'uuid' },
};

const listQueryParams = [
  { $ref: '#/components/parameters/Page' },
  { $ref: '#/components/parameters/PageSize' },
  {
    name: 'q',
    in: 'query' as const,
    required: false,
    description: 'Search by code, name or legalName.',
    schema: { type: 'string' as const, minLength: 1, maxLength: 160 },
  },
  {
    name: 'active',
    in: 'query' as const,
    required: false,
    description: 'Filter by active status.',
    schema: { type: 'string' as const, enum: ['true', 'false'] },
  },
];

export function registerEmpresasOpenApi(registry: OpenAPIRegistry): void {
  const headers = {
    'X-Request-ID': { $ref: '#/components/headers/XRequestId' },
    'Cache-Control': { $ref: '#/components/headers/CacheControlNoStore' },
  };

  registry.registerPath({
    method: 'get',
    path: ADMIN_EMPRESAS_PATH,
    operationId: 'adminListCompanies',
    tags: ['AdminCompanies'],
    summary: 'List companies (technical admin)',
    security: [{ SessionCookie: [] }],
    parameters: listQueryParams,
    responses: {
      200: {
        description: 'Paginated companies.',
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
    path: `${ADMIN_EMPRESAS_PATH}/{id}`,
    operationId: 'adminGetCompany',
    tags: ['AdminCompanies'],
    summary: 'Get company detail (technical admin)',
    security: [{ SessionCookie: [] }],
    parameters: [idParam],
    responses: {
      200: {
        description: 'Company detail.',
        headers,
        content: { 'application/json': { schema: companyDataSchema } },
      },
      401: problemRef('Unauthorized'),
      403: problemRef('Forbidden'),
      404: problemRef('NotFound'),
      422: problemRef('ValidationFailed'),
    },
  });

  registry.registerPath({
    method: 'post',
    path: ADMIN_EMPRESAS_PATH,
    operationId: 'adminCreateCompany',
    tags: ['AdminCompanies'],
    summary: 'Create company (technical admin)',
    security: [{ SessionCookie: [] }],
    requestBody: {
      required: true,
      content: {
        'application/json': { schema: { $ref: '#/components/schemas/CreateCompanyRequest' } },
      },
    },
    responses: {
      201: {
        description: 'Company created.',
        headers,
        content: {
          'application/json': { schema: companyDataSchema },
        },
      },
      401: problemRef('Unauthorized'),
      403: problemRef('Forbidden'),
      409: problemRef('Conflict'),
      422: problemRef('ValidationFailed'),
    },
  });

  registry.registerPath({
    method: 'patch',
    path: `${ADMIN_EMPRESAS_PATH}/{id}`,
    operationId: 'adminUpdateCompany',
    tags: ['AdminCompanies'],
    summary: 'Update company basic data (technical admin)',
    security: [{ SessionCookie: [] }],
    parameters: [idParam],
    requestBody: {
      required: true,
      content: {
        'application/json': { schema: { $ref: '#/components/schemas/UpdateCompanyRequest' } },
      },
    },
    responses: {
      200: {
        description: 'Company updated.',
        headers,
        content: { 'application/json': { schema: companyDataSchema } },
      },
      401: problemRef('Unauthorized'),
      403: problemRef('Forbidden'),
      404: problemRef('NotFound'),
      409: problemRef('Conflict'),
      422: problemRef('ValidationFailed'),
    },
  });

  registry.registerPath({
    method: 'post',
    path: `${ADMIN_EMPRESAS_PATH}/{id}/activar`,
    operationId: 'adminActivateCompany',
    tags: ['AdminCompanies'],
    summary: 'Activate company (technical admin)',
    security: [{ SessionCookie: [] }],
    parameters: [idParam],
    responses: {
      200: {
        description: 'Company activated.',
        headers,
        content: { 'application/json': { schema: companyDataSchema } },
      },
      401: problemRef('Unauthorized'),
      403: problemRef('Forbidden'),
      404: problemRef('NotFound'),
      422: problemRef('ValidationFailed'),
    },
  });

  registry.registerPath({
    method: 'post',
    path: `${ADMIN_EMPRESAS_PATH}/{id}/desactivar`,
    operationId: 'adminDeactivateCompany',
    tags: ['AdminCompanies'],
    summary: 'Deactivate company (technical admin)',
    security: [{ SessionCookie: [] }],
    parameters: [idParam],
    responses: {
      200: {
        description: 'Company deactivated.',
        headers,
        content: { 'application/json': { schema: companyDataSchema } },
      },
      401: problemRef('Unauthorized'),
      403: problemRef('Forbidden'),
      404: problemRef('NotFound'),
      422: problemRef('ValidationFailed'),
    },
  });

  registry.registerPath({
    method: 'post',
    path: `${ADMIN_EMPRESAS_PATH}/{id}/administrador-inicial`,
    operationId: 'adminBootstrapCompanyAdmin',
    tags: ['AdminCompanies'],
    summary: 'Bootstrap initial enterprise administrator (technical admin)',
    security: [{ SessionCookie: [] }],
    parameters: [idParam],
    requestBody: {
      required: true,
      content: {
        'application/json': {
          schema: { $ref: '#/components/schemas/BootstrapCompanyAdminRequest' },
        },
      },
    },
    responses: {
      200: {
        description: 'Initial enterprise administrator assigned.',
        headers,
        content: { 'application/json': { schema: bootstrapAdminDataSchema } },
      },
      401: problemRef('Unauthorized'),
      403: problemRef('Forbidden'),
      404: problemRef('NotFound'),
      409: problemRef('Conflict'),
      422: problemRef('ValidationFailed'),
    },
  });
}
