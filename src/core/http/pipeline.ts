import express, { type Express } from 'express';
import type { Logger } from 'pino';
import { pinoHttp } from 'pino-http';
import type { AppConfig } from '../../config/env.js';
import { createErrorHandler, createNotFoundHandler } from '../errors/problem.js';
import { getRequestId, requestIdMiddleware } from './request-id.js';
import { createRateLimiter, createSecurityHeaders } from './security.js';

export const BODY_LIMIT = '100kb';

export interface PipelineDependencies {
  config: AppConfig;
  logger: Logger;
}

/**
 * Middleware that runs before any route: request id, access log, security
 * headers, rate limiting and body parsing. Shared by the real application
 * and by the isolated test applications so both exercise the same stack.
 */
export function applyRequestPipeline(app: Express, { config, logger }: PipelineDependencies): void {
  app.disable('x-powered-by');
  // `trust proxy` stays unset on purpose; see createRateLimiter.
  app.use(requestIdMiddleware());
  app.use(pinoHttp({ logger, genReqId: (_request, response) => getRequestId(response) }));
  app.use(createSecurityHeaders(config));
  app.use(createRateLimiter(config));
  app.use(express.json({ limit: BODY_LIMIT }));
  app.use(express.urlencoded({ extended: false, limit: BODY_LIMIT }));
}

/** Terminal middleware: RFC 9457 answers for unknown routes and for every error. */
export function applyErrorPipeline(app: Express): void {
  app.use(createNotFoundHandler());
  app.use(createErrorHandler());
}
