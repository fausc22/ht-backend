import { Router } from 'express';
import type { PrismaClient } from '../../generated/prisma/client.js';
import {
  createRequireAuth,
  requirePasswordChangeCompleted,
  setAuthCacheControl,
  type AuthService,
  type SessionCookiePolicy,
} from '../autenticacion/index.js';
import { createAuthorizationHandlers } from './handlers.js';
import { createRequireEmpresaContext } from './middleware.js';

export function createAuthorizationRouter(deps: {
  prisma: PrismaClient;
  authService: AuthService;
  cookiePolicy: SessionCookiePolicy;
}): Router {
  const router = Router();
  const handlers = createAuthorizationHandlers(deps.prisma);
  const requireAuth = createRequireAuth({
    authService: deps.authService,
    cookiePolicy: deps.cookiePolicy,
  });
  const requireEmpresaContext = createRequireEmpresaContext(deps.prisma);

  router.use(setAuthCacheControl);

  router.get('/empresas', requireAuth, requirePasswordChangeCompleted, handlers.listCompanies);
  router.get(
    '/contexto',
    requireAuth,
    requirePasswordChangeCompleted,
    requireEmpresaContext,
    handlers.getContext,
  );

  return router;
}
