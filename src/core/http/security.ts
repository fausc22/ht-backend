import type { RequestHandler } from 'express';
import { rateLimit } from 'express-rate-limit';
import helmet from 'helmet';
import type { AppConfig } from '../../config/env.js';
import { httpErrors } from '../errors/http-error.js';
import { HEALTH_LIVE_PATH } from './routes.js';

/**
 * Helmet with its default CSP. HSTS and `upgrade-insecure-requests` only make
 * sense behind TLS, so they are enabled in production alone: the local server
 * speaks plain HTTP and those headers would break it for browsers.
 */
export function createSecurityHeaders(config: AppConfig): RequestHandler {
  const isProduction = config.NODE_ENV === 'production';

  return helmet({
    strictTransportSecurity: isProduction,
    contentSecurityPolicy: {
      useDefaults: true,
      directives: {
        'upgrade-insecure-requests': isProduction ? [] : null,
      },
    },
  });
}

/**
 * In-memory rate limiting for a single process. The counters reset when the
 * process restarts and are not shared between processes, so it is not a
 * distributed control. The key is the socket address: `X-Forwarded-For` is
 * ignored because `trust proxy` is intentionally left unset until the
 * reverse proxy (Caddy) is configured.
 */
export function createRateLimiter(config: AppConfig): RequestHandler {
  return rateLimit({
    windowMs: config.RATE_LIMIT_WINDOW_MS,
    limit: config.RATE_LIMIT_MAX,
    standardHeaders: 'draft-7',
    legacyHeaders: false,
    // Liveness probes must keep answering when normal traffic is throttled.
    skip: (request) => request.path === HEALTH_LIVE_PATH,
    handler: (_request, _response, next) => {
      next(httpErrors.tooManyRequests('Too many requests. Try again later.'));
    },
  });
}
