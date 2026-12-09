import { z } from 'zod';
import { CORE_PERMISSION_CODES } from './catalog.js';

export const authorizedCompanySchema = z
  .object({
    id: z.string().uuid(),
    code: z.string().min(1),
    name: z.string().min(1),
    membershipId: z.string().uuid(),
  })
  .meta({ id: 'AuthorizedCompany' });

export const authorizedCompaniesResponseSchema = z
  .array(authorizedCompanySchema)
  .meta({ id: 'AuthorizedCompaniesResponse' });

export const authorizedContextSchema = z
  .object({
    company: authorizedCompanySchema,
    permissions: z.array(z.enum(CORE_PERMISSION_CODES as [string, ...string[]])),
  })
  .meta({ id: 'AuthorizedContextResponse' });
