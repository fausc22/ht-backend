import { z } from 'zod';
import { paginationQuerySchema } from '../../core/http/pagination.js';

export const publicIdParamsSchema = z
  .object({
    id: z.string().uuid(),
  })
  .meta({ id: 'PublicIdParams' });

export const companySchema = z
  .object({
    id: z.string().uuid(),
    code: z.string().min(1).max(32),
    name: z.string().min(1).max(160),
    legalName: z.string().max(200).nullable(),
    taxId: z.string().max(11).nullable(),
    active: z.boolean(),
  })
  .meta({ id: 'Company' });

export const companyListQuerySchema = paginationQuerySchema
  .extend({
    q: z.string().min(1).max(160).optional(),
    active: z
      .enum(['true', 'false'])
      .transform((value) => value === 'true')
      .optional(),
  })
  .meta({ id: 'CompanyListQuery' });

export const createCompanyBodySchema = z
  .object({
    code: z.string().trim().min(1).max(32),
    name: z.string().trim().min(1).max(160),
    legalName: z.string().trim().min(1).max(200).optional(),
    taxId: z
      .string()
      .trim()
      .regex(/^\d{11}$/, 'taxId must be 11 digits')
      .optional(),
  })
  .meta({ id: 'CreateCompanyRequest' });

export const updateCompanyBodySchema = z
  .object({
    name: z.string().trim().min(1).max(160).optional(),
    legalName: z.string().trim().min(1).max(200).nullable().optional(),
    taxId: z
      .string()
      .trim()
      .regex(/^\d{11}$/, 'taxId must be 11 digits')
      .nullable()
      .optional(),
  })
  .refine((body) => Object.keys(body).length > 0, {
    message: 'At least one field is required.',
  })
  .meta({ id: 'UpdateCompanyRequest' });

export const bootstrapCompanyAdminBodySchema = z
  .object({
    userId: z.string().uuid(),
  })
  .meta({ id: 'BootstrapCompanyAdminRequest' });
