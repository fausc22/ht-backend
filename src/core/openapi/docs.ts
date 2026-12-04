import { randomBytes } from 'node:crypto';
import { Scalar } from '@scalar/express-api-reference';
import { Router, type RequestHandler } from 'express';
import helmet from 'helmet';
import { OPENAPI_JSON_PATH } from '../http/routes.js';

/** Pinned so the explorer never runs an unreviewed `latest` bundle (development only). */
const SCALAR_BUNDLE_URL = 'https://cdn.jsdelivr.net/npm/@scalar/api-reference@1.86.2';

/**
 * Serves the OpenAPI contract and the Scalar explorer. The caller mounts it
 * under `/api/v1` and only in development: there is no authorized access
 * mechanism yet, so production keeps both routes unmounted.
 *
 * Scalar's Express integration loads its bundle from jsDelivr, so the
 * relaxed Content-Security-Policy below is applied to the docs page only and
 * replaces the global policy for that single response. Every other route keeps
 * the Helmet defaults.
 */
export function createDocsRouter(document: object): Router {
  const router = Router();

  router.get('/openapi.json', (_request, response) => {
    response.json(document);
  });

  const renderDocs: RequestHandler = (request, response, next) => {
    const nonce = randomBytes(16).toString('base64');

    helmet.contentSecurityPolicy({
      useDefaults: true,
      directives: {
        'script-src': ["'self'", `'nonce-${nonce}'`],
        // Scalar renders inline style attributes, which a nonce cannot authorize.
        'style-src': ["'self'", "'unsafe-inline'"],
        'connect-src': ["'self'"],
        'font-src': ["'self'", 'data:'],
        'upgrade-insecure-requests': null,
      },
    })(request, response, (error?: unknown) => {
      if (error !== undefined) {
        next(error);
        return;
      }

      const renderScalar = Scalar({
        url: OPENAPI_JSON_PATH,
        cdn: SCALAR_BUNDLE_URL,
        nonce,
        pageTitle: 'ERP HT API',
        withDefaultFonts: false,
        telemetry: false,
      });

      // Scalar types its handler with `Request<never, ...>` but only uses the response.
      renderScalar(request as never, response, next);
    });
  };

  router.get('/docs', renderDocs);

  return router;
}
