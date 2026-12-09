import express, { type Express } from 'express';
import type { Logger } from 'pino';
import type { AppConfig } from './config/env.js';
import type { PrismaClient } from './generated/prisma/client.js';
import type { PersistenceProbe } from './infrastructure/database/client.js';
import { createHealthRouter } from './core/http/health.js';
import { applyErrorPipeline, applyRequestPipeline } from './core/http/pipeline.js';
import {
  ADMIN_AUDITORIA_PATH,
  ADMIN_EMPRESAS_PATH,
  ADMIN_USUARIOS_PATH,
  API_BASE_PATH,
  AUTH_BASE_PATH,
  CORE_AUDITORIA_PATH,
  CORE_MEMBRESIAS_PATH,
  CORE_PERMISOS_PATH,
  CORE_ROLES_PATH,
} from './core/http/routes.js';
import { createDocsRouter } from './core/openapi/docs.js';
import {
  AuthRateLimiter,
  createAuthRouter,
  createAuthService,
  HashQueue,
  sessionCookiePolicy,
  systemClock,
} from './modules/autenticacion/index.js';
import { createAuthorizationRouter } from './modules/autorizacion/index.js';
import {
  createAdminAuditoriaRouter,
  createCoreAuditoriaRouter,
} from './modules/auditoria/routes.js';
import { createEmpresasRouter } from './modules/empresas/index.js';
import { createMembresiasRouter } from './modules/membresias/index.js';
import { createPermisosRouter, createRolesRouter } from './modules/roles/index.js';
import { createUsuariosRouter } from './modules/usuarios/index.js';
import { createApplicationOpenApiDocument } from './openapi/application-document.js';

export interface AppDependencies {
  config: AppConfig;
  logger: Logger;
  /** Connectivity check for readiness. Omit in unit tests that do not need MySQL. */
  probe?: PersistenceProbe;
  /** Prisma client for auth routes. Omit in unit tests that do not mount auth. */
  prisma?: PrismaClient;
  /** Optional injectable clock for auth session tests. */
  clock?: () => Date;
}

export async function createApp({
  config,
  logger,
  probe,
  prisma,
  clock = systemClock,
}: AppDependencies): Promise<Express> {
  const app = express();
  app.set('env', config.NODE_ENV);

  applyRequestPipeline(app, { config, logger });

  app.use(`${API_BASE_PATH}/health`, createHealthRouter(probe === undefined ? {} : { probe }));

  if (prisma !== undefined) {
    const hashQueue = new HashQueue(
      config.AUTH_HASH_CONCURRENCY,
      config.AUTH_HASH_QUEUE_MAX,
      config.AUTH_HASH_QUEUE_TIMEOUT_MS,
      clock,
    );
    const rateLimiter = new AuthRateLimiter(
      {
        windowMs: config.AUTH_LOGIN_WINDOW_MS,
        maxKeys: config.AUTH_RATE_LIMIT_MAX_KEYS,
        ipMax: config.AUTH_LOGIN_IP_MAX,
        emailFailureMax: config.AUTH_LOGIN_EMAIL_FAILURE_MAX,
      },
      clock,
    );
    const authService = await createAuthService({
      prisma,
      clock,
      sessionPolicy: {
        idleMs: config.AUTH_SESSION_IDLE_MS,
        absoluteMs: config.AUTH_SESSION_ABSOLUTE_MS,
        activityWriteIntervalMs: config.AUTH_ACTIVITY_WRITE_INTERVAL_MS,
      },
      csrfSecrets: {
        current: config.AUTH_CSRF_SECRET,
        previous: config.AUTH_CSRF_SECRET_PREVIOUS,
      },
      hashRunner: hashQueue.run,
      rateLimiter,
    });

    const cookiePolicy = sessionCookiePolicy(config.AUTH_COOKIE_SECURE);
    const allowedOrigins = config.AUTH_ALLOWED_ORIGINS_LIST;
    const shared = { prisma, authService, cookiePolicy, allowedOrigins, clock };

    app.use(
      AUTH_BASE_PATH,
      createAuthRouter({
        authService,
        cookiePolicy,
        allowedOrigins,
        clock,
      }),
    );
    app.use(
      AUTH_BASE_PATH,
      createAuthorizationRouter({
        prisma,
        authService,
        cookiePolicy,
      }),
    );

    app.use(ADMIN_EMPRESAS_PATH, createEmpresasRouter(shared));
    app.use(ADMIN_USUARIOS_PATH, createUsuariosRouter({ ...shared, hashRunner: hashQueue.run }));
    app.use(ADMIN_AUDITORIA_PATH, createAdminAuditoriaRouter(shared));
    app.use(CORE_MEMBRESIAS_PATH, createMembresiasRouter(shared));
    app.use(CORE_ROLES_PATH, createRolesRouter(shared));
    app.use(CORE_PERMISOS_PATH, createPermisosRouter(shared));
    app.use(CORE_AUDITORIA_PATH, createCoreAuditoriaRouter(shared));
  }

  // Contract and explorer are development-only until an authorized access mechanism exists.
  if (config.NODE_ENV === 'development') {
    app.use(API_BASE_PATH, createDocsRouter(createApplicationOpenApiDocument()));
  }

  applyErrorPipeline(app);

  return app;
}
