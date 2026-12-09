import { z } from 'zod';
import { paginationQuerySchema } from '../../core/http/pagination.js';
import { CORE_PERMISSION_CODES } from '../autorizacion/index.js';

export const roleIdParamsSchema = z
  .object({
    id: z.string().uuid(),
  })
  .meta({ id: 'RoleIdParams' });

export const roleSchema = z
  .object({
    id: z.string().uuid(),
    code: z.string().min(1).max(64),
    name: z.string().min(1).max(120),
    active: z.boolean(),
    permissionCodes: z.array(z.string()),
  })
  .meta({ id: 'Role' });

export const permissionSchema = z
  .object({
    code: z.enum(CORE_PERMISSION_CODES as [string, ...string[]]),
    description: z.string(),
  })
  .meta({ id: 'PermissionCatalogEntry' });

export const roleListQuerySchema = paginationQuerySchema
  .extend({
    active: z
      .enum(['true', 'false'])
      .transform((value) => value === 'true')
      .optional(),
  })
  .meta({ id: 'RoleListQuery' });

export const createRoleBodySchema = z
  .object({
    code: z
      .string()
      .trim()
      .min(1)
      .max(64)
      .regex(/^[a-z0-9_]+$/, 'Role code must be lowercase alphanumeric with underscores.'),
    name: z.string().trim().min(1).max(120),
    permissionCodes: z.array(z.string().min(1)).default([]),
  })
  .meta({ id: 'CreateRoleRequest' });

export const updateRoleBodySchema = z
  .object({
    name: z.string().trim().min(1).max(120).optional(),
  })
  .refine((body) => Object.keys(body).length > 0, {
    message: 'At least one field is required.',
  })
  .meta({ id: 'UpdateRoleRequest' });

export const replaceRolePermissionsBodySchema = z
  .object({
    permissionCodes: z.array(z.string().min(1)),
  })
  .meta({ id: 'ReplaceRolePermissionsRequest' });
