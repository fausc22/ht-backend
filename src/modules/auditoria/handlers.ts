import type { RequestHandler } from 'express';
import { buildPageMeta } from '../../core/http/pagination.js';
import { sendOk } from '../../core/http/respond.js';
import { getValidated } from '../../core/http/validate.js';
import type { auditListQuerySchema } from './schemas.js';
import { queryAuditEvents } from './service.js';
import type { PrismaClient } from '../../generated/prisma/client.js';

export function createAuditoriaHandlers(prisma: PrismaClient) {
  const listGlobal: RequestHandler = (request, response, next) => {
    void (async () => {
      try {
        const { query } = getValidated<{ query: typeof auditListQuerySchema }>(request);
        const result = await queryAuditEvents(prisma, {
          page: query.page,
          pageSize: query.pageSize,
          from: query.from,
          to: query.to,
          actorPublicId: query.actorId,
          action: query.action,
          resourceType: query.resourceType,
          resourcePublicId: query.resourceId,
          companyId: null,
          companyScope: 'all',
        });
        sendOk(response, result.items, buildPageMeta(query, result.total));
      } catch (error) {
        next(error);
      }
    })();
  };

  const listCompany: RequestHandler = (request, response, next) => {
    void (async () => {
      try {
        const context = request.companyContext!;
        const { query } = getValidated<{ query: typeof auditListQuerySchema }>(request);
        const result = await queryAuditEvents(prisma, {
          page: query.page,
          pageSize: query.pageSize,
          from: query.from,
          to: query.to,
          actorPublicId: query.actorId,
          action: query.action,
          resourceType: query.resourceType,
          resourcePublicId: query.resourceId,
          companyId: context.companyId,
          companyScope: 'company',
        });
        sendOk(response, result.items, buildPageMeta(query, result.total));
      } catch (error) {
        next(error);
      }
    })();
  };

  return { listGlobal, listCompany };
}
