import { z } from 'zod';
import { paginationQuerySchema } from '../../core/http/pagination.js';

export const membershipIdParamsSchema = z
  .object({
    id: z.string().uuid(),
  })
  .meta({ id: 'MembershipIdParams' });

export const membershipSchema = z
  .object({
    id: z.string().uuid(),
    active: z.boolean(),
    user: z.object({
      id: z.string().uuid(),
      email: z.string().email(),
      firstName: z.string(),
      lastName: z.string(),
      active: z.boolean(),
    }),
    roleIds: z.array(z.string().uuid()),
  })
  .meta({ id: 'Membership' });

export const membershipListQuerySchema = paginationQuerySchema
  .extend({
    active: z
      .enum(['true', 'false'])
      .transform((value) => value === 'true')
      .optional(),
  })
  .meta({ id: 'MembershipListQuery' });

export const createMembershipBodySchema = z
  .object({
    email: z.string().min(1).max(254),
    roleIds: z.array(z.string().uuid()).default([]),
  })
  .meta({ id: 'CreateMembershipRequest' });

export const replaceMembershipRolesBodySchema = z
  .object({
    roleIds: z.array(z.string().uuid()),
  })
  .meta({ id: 'ReplaceMembershipRolesRequest' });
