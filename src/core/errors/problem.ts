import type { ErrorRequestHandler, Request, RequestHandler, Response } from 'express';
import type { Logger } from 'pino';
import { z } from 'zod';
import { getRequestId } from '../http/request-id.js';
import { HttpError, PROBLEM_CODES, httpErrors } from './http-error.js';

export const PROBLEM_CONTENT_TYPE = 'application/problem+json';

const GENERIC_INTERNAL_DETAIL = 'An unexpected error occurred.';

export const fieldErrorSchema = z
  .object({
    path: z.string().meta({ example: 'query.page' }),
    message: z.string(),
  })
  .meta({ id: 'FieldError' });

/** RFC 9457 Problem Details plus the `code`, `requestId` and `errors` extensions. */
export const problemDetailsSchema = z
  .object({
    type: z.string().meta({ example: '/problems/validation_failed' }),
    title: z.string(),
    status: z.number().int(),
    detail: z.string().optional(),
    instance: z.string().optional(),
    code: z.enum(PROBLEM_CODES),
    requestId: z.string(),
    errors: z.array(fieldErrorSchema).optional(),
  })
  .meta({ id: 'ProblemDetails' });

export type ProblemDetails = z.infer<typeof problemDetailsSchema>;

function pathOnly(request: Request): string {
  return request.originalUrl.split('?')[0] ?? request.originalUrl;
}

export function buildProblem(
  error: HttpError,
  requestId: string,
  instance: string,
): ProblemDetails {
  return {
    type: `/problems/${error.code}`,
    title: error.title,
    status: error.status,
    ...(error.detail === undefined ? {} : { detail: error.detail }),
    instance,
    code: error.code,
    requestId,
    ...(error.errors === undefined ? {} : { errors: error.errors.map((item) => ({ ...item })) }),
  };
}

export function sendProblem(request: Request, response: Response, error: HttpError): void {
  const body = buildProblem(error, getRequestId(response), pathOnly(request));

  for (const [name, value] of Object.entries(error.headers ?? {})) {
    response.setHeader(name, value);
  }

  response
    .status(error.status)
    .set('Content-Type', PROBLEM_CONTENT_TYPE)
    .send(JSON.stringify(body));
}

interface ParserLikeError {
  status?: unknown;
  type?: unknown;
}

/**
 * Maps failures raised by Express and body-parser to controlled errors.
 * Returns `undefined` for anything unexpected. The original message is never
 * forwarded because parser errors can quote request content.
 */
function fromFrameworkError(error: unknown): HttpError | undefined {
  if (typeof error !== 'object' || error === null) {
    return undefined;
  }

  const { status, type } = error as ParserLikeError;

  if (type === 'entity.too.large') {
    return httpErrors.payloadTooLarge('The request body exceeds the allowed size.');
  }

  if (type === 'entity.parse.failed') {
    return httpErrors.badRequest('The request body is not valid JSON.');
  }

  if (status === 400) {
    return httpErrors.badRequest('The request could not be processed.');
  }

  return undefined;
}

export function createNotFoundHandler(): RequestHandler {
  return (request, response) => {
    sendProblem(request, response, httpErrors.notFound('The requested resource does not exist.'));
  };
}

export function createErrorHandler(): ErrorRequestHandler {
  return (error: unknown, request, response, next) => {
    if (response.headersSent) {
      next(error);
      return;
    }

    const candidate = error instanceof HttpError ? error : fromFrameworkError(error);
    // An explicit `internal_error` never forwards its detail: it is answered like any unexpected failure.
    const controlled = candidate?.code === 'internal_error' ? undefined : candidate;

    if (controlled === undefined || controlled.status >= 500) {
      const log: Logger = request.log;
      log.error({ err: error }, 'Unhandled request error');
    }

    sendProblem(
      request,
      response,
      controlled ?? new HttpError('internal_error', { detail: GENERIC_INTERNAL_DETAIL }),
    );
  };
}
