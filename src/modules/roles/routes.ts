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
import { createRolesHandlers } from './handlers.js';
import {
  createRoleBodySchema,
  replaceRolePermissionsBodySchema,
  roleIdParamsSchema,
  roleListQuerySchema,
  updateRoleBodySchema,
} from './schemas.js';
import { RolesService } from './service.js';

export function createRolesRouter(deps: {
  prisma: PrismaClient;
  authService: AuthService;
  cookiePolicy: SessionCookiePolicy;
  allowedOrigins: readonly string[];
  clock?: () => Date;
}): Router {
  const router = Router();
  const service = new RolesService(deps.prisma, deps.clock);
  const handlers = createRolesHandlers(service);
  const requireAuth = createRequireAuth({
    authService: deps.authService,
    cookiePolicy: deps.cookiePolicy,
  });
  const requireOrigin = createRequireOrigin(deps.allowedOrigins);
  const requireCsrf = createRequireCsrf(deps.authService);
  const requireEmpresa = createRequireEmpresaContext(deps.prisma);
  const requireConsultar = createRequirePermission('roles.consultar', deps.prisma);
  const requireAdministrar = createRequirePermission('roles.administrar', deps.prisma);

  router.use(setAuthCacheControl);
  router.use(requireAuth, requirePasswordChangeCompleted, requireEmpresa);

  router.get('/', requireConsultar, validate({ query: roleListQuerySchema }), handlers.list);
  router.get('/:id', requireConsultar, validate({ params: roleIdParamsSchema }), handlers.getOne);
  router.post(
    '/',
    requireAdministrar,
    requireOrigin,
    requireCsrf,
    validate({ body: createRoleBodySchema }),
    handlers.create,
  );
  router.patch(
    '/:id',
    requireAdministrar,
    requireOrigin,
    requireCsrf,
    validate({ params: roleIdParamsSchema, body: updateRoleBodySchema }),
    handlers.update,
  );
  router.post(
    '/:id/activar',
    requireAdministrar,
    requireOrigin,
    requireCsrf,
    validate({ params: roleIdParamsSchema }),
    handlers.activate,
  );
  router.post(
    '/:id/desactivar',
    requireAdministrar,
    requireOrigin,
    requireCsrf,
    validate({ params: roleIdParamsSchema }),
    handlers.deactivate,
  );
  router.put(
    '/:id/permisos',
    requireAdministrar,
    requireOrigin,
    requireCsrf,
    validate({ params: roleIdParamsSchema, body: replaceRolePermissionsBodySchema }),
    handlers.replacePermissions,
  );

  return router;
}

export function createPermisosRouter(deps: {
  prisma: PrismaClient;
  authService: AuthService;
  cookiePolicy: SessionCookiePolicy;
}): Router {
  const router = Router();
  const service = new RolesService(deps.prisma);
  const handlers = createRolesHandlers(service);
  const requireAuth = createRequireAuth({
    authService: deps.authService,
    cookiePolicy: deps.cookiePolicy,
  });
  const requireEmpresa = createRequireEmpresaContext(deps.prisma);
  const requirePermisosConsultar = createRequirePermission('permisos.consultar', deps.prisma);

  router.use(setAuthCacheControl);
  router.use(requireAuth, requirePasswordChangeCompleted, requireEmpresa);
  router.get('/', requirePermisosConsultar, handlers.listPermissions);
  return router;
}
