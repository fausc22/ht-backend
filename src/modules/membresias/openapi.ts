import type { OpenAPIRegistry } from '@asteasolutions/zod-to-openapi';
import { z } from 'zod';
import { pageMetaSchema } from '../../core/http/pagination.js';
import { CORE_MEMBRESIAS_PATH } from '../../core/http/routes.js';
import {
  createMembershipBodySchema,
  membershipSchema,
  replaceMembershipRolesBodySchema,
} from './schemas.js';

const membershipDataSchema = z.object({ data: membershipSchema }).meta({ id: 'MembershipData' });
const listEnvelope = z
  .object({ data: z.array(membershipSchema), meta: pageMetaSchema })
  .meta({ id: 'MembershipListData' });

export const membresiasOpenApiSchemas = [
  membershipSchema,
  createMembershipBodySchema,
  replaceMembershipRolesBodySchema,
  membershipDataSchema,
  listEnvelope,
] as const;

function problemRef(name: string) {
  return { $ref: `#/components/responses/${name}` };
}

const empresaHeader = { $ref: '#/components/parameters/XEmpresaId' };
const idParam = {
  name: 'id',
  in: 'path' as const,
  required: true,
  description: 'Public UUID of the membership.',
  schema: { type: 'string' as const, format: 'uuid' },
};

export function registerMembresiasOpenApi(registry: OpenAPIRegistry): void {
  const headers = {
    'X-Request-ID': { $ref: '#/components/headers/XRequestId' },
    'Cache-Control': { $ref: '#/components/headers/CacheControlNoStore' },
  };

  registry.registerPath({
    method: 'get',
    path: CORE_MEMBRESIAS_PATH,
    operationId: 'coreListMemberships',
    tags: ['CoreMemberships'],
    summary: 'List memberships for the authorized company',
    security: [{ SessionCookie: [] }],
    parameters: [
      empresaHeader,
      { $ref: '#/components/parameters/Page' },
      { $ref: '#/components/parameters/PageSize' },
      {
        name: 'active',
        in: 'query' as const,
        required: false,
        description: 'Filter by active status.',
        schema: { type: 'string' as const, enum: ['true', 'false'] },
      },
    ],
    responses: {
      200: {
        description: 'Paginated memberships.',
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
    path: `${CORE_MEMBRESIAS_PATH}/{id}`,
    operationId: 'coreGetMembership',
    tags: ['CoreMemberships'],
    summary: 'Get membership detail',
    security: [{ SessionCookie: [] }],
    parameters: [empresaHeader, idParam],
    responses: {
      200: {
        description: 'Membership detail.',
        headers,
        content: { 'application/json': { schema: membershipDataSchema } },
      },
      401: problemRef('Unauthorized'),
      403: problemRef('Forbidden'),
      404: problemRef('NotFound'),
      422: problemRef('ValidationFailed'),
    },
  });

  registry.registerPath({
    method: 'post',
    path: CORE_MEMBRESIAS_PATH,
    operationId: 'coreCreateMembership',
    tags: ['CoreMemberships'],
    summary: 'Create membership in the authorized company',
    security: [{ SessionCookie: [] }],
    parameters: [empresaHeader],
    requestBody: {
      required: true,
      content: {
        'application/json': {
          schema: { $ref: '#/components/schemas/CreateMembershipRequest' },
        },
      },
    },
    responses: {
      201: {
        description: 'Membership created.',
        headers,
        content: { 'application/json': { schema: membershipDataSchema } },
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
    path: `${CORE_MEMBRESIAS_PATH}/{id}/activar`,
    operationId: 'coreActivateMembership',
    tags: ['CoreMemberships'],
    summary: 'Activate membership',
    security: [{ SessionCookie: [] }],
    parameters: [empresaHeader, idParam],
    responses: {
      200: {
        description: 'Membership activated.',
        headers,
        content: { 'application/json': { schema: membershipDataSchema } },
      },
      401: problemRef('Unauthorized'),
      403: problemRef('Forbidden'),
      404: problemRef('NotFound'),
      422: problemRef('ValidationFailed'),
    },
  });

  registry.registerPath({
    method: 'post',
    path: `${CORE_MEMBRESIAS_PATH}/{id}/desactivar`,
    operationId: 'coreDeactivateMembership',
    tags: ['CoreMemberships'],
    summary: 'Deactivate membership',
    security: [{ SessionCookie: [] }],
    parameters: [empresaHeader, idParam],
    responses: {
      200: {
        description: 'Membership deactivated.',
        headers,
        content: { 'application/json': { schema: membershipDataSchema } },
      },
      401: problemRef('Unauthorized'),
      403: problemRef('Forbidden'),
      404: problemRef('NotFound'),
      409: problemRef('Conflict'),
      422: problemRef('ValidationFailed'),
    },
  });

  registry.registerPath({
    method: 'put',
    path: `${CORE_MEMBRESIAS_PATH}/{id}/roles`,
    operationId: 'coreReplaceMembershipRoles',
    tags: ['CoreMemberships'],
    summary: 'Replace roles assigned to a membership',
    security: [{ SessionCookie: [] }],
    parameters: [empresaHeader, idParam],
    requestBody: {
      required: true,
      content: {
        'application/json': {
          schema: { $ref: '#/components/schemas/ReplaceMembershipRolesRequest' },
        },
      },
    },
    responses: {
      200: {
        description: 'Membership roles replaced.',
        headers,
        content: { 'application/json': { schema: membershipDataSchema } },
      },
      401: problemRef('Unauthorized'),
      403: problemRef('Forbidden'),
      404: problemRef('NotFound'),
      409: problemRef('Conflict'),
      422: problemRef('ValidationFailed'),
    },
  });
}
