import { Router } from 'express';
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
import { createRequireTechnicalAdmin } from '../autorizacion/index.js';
import type { PrismaClient } from '../../generated/prisma/client.js';
import { createEmpresasHandlers } from './handlers.js';
import {
  bootstrapCompanyAdminBodySchema,
  companyListQuerySchema,
  createCompanyBodySchema,
  publicIdParamsSchema,
  updateCompanyBodySchema,
} from './schemas.js';
import { EmpresasService } from './service.js';

export function createEmpresasRouter(deps: {
  prisma: PrismaClient;
  authService: AuthService;
  cookiePolicy: SessionCookiePolicy;
  allowedOrigins: readonly string[];
  clock?: () => Date;
}): Router {
  const router = Router();
  const service = new EmpresasService(deps.prisma, deps.clock);
  const handlers = createEmpresasHandlers(service);
  const requireAuth = createRequireAuth({
    authService: deps.authService,
    cookiePolicy: deps.cookiePolicy,
  });
  const requireOrigin = createRequireOrigin(deps.allowedOrigins);
  const requireCsrf = createRequireCsrf(deps.authService);
  const requireTech = createRequireTechnicalAdmin(deps.prisma);

  router.use(setAuthCacheControl);
  router.use(requireAuth, requirePasswordChangeCompleted, requireTech);

  router.get('/', validate({ query: companyListQuerySchema }), handlers.list);
  router.get('/:id', validate({ params: publicIdParamsSchema }), handlers.getOne);
  router.post(
    '/',
    requireOrigin,
    requireCsrf,
    validate({ body: createCompanyBodySchema }),
    handlers.create,
  );
  router.patch(
    '/:id',
    requireOrigin,
    requireCsrf,
    validate({ params: publicIdParamsSchema, body: updateCompanyBodySchema }),
    handlers.update,
  );
  router.post(
    '/:id/activar',
    requireOrigin,
    requireCsrf,
    validate({ params: publicIdParamsSchema }),
    handlers.activate,
  );
  router.post(
    '/:id/desactivar',
    requireOrigin,
    requireCsrf,
    validate({ params: publicIdParamsSchema }),
    handlers.deactivate,
  );
  router.post(
    '/:id/administrador-inicial',
    requireOrigin,
    requireCsrf,
    validate({ params: publicIdParamsSchema, body: bootstrapCompanyAdminBodySchema }),
    handlers.bootstrapAdmin,
  );

  return router;
}
