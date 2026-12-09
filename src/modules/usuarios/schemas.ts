import { z } from 'zod';
import { paginationQuerySchema } from '../../core/http/pagination.js';

export const userPublicIdParamsSchema = z
  .object({
    id: z.string().uuid(),
  })
  .meta({ id: 'UserPublicIdParams' });

export const adminUserSchema = z
  .object({
    id: z.string().uuid(),
    email: z.string().email(),
    firstName: z.string(),
    lastName: z.string(),
    active: z.boolean(),
    mustChangePassword: z.boolean(),
    technicalAdmin: z.boolean(),
  })
  .meta({ id: 'AdminUser' });

export const userListQuerySchema = paginationQuerySchema
  .extend({
    q: z.string().min(1).max(254).optional(),
    active: z
      .enum(['true', 'false'])
      .transform((value) => value === 'true')
      .optional(),
  })
  .meta({ id: 'UserListQuery' });

export const createUserBodySchema = z
  .object({
    email: z.string().min(1).max(254),
    firstName: z.string().trim().min(1).max(80),
    lastName: z.string().trim().min(1).max(80),
    password: z.string().min(1).max(512),
  })
  .meta({ id: 'CreateUserRequest' });

export const updateUserBodySchema = z
  .object({
    firstName: z.string().trim().min(1).max(80).optional(),
    lastName: z.string().trim().min(1).max(80).optional(),
  })
  .refine((body) => Object.keys(body).length > 0, {
    message: 'At least one field is required.',
  })
  .meta({ id: 'UpdateUserRequest' });
