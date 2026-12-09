import { Router } from 'express';
import type { PrismaClient } from '../../generated/prisma/client.js';
import { validate } from '../../core/http/validate.js';
import {
  createRequireAuth,
  requirePasswordChangeCompleted,
  setAuthCacheControl,
  type AuthService,
  type SessionCookiePolicy,
} from '../autenticacion/index.js';
import {
  createRequireEmpresaContext,
  createRequirePermission,
  createRequireTechnicalAdmin,
} from '../autorizacion/index.js';
import { createAuditoriaHandlers } from './handlers.js';
import { auditListQuerySchema } from './schemas.js';

export function createAdminAuditoriaRouter(deps: {
  prisma: PrismaClient;
  authService: AuthService;
  cookiePolicy: SessionCookiePolicy;
}): Router {
  const router = Router();
  const handlers = createAuditoriaHandlers(deps.prisma);
  const requireAuth = createRequireAuth({
    authService: deps.authService,
    cookiePolicy: deps.cookiePolicy,
  });
  const requireTech = createRequireTechnicalAdmin(deps.prisma);

  router.use(setAuthCacheControl);
  router.use(requireAuth, requirePasswordChangeCompleted, requireTech);
  router.get('/', validate({ query: auditListQuerySchema }), handlers.listGlobal);
  return router;
}

export function createCoreAuditoriaRouter(deps: {
  prisma: PrismaClient;
  authService: AuthService;
  cookiePolicy: SessionCookiePolicy;
}): Router {
  const router = Router();
  const handlers = createAuditoriaHandlers(deps.prisma);
  const requireAuth = createRequireAuth({
    authService: deps.authService,
    cookiePolicy: deps.cookiePolicy,
  });
  const requireEmpresa = createRequireEmpresaContext(deps.prisma);
  const requireConsultar = createRequirePermission('auditoria.consultar', deps.prisma);

  router.use(setAuthCacheControl);
  router.use(requireAuth, requirePasswordChangeCompleted, requireEmpresa, requireConsultar);
  router.get('/', validate({ query: auditListQuerySchema }), handlers.listCompany);
  return router;
}
