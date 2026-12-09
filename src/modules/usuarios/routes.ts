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
import { createRequireTechnicalAdmin } from '../autorizacion/index.js';
import { createUsuariosHandlers } from './handlers.js';
import {
  createUserBodySchema,
  updateUserBodySchema,
  userListQuerySchema,
  userPublicIdParamsSchema,
} from './schemas.js';
import { UsuariosService } from './service.js';

export function createUsuariosRouter(deps: {
  prisma: PrismaClient;
  authService: AuthService;
  cookiePolicy: SessionCookiePolicy;
  allowedOrigins: readonly string[];
  hashRunner: <T>(work: () => Promise<T>) => Promise<T>;
  clock?: () => Date;
}): Router {
  const router = Router();
  const service = new UsuariosService(deps.prisma, deps.authService, deps.hashRunner, deps.clock);
  const handlers = createUsuariosHandlers(service);
  const requireAuth = createRequireAuth({
    authService: deps.authService,
    cookiePolicy: deps.cookiePolicy,
  });
  const requireOrigin = createRequireOrigin(deps.allowedOrigins);
  const requireCsrf = createRequireCsrf(deps.authService);
  const requireTech = createRequireTechnicalAdmin(deps.prisma);

  router.use(setAuthCacheControl);
  router.use(requireAuth, requirePasswordChangeCompleted, requireTech);

  router.get('/', validate({ query: userListQuerySchema }), handlers.list);
  router.get('/:id', validate({ params: userPublicIdParamsSchema }), handlers.getOne);
  router.post(
    '/',
    requireOrigin,
    requireCsrf,
    validate({ body: createUserBodySchema }),
    handlers.create,
  );
  router.patch(
    '/:id',
    requireOrigin,
    requireCsrf,
    validate({ params: userPublicIdParamsSchema, body: updateUserBodySchema }),
    handlers.update,
  );
  router.post(
    '/:id/activar',
    requireOrigin,
    requireCsrf,
    validate({ params: userPublicIdParamsSchema }),
    handlers.activate,
  );
  router.post(
    '/:id/desactivar',
    requireOrigin,
    requireCsrf,
    validate({ params: userPublicIdParamsSchema }),
    handlers.deactivate,
  );
  router.post(
    '/:id/revocar-sesiones',
    requireOrigin,
    requireCsrf,
    validate({ params: userPublicIdParamsSchema }),
    handlers.revokeSessions,
  );

  return router;
}
