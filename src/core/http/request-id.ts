import { randomUUID } from 'node:crypto';
import type { ServerResponse } from 'node:http';
import type { RequestHandler } from 'express';

export const REQUEST_ID_HEADER = 'X-Request-ID';

/**
 * Minimal context that crosses process boundaries. Future workers and jobs
 * receive it explicitly (for example as a job column) instead of through
 * ambient state.
 */
export interface RequestContext {
  requestId: string;
}

// Only canonical UUIDs (8-4-4-4-12, versions 1 to 8) are accepted from clients.
const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

/**
 * An inbound `X-Request-ID` is a correlation hint, never an identity or a
 * security token. It is reused only when it is a well-formed UUID; any other
 * value (wrong shape, too long, repeated header) is discarded and replaced.
 * It must not be used for authorization, idempotency or deduplication.
 */
export function resolveRequestId(incoming: string | string[] | undefined): string {
  if (typeof incoming === 'string' && UUID_PATTERN.test(incoming)) {
    return incoming;
  }

  return randomUUID();
}

/**
 * Single source of the request id: the response header written by
 * `requestIdMiddleware`. pino-http and the error responses both read it here.
 */
export function getRequestId(response: ServerResponse): string {
  const current = response.getHeader(REQUEST_ID_HEADER);
  if (typeof current === 'string') {
    return current;
  }

  const generated = randomUUID();
  response.setHeader(REQUEST_ID_HEADER, generated);
  return generated;
}

export function getRequestContext(response: ServerResponse): RequestContext {
  return { requestId: getRequestId(response) };
}

export function requestIdMiddleware(): RequestHandler {
  return (request, response, next) => {
    response.setHeader(REQUEST_ID_HEADER, resolveRequestId(request.headers['x-request-id']));
    next();
  };
}
