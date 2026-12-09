import { Router } from 'express';
import { validate } from '../../core/http/validate.js';
import type { SessionCookiePolicy } from './cookies.js';
import { createAuthHandlers } from './handlers.js';
import {
  createRequireAuth,
  createRequireCsrf,
  createRequireOrigin,
  setAuthCacheControl,
} from './middleware.js';
import { changePasswordBodySchema, loginBodySchema } from './schemas.js';
import type { AuthService } from './service.js';

export function createAuthRouter(deps: {
  authService: AuthService;
  cookiePolicy: SessionCookiePolicy;
  allowedOrigins: readonly string[];
  clock: () => Date;
}): Router {
  const router = Router();
  const handlers = createAuthHandlers({
    authService: deps.authService,
    cookiePolicy: deps.cookiePolicy,
    clock: deps.clock,
  });
  const requireAuth = createRequireAuth({
    authService: deps.authService,
    cookiePolicy: deps.cookiePolicy,
  });
  const requireOrigin = createRequireOrigin(deps.allowedOrigins);
  const requireCsrf = createRequireCsrf(deps.authService);

  router.use(setAuthCacheControl);

  router.post('/login', requireOrigin, validate({ body: loginBodySchema }), handlers.login);
  router.post('/logout', requireOrigin, handlers.logout);
  router.post('/logout-all', requireOrigin, requireAuth, requireCsrf, handlers.logoutAll);
  router.get('/me', requireAuth, handlers.me);
  router.get('/csrf', requireAuth, handlers.csrf);
  router.post(
    '/change-password',
    requireOrigin,
    requireAuth,
    requireCsrf,
    validate({ body: changePasswordBodySchema }),
    handlers.changePassword,
  );

  return router;
}
