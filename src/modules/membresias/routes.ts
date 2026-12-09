import { Router } from 'express';
import type { PrismaClient } from '../../generated/prisma/client.js';
import { validate } from '../../core/http/validate.js';
import {
  createRequireAuth,
  createRequireCsrf,
  createRequireOrigin,
  requirePasswordChangeCompleted,
  setAuthCacheControl,
  type AuthService,
  type SessionCookiePolicy,
} from '../autenticacion/index.js';
import { createRequireEmpresaContext, createRequirePermission } from '../autorizacion/index.js';
import { createMembresiasHandlers } from './handlers.js';
import {
  createMembershipBodySchema,
  membershipIdParamsSchema,
  membershipListQuerySchema,
  replaceMembershipRolesBodySchema,
} from './schemas.js';
import { MembresiasService } from './service.js';

export function createMembresiasRouter(deps: {
  prisma: PrismaClient;
  authService: AuthService;
  cookiePolicy: SessionCookiePolicy;
  allowedOrigins: readonly string[];
  clock?: () => Date;
}): Router {
  const router = Router();
  const service = new MembresiasService(deps.prisma, deps.clock);
  const handlers = createMembresiasHandlers(service);
  const requireAuth = createRequireAuth({
    authService: deps.authService,
    cookiePolicy: deps.cookiePolicy,
  });
  const requireOrigin = createRequireOrigin(deps.allowedOrigins);
  const requireCsrf = createRequireCsrf(deps.authService);
  const requireEmpresa = createRequireEmpresaContext(deps.prisma);
  const requireConsultar = createRequirePermission('membresias.consultar', deps.prisma);
  const requireAdministrar = createRequirePermission('membresias.administrar', deps.prisma);

  router.use(setAuthCacheControl);
  router.use(requireAuth, requirePasswordChangeCompleted, requireEmpresa);

  router.get('/', requireConsultar, validate({ query: membershipListQuerySchema }), handlers.list);
  router.get(
    '/:id',
    requireConsultar,
    validate({ params: membershipIdParamsSchema }),
    handlers.getOne,
  );
  router.post(
    '/',
    requireAdministrar,
    requireOrigin,
    requireCsrf,
    validate({ body: createMembershipBodySchema }),
    handlers.create,
  );
  router.post(
    '/:id/activar',
    requireAdministrar,
    requireOrigin,
    requireCsrf,
    validate({ params: membershipIdParamsSchema }),
    handlers.activate,
  );
  router.post(
    '/:id/desactivar',
    requireAdministrar,
    requireOrigin,
    requireCsrf,
    validate({ params: membershipIdParamsSchema }),
    handlers.deactivate,
  );
  router.put(
    '/:id/roles',
    requireAdministrar,
    requireOrigin,
    requireCsrf,
    validate({
      params: membershipIdParamsSchema,
      body: replaceMembershipRolesBodySchema,
    }),
    handlers.replaceRoles,
  );

  return router;
}
