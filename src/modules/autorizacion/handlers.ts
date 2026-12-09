import type { RequestHandler } from 'express';
import { sendOk } from '../../core/http/respond.js';
import type { PrismaClient } from '../../generated/prisma/client.js';
import { listAuthorizedCompanies, sortedActivePermissions } from './resolve.js';

export function createAuthorizationHandlers(prisma: PrismaClient) {
  const listCompanies: RequestHandler = (request, response, next) => {
    void (async () => {
      try {
        const identity = request.auth;
        if (identity === undefined) {
          next(new Error('listCompanies requires authentication'));
          return;
        }

        const companies = await listAuthorizedCompanies(prisma, identity.userId);
        sendOk(response, companies);
      } catch (error) {
        next(error);
      }
    })();
  };

  const getContext: RequestHandler = (request, response, next) => {
    try {
      const context = request.companyContext;
      if (context === undefined) {
        next(new Error('getContext requires company context'));
        return;
      }

      sendOk(response, {
        company: {
          id: context.companyPublicId,
          code: context.companyCode,
          name: context.companyName,
          membershipId: context.membershipPublicId,
        },
        permissions: sortedActivePermissions(context.permissions),
      });
    } catch (error) {
      next(error);
    }
  };

  return { listCompanies, getContext };
}
