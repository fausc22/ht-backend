import { z } from 'zod';
import { paginationQuerySchema } from '../../core/http/pagination.js';

export const auditEventSchema = z
  .object({
    id: z.string().uuid(),
    action: z.string(),
    resourceType: z.string(),
    resourceId: z.string().uuid().nullable(),
    actorId: z.string().uuid().nullable(),
    companyId: z.string().uuid().nullable(),
    before: z.unknown().nullable(),
    after: z.unknown().nullable(),
    requestId: z.string(),
    occurredAt: z.string().datetime(),
  })
  .meta({ id: 'AuditEvent' });

export const auditListQuerySchema = paginationQuerySchema
  .extend({
    from: z.coerce.date().optional(),
    to: z.coerce.date().optional(),
    actorId: z.string().uuid().optional(),
    action: z.string().min(1).max(80).optional(),
    resourceType: z.string().min(1).max(64).optional(),
    resourceId: z.string().uuid().optional(),
  })
  .meta({ id: 'AuditListQuery' });

export const auditEventsResponseSchema = z
  .array(auditEventSchema)
  .meta({ id: 'AuditEventsResponse' });
