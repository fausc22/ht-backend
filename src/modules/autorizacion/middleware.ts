import type { RequestHandler } from 'express';
import { httpErrors } from '../../core/errors/http-error.js';
import { getRequestId } from '../../core/http/request-id.js';
import type { PrismaClient } from '../../generated/prisma/client.js';
import { recordSecurityEvent } from '../auditoria/index.js';
import { isCorePermissionCode, type CorePermissionCode } from './catalog.js';
import { isTechnicalAdmin, resolveCompanyContext } from './resolve.js';
import { COMPANY_ID_HEADER } from './types.js';

const UUID_V7_OR_CANONICAL = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function readCompanyPublicId(headerValue: string | string[] | undefined): string | undefined {
  if (typeof headerValue === 'string') {
    return headerValue.trim();
  }
  if (Array.isArray(headerValue) && typeof headerValue[0] === 'string') {
    return headerValue[0].trim();
  }
  return undefined;
}

export function createRequireEmpresaContext(prisma: PrismaClient): RequestHandler {
  return (request, _response, next) => {
    void (async () => {
      try {
        const identity = request.auth;
        if (identity === undefined) {
          next(httpErrors.unauthorized('Authentication required.'));
          return;
        }

        const companyPublicId = readCompanyPublicId(request.headers[COMPANY_ID_HEADER]);
        if (companyPublicId === undefined || companyPublicId.length === 0) {
          next(
            httpErrors.validation([
              {
                path: `header.${COMPANY_ID_HEADER}`,
                message: 'X-Empresa-Id header is required.',
              },
            ]),
          );
          return;
        }

        if (!UUID_V7_OR_CANONICAL.test(companyPublicId)) {
          next(
            httpErrors.validation([
              {
                path: `header.${COMPANY_ID_HEADER}`,
                message: 'X-Empresa-Id must be a UUID.',
              },
            ]),
          );
          return;
        }

        request.companyContext = await resolveCompanyContext(
          prisma,
          identity.userId,
          companyPublicId,
        );
        next();
      } catch (error) {
        next(error);
      }
    })();
  };
}

export function createRequirePermission(
  permission: CorePermissionCode,
  prisma?: PrismaClient,
): RequestHandler {
  if (!isCorePermissionCode(permission)) {
    throw new Error(`Unknown permission code: ${permission}`);
  }

  return (request, response, next) => {
    void (async () => {
      const context = request.companyContext;
      if (context === undefined) {
        next(httpErrors.forbidden('Company context is required.'));
        return;
      }

      if (!context.permissions.has(permission)) {
        request.log?.info(
          {
            event: 'authz.permission_denied',
            permission,
            companyPublicId: context.companyPublicId,
            userPublicId: request.auth?.publicId,
          },
          'Permission denied',
        );
        if (prisma !== undefined && request.auth !== undefined) {
          await recordSecurityEvent(prisma, {
            actorUserId: request.auth.userId,
            companyId: context.companyId,
            action: 'authz.permission_denied',
            resourceType: 'auth',
            after: { outcome: 'denied', reason: permission },
            requestId: getRequestId(response),
          });
        }
        next(httpErrors.forbidden('Permission denied.'));
        return;
      }

      next();
    })();
  };
}

export function createRequireTechnicalAdmin(prisma: PrismaClient): RequestHandler {
  return (request, _response, next) => {
    void (async () => {
      try {
        const identity = request.auth;
        if (identity === undefined) {
          next(httpErrors.unauthorized('Authentication required.'));
          return;
        }

        const allowed = await isTechnicalAdmin(prisma, identity.userId);
        if (!allowed) {
          request.log?.info(
            {
              event: 'authz.technical_admin_denied',
              userPublicId: identity.publicId,
            },
            'Technical admin required',
          );
          next(httpErrors.forbidden('Technical administrator privileges are required.'));
          return;
        }

        next();
      } catch (error) {
        next(error);
      }
    })();
  };
}
