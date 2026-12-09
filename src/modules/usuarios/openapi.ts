import type { OpenAPIRegistry } from '@asteasolutions/zod-to-openapi';
import { z } from 'zod';
import { pageMetaSchema } from '../../core/http/pagination.js';
import { ADMIN_USUARIOS_PATH } from '../../core/http/routes.js';
import { adminUserSchema, createUserBodySchema, updateUserBodySchema } from './schemas.js';

const adminUserDataSchema = z.object({ data: adminUserSchema }).meta({ id: 'AdminUserData' });
const listEnvelope = z
  .object({ data: z.array(adminUserSchema), meta: pageMetaSchema })
  .meta({ id: 'AdminUserListData' });
const revokeSessionsResultSchema = z
  .object({ revoked: z.number().int().min(0) })
  .meta({ id: 'RevokeSessionsResult' });
const revokeSessionsDataSchema = z
  .object({ data: revokeSessionsResultSchema })
  .meta({ id: 'RevokeSessionsData' });

export const usuariosOpenApiSchemas = [
  adminUserSchema,
  createUserBodySchema,
  updateUserBodySchema,
  adminUserDataSchema,
  revokeSessionsResultSchema,
  revokeSessionsDataSchema,
  listEnvelope,
] as const;

function problemRef(name: string) {
  return { $ref: `#/components/responses/${name}` };
}

const idParam = {
  name: 'id',
  in: 'path' as const,
  required: true,
  description: 'Public UUID of the user.',
  schema: { type: 'string' as const, format: 'uuid' },
};

const listQueryParams = [
  { $ref: '#/components/parameters/Page' },
  { $ref: '#/components/parameters/PageSize' },
  {
    name: 'q',
    in: 'query' as const,
    required: false,
    description: 'Search by email, firstName or lastName.',
    schema: { type: 'string' as const, minLength: 1, maxLength: 254 },
  },
  {
    name: 'active',
    in: 'query' as const,
    required: false,
    description: 'Filter by active status.',
    schema: { type: 'string' as const, enum: ['true', 'false'] },
  },
];

export function registerUsuariosOpenApi(registry: OpenAPIRegistry): void {
  const headers = {
    'X-Request-ID': { $ref: '#/components/headers/XRequestId' },
    'Cache-Control': { $ref: '#/components/headers/CacheControlNoStore' },
  };

  registry.registerPath({
    method: 'get',
    path: ADMIN_USUARIOS_PATH,
    operationId: 'adminListUsers',
    tags: ['AdminUsers'],
    summary: 'List users (technical admin)',
    security: [{ SessionCookie: [] }],
    parameters: listQueryParams,
    responses: {
      200: {
        description: 'Paginated users.',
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
    path: `${ADMIN_USUARIOS_PATH}/{id}`,
    operationId: 'adminGetUser',
    tags: ['AdminUsers'],
    summary: 'Get user detail (technical admin)',
    security: [{ SessionCookie: [] }],
    parameters: [idParam],
    responses: {
      200: {
        description: 'User detail.',
        headers,
        content: { 'application/json': { schema: adminUserDataSchema } },
      },
      401: problemRef('Unauthorized'),
      403: problemRef('Forbidden'),
      404: problemRef('NotFound'),
      422: problemRef('ValidationFailed'),
    },
  });

  registry.registerPath({
    method: 'post',
    path: ADMIN_USUARIOS_PATH,
    operationId: 'adminCreateUser',
    tags: ['AdminUsers'],
    summary: 'Create user with temporary password (technical admin)',
    security: [{ SessionCookie: [] }],
    requestBody: {
      required: true,
      content: {
        'application/json': { schema: { $ref: '#/components/schemas/CreateUserRequest' } },
      },
    },
    responses: {
      201: {
        description: 'User created; mustChangePassword is true.',
        headers,
        content: {
          'application/json': { schema: adminUserDataSchema },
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
    path: `${ADMIN_USUARIOS_PATH}/{id}`,
    operationId: 'adminUpdateUser',
    tags: ['AdminUsers'],
    summary: 'Update user personal data (technical admin)',
    security: [{ SessionCookie: [] }],
    parameters: [idParam],
    requestBody: {
      required: true,
      content: {
        'application/json': { schema: { $ref: '#/components/schemas/UpdateUserRequest' } },
      },
    },
    responses: {
      200: {
        description: 'User updated.',
        headers,
        content: { 'application/json': { schema: adminUserDataSchema } },
      },
      401: problemRef('Unauthorized'),
      403: problemRef('Forbidden'),
      404: problemRef('NotFound'),
      422: problemRef('ValidationFailed'),
    },
  });

  registry.registerPath({
    method: 'post',
    path: `${ADMIN_USUARIOS_PATH}/{id}/activar`,
    operationId: 'adminActivateUser',
    tags: ['AdminUsers'],
    summary: 'Activate user (technical admin)',
    security: [{ SessionCookie: [] }],
    parameters: [idParam],
    responses: {
      200: {
        description: 'User activated.',
        headers,
        content: { 'application/json': { schema: adminUserDataSchema } },
      },
      401: problemRef('Unauthorized'),
      403: problemRef('Forbidden'),
      404: problemRef('NotFound'),
      422: problemRef('ValidationFailed'),
    },
  });

  registry.registerPath({
    method: 'post',
    path: `${ADMIN_USUARIOS_PATH}/{id}/desactivar`,
    operationId: 'adminDeactivateUser',
    tags: ['AdminUsers'],
    summary: 'Deactivate user globally (technical admin)',
    security: [{ SessionCookie: [] }],
    parameters: [idParam],
    responses: {
      200: {
        description: 'User deactivated and active sessions revoked.',
        headers,
        content: { 'application/json': { schema: adminUserDataSchema } },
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
    path: `${ADMIN_USUARIOS_PATH}/{id}/revocar-sesiones`,
    operationId: 'adminRevokeUserSessions',
    tags: ['AdminUsers'],
    summary: 'Revoke all active sessions for a user (technical admin)',
    security: [{ SessionCookie: [] }],
    parameters: [idParam],
    responses: {
      200: {
        description: 'Active sessions revoked.',
        headers,
        content: { 'application/json': { schema: revokeSessionsDataSchema } },
      },
      401: problemRef('Unauthorized'),
      403: problemRef('Forbidden'),
      404: problemRef('NotFound'),
      422: problemRef('ValidationFailed'),
    },
  });
}
