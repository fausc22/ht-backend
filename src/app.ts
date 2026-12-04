import express, { type Express } from 'express';
import type { Logger } from 'pino';
import type { AppConfig } from './config/env.js';
import { createHealthRouter } from './core/http/health.js';
import { applyErrorPipeline, applyRequestPipeline } from './core/http/pipeline.js';
import { API_BASE_PATH } from './core/http/routes.js';
import { createOpenApiDocument } from './core/openapi/document.js';
import { createDocsRouter } from './core/openapi/docs.js';

export interface AppDependencies {
  config: AppConfig;
  logger: Logger;
}

export function createApp({ config, logger }: AppDependencies): Express {
  const app = express();
  app.set('env', config.NODE_ENV);

  applyRequestPipeline(app, { config, logger });

  app.use(`${API_BASE_PATH}/health`, createHealthRouter());

  // Contract and explorer are development-only until an authorized access mechanism exists.
  if (config.NODE_ENV === 'development') {
    app.use(API_BASE_PATH, createDocsRouter(createOpenApiDocument()));
  }

  applyErrorPipeline(app);

  return app;
}
