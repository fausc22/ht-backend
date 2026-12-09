import { z } from 'zod';

export const loginBodySchema = z
  .object({
    email: z.string().min(1).max(254),
    password: z.string().min(1).max(512),
  })
  .meta({ id: 'AuthLoginRequest' });

export const changePasswordBodySchema = z
  .object({
    currentPassword: z.string().min(1).max(512),
    newPassword: z.string().min(1).max(512),
  })
  .meta({ id: 'AuthChangePasswordRequest' });

export const publicUserSchema = z
  .object({
    id: z.string().uuid(),
    email: z.string().email(),
    firstName: z.string(),
    lastName: z.string(),
    technicalAdmin: z.boolean(),
    mustChangePassword: z.boolean(),
  })
  .meta({ id: 'AuthUser' });

export const loginResponseSchema = z
  .object({
    user: publicUserSchema,
    csrfToken: z.string().min(1),
  })
  .meta({ id: 'AuthLoginResponse' });

export const csrfResponseSchema = z
  .object({
    csrfToken: z.string().min(1),
  })
  .meta({ id: 'AuthCsrfResponse' });

export const changePasswordResponseSchema = z
  .object({
    csrfToken: z.string().min(1),
  })
  .meta({ id: 'AuthChangePasswordResponse' });
