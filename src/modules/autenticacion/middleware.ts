import type { NextFunction, Request, RequestHandler, Response } from 'express';
import { httpErrors } from '../../core/errors/http-error.js';
import { getRequestId } from '../../core/http/request-id.js';
import type { SessionCookiePolicy } from './cookies.js';
import { readSessionCookie } from './cookies.js';
import { assertAllowedOrigin } from './origin.js';
import type { AuthService } from './service.js';
import { AUTH_CACHE_CONTROL, CSRF_HEADER } from './types.js';

export function setAuthCacheControl(
  _request: Request,
  response: Response,
  next: NextFunction,
): void {
  response.setHeader('Cache-Control', AUTH_CACHE_CONTROL);
  next();
}

export function createRequireAuth(deps: {
  authService: AuthService;
  cookiePolicy: SessionCookiePolicy;
}): RequestHandler {
  return (request, _response, next) => {
    void (async () => {
      try {
        const token = readSessionCookie(request, deps.cookiePolicy);
        const identity = await deps.authService.resolveIdentity(token);
        if (identity === null) {
          next(httpErrors.unauthorized('Authentication required.'));
          return;
        }
        request.auth = identity;
        next();
      } catch (error) {
        next(error);
      }
    })();
  };
}

export function createRequireOrigin(allowedOrigins: readonly string[]): RequestHandler {
  return (request, _response, next) => {
    try {
      assertAllowedOrigin(request, allowedOrigins);
      next();
    } catch (error) {
      next(error);
    }
  };
}

export function createRequireCsrf(authService: AuthService): RequestHandler {
  return (request, response, next) => {
    void (async () => {
      try {
        const identity = request.auth;
        if (identity === undefined) {
          next(httpErrors.unauthorized('Authentication required.'));
          return;
        }
        const header = request.headers[CSRF_HEADER];
        const presented = Array.isArray(header) ? header[0] : header;
        authService.assertCsrf(identity.sessionToken, presented);
        next();
      } catch (error) {
        const identity = request.auth;
        if (identity !== undefined) {
          await authService.noteSecurityDenial({
            actorUserId: identity.userId,
            requestId: getRequestId(response),
            reason: 'csrf',
          });
        }
        next(error);
      }
    })();
  };
}

/**
 * Blocks every authenticated route except the password-change escape hatch
 * while `mustChangePassword` is true.
 */
export const requirePasswordChangeCompleted: RequestHandler = (request, _response, next) => {
  const identity = request.auth;
  if (identity === undefined) {
    next();
    return;
  }
  if (!identity.mustChangePassword) {
    next();
    return;
  }
  next(httpErrors.forbidden('Password change is required before continuing.'));
};
