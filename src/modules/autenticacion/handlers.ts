import type { RequestHandler } from 'express';
import { getRequestId } from '../../core/http/request-id.js';
import { getValidated } from '../../core/http/validate.js';
import { sendNoContent, sendOk } from '../../core/http/respond.js';
import type { SessionCookiePolicy } from './cookies.js';
import { clearSessionCookie, readSessionCookie, setSessionCookie } from './cookies.js';
import { assertJsonContentType } from './origin.js';
import type { changePasswordBodySchema, loginBodySchema } from './schemas.js';
import type { AuthService } from './service.js';

function clientIp(request: {
  ip?: string | undefined;
  socket: { remoteAddress?: string | undefined };
}): string {
  return request.socket.remoteAddress ?? request.ip ?? 'unknown';
}

function maxAgeSeconds(expiresAt: Date, now: Date): number {
  return Math.max(0, Math.floor((expiresAt.getTime() - now.getTime()) / 1000));
}

export function createAuthHandlers(deps: {
  authService: AuthService;
  cookiePolicy: SessionCookiePolicy;
  clock: () => Date;
}) {
  const login: RequestHandler = (request, response, next) => {
    void (async () => {
      try {
        assertJsonContentType(request);
        const { body } = getValidated<{ body: typeof loginBodySchema }>(request);
        const result = await deps.authService.login({
          email: body.email,
          password: body.password,
          ip: clientIp(request),
          requestId: getRequestId(response),
        });
        setSessionCookie(
          response,
          deps.cookiePolicy,
          result.sessionToken,
          maxAgeSeconds(result.expiresAt, deps.clock()),
        );
        request.log.info(
          { event: 'auth.login.success', userPublicId: result.user.id },
          'Login succeeded',
        );
        sendOk(response, { user: result.user, csrfToken: result.csrfToken });
      } catch (error) {
        if (
          error &&
          typeof error === 'object' &&
          'code' in error &&
          (error as { code: string }).code === 'unauthorized'
        ) {
          request.log.info(
            { event: 'auth.login.rejected', reason: 'invalid_credentials' },
            'Login rejected',
          );
        } else if (
          error &&
          typeof error === 'object' &&
          'code' in error &&
          (error as { code: string }).code === 'too_many_requests'
        ) {
          request.log.warn({ event: 'auth.login.rate_limited' }, 'Login rate limited');
        } else if (
          error &&
          typeof error === 'object' &&
          'code' in error &&
          (error as { code: string }).code === 'service_unavailable'
        ) {
          request.log.error(
            { event: 'auth.login.persistence_error', err: error },
            'Login persistence error',
          );
        }
        next(error);
      }
    })();
  };

  const logout: RequestHandler = (request, response, next) => {
    void (async () => {
      try {
        const token = readSessionCookie(request, deps.cookiePolicy);
        const identity = await deps.authService.resolveIdentity(token);
        if (identity !== null) {
          const header = request.headers['x-csrf-token'];
          const presented = Array.isArray(header) ? header[0] : header;
          deps.authService.assertCsrf(identity.sessionToken, presented);
          await deps.authService.logout(
            identity.sessionId,
            getRequestId(response),
            identity.userId,
          );
          request.log.info(
            { event: 'auth.logout', userPublicId: identity.publicId, reason: 'logout' },
            'Session revoked',
          );
        }
        clearSessionCookie(response, deps.cookiePolicy);
        sendNoContent(response);
      } catch (error) {
        next(error);
      }
    })();
  };

  const logoutAll: RequestHandler = (request, response, next) => {
    void (async () => {
      try {
        const identity = request.auth;
        if (identity === undefined) {
          next(new Error('logoutAll requires authentication'));
          return;
        }
        const count = await deps.authService.logoutAll(identity.userId, getRequestId(response));
        clearSessionCookie(response, deps.cookiePolicy);
        request.log.info(
          {
            event: 'auth.logout_all',
            userPublicId: identity.publicId,
            revoked: count,
            reason: 'logout_all',
          },
          'All sessions revoked',
        );
        sendNoContent(response);
      } catch (error) {
        next(error);
      }
    })();
  };

  const me: RequestHandler = (request, response, next) => {
    try {
      const identity = request.auth;
      if (identity === undefined) {
        next(new Error('me requires authentication'));
        return;
      }
      sendOk(response, {
        id: identity.publicId,
        email: identity.email,
        firstName: identity.firstName,
        lastName: identity.lastName,
        technicalAdmin: identity.technicalAdmin,
        mustChangePassword: identity.mustChangePassword,
      });
    } catch (error) {
      next(error);
    }
  };

  const csrf: RequestHandler = (request, response, next) => {
    try {
      const identity = request.auth;
      if (identity === undefined) {
        next(new Error('csrf requires authentication'));
        return;
      }
      sendOk(response, { csrfToken: deps.authService.csrfTokenFor(identity.sessionToken) });
    } catch (error) {
      next(error);
    }
  };

  const changePassword: RequestHandler = (request, response, next) => {
    void (async () => {
      try {
        assertJsonContentType(request);
        const identity = request.auth;
        if (identity === undefined) {
          next(new Error('changePassword requires authentication'));
          return;
        }
        const { body } = getValidated<{ body: typeof changePasswordBodySchema }>(request);
        const result = await deps.authService.changePassword({
          identity,
          currentPassword: body.currentPassword,
          newPassword: body.newPassword,
          requestId: getRequestId(response),
        });
        setSessionCookie(
          response,
          deps.cookiePolicy,
          result.sessionToken,
          maxAgeSeconds(result.expiresAt, deps.clock()),
        );
        request.log.info(
          { event: 'auth.change_password', userPublicId: identity.publicId },
          'Password changed',
        );
        sendOk(response, { csrfToken: result.csrfToken });
      } catch (error) {
        next(error);
      }
    })();
  };

  return { login, logout, logoutAll, me, csrf, changePassword };
}
