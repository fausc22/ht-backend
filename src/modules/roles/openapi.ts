import type { OpenAPIRegistry } from '@asteasolutions/zod-to-openapi';
import { z } from 'zod';
import { pageMetaSchema } from '../../core/http/pagination.js';
import { CORE_PERMISOS_PATH, CORE_ROLES_PATH } from '../../core/http/routes.js';
import {
  createRoleBodySchema,
  permissionSchema,
  replaceRolePermissionsBodySchema,
  roleSchema,
  updateRoleBodySchema,
} from './schemas.js';

const roleDataSchema = z.object({ data: roleSchema }).meta({ id: 'RoleData' });
const roleListEnvelope = z
  .object({ data: z.array(roleSchema), meta: pageMetaSchema })
  .meta({ id: 'RoleListData' });
const permissionListEnvelope = z
  .object({ data: z.array(permissionSchema) })
  .meta({ id: 'PermissionListData' });

export const rolesOpenApiSchemas = [
  roleSchema,
  permissionSchema,
  createRoleBodySchema,
  updateRoleBodySchema,
  replaceRolePermissionsBodySchema,
  roleDataSchema,
  roleListEnvelope,
  permissionListEnvelope,
] as const;

function problemRef(name: string) {
  return { $ref: `#/components/responses/${name}` };
}

const empresaHeader = { $ref: '#/components/parameters/XEmpresaId' };
const idParam = {
  name: 'id',
  in: 'path' as const,
  required: true,
  description: 'Public UUID of the role.',
  schema: { type: 'string' as const, format: 'uuid' },
};

export function registerRolesOpenApi(registry: OpenAPIRegistry): void {
  const headers = {
    'X-Request-ID': { $ref: '#/components/headers/XRequestId' },
    'Cache-Control': { $ref: '#/components/headers/CacheControlNoStore' },
  };

  registry.registerPath({
    method: 'get',
    path: CORE_ROLES_PATH,
    operationId: 'coreListRoles',
    tags: ['CoreRoles'],
    summary: 'List roles for the authorized company',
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
        description: 'Paginated roles.',
        headers,
        content: { 'application/json': { schema: roleListEnvelope } },
      },
      401: problemRef('Unauthorized'),
      403: problemRef('Forbidden'),
      422: problemRef('ValidationFailed'),
    },
  });

  registry.registerPath({
    method: 'get',
    path: `${CORE_ROLES_PATH}/{id}`,
    operationId: 'coreGetRole',
    tags: ['CoreRoles'],
    summary: 'Get role detail',
    security: [{ SessionCookie: [] }],
    parameters: [empresaHeader, idParam],
    responses: {
      200: {
        description: 'Role detail.',
        headers,
        content: { 'application/json': { schema: roleDataSchema } },
      },
      401: problemRef('Unauthorized'),
      403: problemRef('Forbidden'),
      404: problemRef('NotFound'),
      422: problemRef('ValidationFailed'),
    },
  });

  registry.registerPath({
    method: 'post',
    path: CORE_ROLES_PATH,
    operationId: 'coreCreateRole',
    tags: ['CoreRoles'],
    summary: 'Create role in the authorized company',
    security: [{ SessionCookie: [] }],
    parameters: [empresaHeader],
    requestBody: {
      required: true,
      content: {
        'application/json': { schema: { $ref: '#/components/schemas/CreateRoleRequest' } },
      },
    },
    responses: {
      201: {
        description: 'Role created.',
        headers,
        content: { 'application/json': { schema: roleDataSchema } },
      },
      401: problemRef('Unauthorized'),
      403: problemRef('Forbidden'),
      409: problemRef('Conflict'),
      422: problemRef('ValidationFailed'),
    },
  });

  registry.registerPath({
    method: 'patch',
    path: `${CORE_ROLES_PATH}/{id}`,
    operationId: 'coreUpdateRole',
    tags: ['CoreRoles'],
    summary: 'Update role name',
    security: [{ SessionCookie: [] }],
    parameters: [empresaHeader, idParam],
    requestBody: {
      required: true,
      content: {
        'application/json': { schema: { $ref: '#/components/schemas/UpdateRoleRequest' } },
      },
    },
    responses: {
      200: {
        description: 'Role updated.',
        headers,
        content: { 'application/json': { schema: roleDataSchema } },
      },
      401: problemRef('Unauthorized'),
      403: problemRef('Forbidden'),
      404: problemRef('NotFound'),
      422: problemRef('ValidationFailed'),
    },
  });

  registry.registerPath({
    method: 'post',
    path: `${CORE_ROLES_PATH}/{id}/activar`,
    operationId: 'coreActivateRole',
    tags: ['CoreRoles'],
    summary: 'Activate role',
    security: [{ SessionCookie: [] }],
    parameters: [empresaHeader, idParam],
    responses: {
      200: {
        description: 'Role activated.',
        headers,
        content: { 'application/json': { schema: roleDataSchema } },
      },
      401: problemRef('Unauthorized'),
      403: problemRef('Forbidden'),
      404: problemRef('NotFound'),
      422: problemRef('ValidationFailed'),
    },
  });

  registry.registerPath({
    method: 'post',
    path: `${CORE_ROLES_PATH}/{id}/desactivar`,
    operationId: 'coreDeactivateRole',
    tags: ['CoreRoles'],
    summary: 'Deactivate role',
    security: [{ SessionCookie: [] }],
    parameters: [empresaHeader, idParam],
    responses: {
      200: {
        description: 'Role deactivated.',
        headers,
        content: { 'application/json': { schema: roleDataSchema } },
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
    path: `${CORE_ROLES_PATH}/{id}/permisos`,
    operationId: 'coreReplaceRolePermissions',
    tags: ['CoreRoles'],
    summary: 'Replace permissions assigned to a role',
    security: [{ SessionCookie: [] }],
    parameters: [empresaHeader, idParam],
    requestBody: {
      required: true,
      content: {
        'application/json': {
          schema: { $ref: '#/components/schemas/ReplaceRolePermissionsRequest' },
        },
      },
    },
    responses: {
      200: {
        description: 'Role permissions replaced.',
        headers,
        content: { 'application/json': { schema: roleDataSchema } },
      },
      401: problemRef('Unauthorized'),
      403: problemRef('Forbidden'),
      404: problemRef('NotFound'),
      409: problemRef('Conflict'),
      422: problemRef('ValidationFailed'),
    },
  });

  registry.registerPath({
    method: 'get',
    path: CORE_PERMISOS_PATH,
    operationId: 'coreListPermissions',
    tags: ['CorePermissions'],
    summary: 'List Core permission catalog entries',
    security: [{ SessionCookie: [] }],
    parameters: [empresaHeader],
    responses: {
      200: {
        description: 'Permission catalog.',
        headers,
        content: { 'application/json': { schema: permissionListEnvelope } },
      },
      401: problemRef('Unauthorized'),
      403: problemRef('Forbidden'),
      422: problemRef('ValidationFailed'),
    },
  });
}
