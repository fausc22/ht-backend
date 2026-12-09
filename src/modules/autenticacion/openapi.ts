import type { OpenAPIRegistry } from '@asteasolutions/zod-to-openapi';
import { z } from 'zod';
import {
  AUTH_CHANGE_PASSWORD_PATH,
  AUTH_CSRF_PATH,
  AUTH_LOGIN_PATH,
  AUTH_LOGOUT_ALL_PATH,
  AUTH_LOGOUT_PATH,
  AUTH_ME_PATH,
} from '../../core/http/routes.js';
import {
  changePasswordBodySchema,
  changePasswordResponseSchema,
  csrfResponseSchema,
  loginBodySchema,
  loginResponseSchema,
  publicUserSchema,
} from './schemas.js';

const dataEnvelope = (schema: z.ZodType, id: string) => z.object({ data: schema }).meta({ id });

export const loginDataSchema = dataEnvelope(loginResponseSchema, 'AuthLoginData');
export const meDataSchema = dataEnvelope(publicUserSchema, 'AuthMeData');
export const csrfDataSchema = dataEnvelope(csrfResponseSchema, 'AuthCsrfData');
export const changePasswordDataSchema = dataEnvelope(
  changePasswordResponseSchema,
  'AuthChangePasswordData',
);

export const authOpenApiSchemas = [
  loginBodySchema,
  changePasswordBodySchema,
  publicUserSchema,
  loginResponseSchema,
  csrfResponseSchema,
  changePasswordResponseSchema,
  loginDataSchema,
  meDataSchema,
  csrfDataSchema,
  changePasswordDataSchema,
] as const;

function problemRef(name: string) {
  return { $ref: `#/components/responses/${name}` };
}

export function registerAuthOpenApi(registry: OpenAPIRegistry): void {
  registry.registerComponent('headers', 'CacheControlNoStore', {
    description: 'Auth responses must not be stored by shared caches.',
    schema: { type: 'string', enum: ['no-store'] },
  });

  registry.registerComponent('securitySchemes', 'SessionCookie', {
    type: 'apiKey',
    in: 'cookie',
    name: 'erp_session',
    description:
      'Opaque session cookie. In production the name is `__Host-erp_session` with the Secure attribute. The token is never returned in JSON.',
  });

  const requestId = { $ref: '#/components/headers/XRequestId' };
  const authHeaders = {
    'X-Request-ID': requestId,
    'Cache-Control': { $ref: '#/components/headers/CacheControlNoStore' },
  };

  registry.registerPath({
    method: 'post',
    path: AUTH_LOGIN_PATH,
    operationId: 'authLogin',
    tags: ['Authentication'],
    summary: 'Authenticate with email and password',
    description:
      'Creates an opaque server-side session and sets an HttpOnly cookie. Requires an allowed `Origin` and `Content-Type: application/json`. The session token is never returned in JSON. Login attempts are rate limited by IP and failed email.',
    requestBody: {
      required: true,
      content: {
        'application/json': { schema: { $ref: '#/components/schemas/AuthLoginRequest' } },
      },
    },
    responses: {
      200: {
        description: 'Authenticated. Cookie set; CSRF token returned for subsequent mutations.',
        headers: authHeaders,
        content: { 'application/json': { schema: loginDataSchema } },
      },
      400: problemRef('BadRequest'),
      401: problemRef('Unauthorized'),
      403: problemRef('Forbidden'),
      422: problemRef('ValidationFailed'),
      429: problemRef('TooManyRequests'),
      503: problemRef('ServiceUnavailable'),
      500: problemRef('InternalError'),
    },
  });

  registry.registerPath({
    method: 'post',
    path: AUTH_LOGOUT_PATH,
    operationId: 'authLogout',
    tags: ['Authentication'],
    summary: 'Revoke the current session',
    description:
      'When a valid session cookie is present, requires `Origin` and `X-CSRF-Token`. Missing or already-revoked sessions still clear the cookie with 204.',
    security: [{ SessionCookie: [] }],
    responses: {
      204: {
        description: 'Cookie cleared. Session revoked when it was valid and CSRF passed.',
        headers: authHeaders,
      },
      403: problemRef('Forbidden'),
      503: problemRef('ServiceUnavailable'),
      500: problemRef('InternalError'),
    },
  });

  registry.registerPath({
    method: 'post',
    path: AUTH_LOGOUT_ALL_PATH,
    operationId: 'authLogoutAll',
    tags: ['Authentication'],
    summary: 'Revoke every session for the authenticated user',
    description: 'Requires session cookie, allowed `Origin` and `X-CSRF-Token`.',
    security: [{ SessionCookie: [] }],
    responses: {
      204: { description: 'All sessions revoked and cookie cleared.', headers: authHeaders },
      401: problemRef('Unauthorized'),
      403: problemRef('Forbidden'),
      503: problemRef('ServiceUnavailable'),
      500: problemRef('InternalError'),
    },
  });

  registry.registerPath({
    method: 'get',
    path: AUTH_ME_PATH,
    operationId: 'authMe',
    tags: ['Authentication'],
    summary: 'Current authenticated identity',
    description:
      'Returns public identity fields only. Memberships and company permissions are not resolved in this phase.',
    security: [{ SessionCookie: [] }],
    responses: {
      200: {
        description: 'Authenticated identity.',
        headers: authHeaders,
        content: { 'application/json': { schema: meDataSchema } },
      },
      401: problemRef('Unauthorized'),
      503: problemRef('ServiceUnavailable'),
      500: problemRef('InternalError'),
    },
  });

  registry.registerPath({
    method: 'get',
    path: AUTH_CSRF_PATH,
    operationId: 'authCsrf',
    tags: ['Authentication'],
    summary: 'Derive the stable CSRF token for the current session',
    description:
      'Does not rotate or mutate the session. Multiple tabs can call this endpoint and receive the same token.',
    security: [{ SessionCookie: [] }],
    responses: {
      200: {
        description: 'CSRF token derived from the session.',
        headers: authHeaders,
        content: { 'application/json': { schema: csrfDataSchema } },
      },
      401: problemRef('Unauthorized'),
      503: problemRef('ServiceUnavailable'),
      500: problemRef('InternalError'),
    },
  });

  registry.registerPath({
    method: 'post',
    path: AUTH_CHANGE_PASSWORD_PATH,
    operationId: 'authChangePassword',
    tags: ['Authentication'],
    summary: 'Change password for the authenticated user',
    description:
      'Requires current password, allowed `Origin` and `X-CSRF-Token`. Revokes previous sessions and issues a new session cookie.',
    security: [{ SessionCookie: [] }],
    requestBody: {
      required: true,
      content: {
        'application/json': {
          schema: { $ref: '#/components/schemas/AuthChangePasswordRequest' },
        },
      },
    },
    responses: {
      200: {
        description: 'Password updated; new session cookie and CSRF token issued.',
        headers: authHeaders,
        content: { 'application/json': { schema: changePasswordDataSchema } },
      },
      401: problemRef('Unauthorized'),
      403: problemRef('Forbidden'),
      409: problemRef('Conflict'),
      422: problemRef('ValidationFailed'),
      429: problemRef('TooManyRequests'),
      503: problemRef('ServiceUnavailable'),
      500: problemRef('InternalError'),
    },
  });
}
