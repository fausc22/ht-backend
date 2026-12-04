export const PROBLEM_CODES = [
  'bad_request',
  'unauthorized',
  'forbidden',
  'not_found',
  'conflict',
  'payload_too_large',
  'validation_failed',
  'too_many_requests',
  'internal_error',
  'service_unavailable',
] as const;

export type ProblemCode = (typeof PROBLEM_CODES)[number];

interface ProblemDefinition {
  readonly status: number;
  readonly title: string;
}

export const PROBLEM_DEFINITIONS: Readonly<Record<ProblemCode, ProblemDefinition>> = {
  bad_request: { status: 400, title: 'Bad Request' },
  unauthorized: { status: 401, title: 'Unauthorized' },
  forbidden: { status: 403, title: 'Forbidden' },
  not_found: { status: 404, title: 'Not Found' },
  conflict: { status: 409, title: 'Conflict' },
  payload_too_large: { status: 413, title: 'Content Too Large' },
  validation_failed: { status: 422, title: 'Unprocessable Content' },
  too_many_requests: { status: 429, title: 'Too Many Requests' },
  internal_error: { status: 500, title: 'Internal Server Error' },
  service_unavailable: { status: 503, title: 'Service Unavailable' },
};

export interface FieldError {
  /** Location and path of the offending value, for example `query.page` or `body.items.0.name`. */
  path: string;
  message: string;
}

export interface HttpErrorOptions {
  /** Human-readable explanation shown to the client. Never put internal details here. */
  detail?: string;
  errors?: readonly FieldError[];
  /** Extra response headers, for example `Retry-After`. */
  headers?: Readonly<Record<string, string>>;
  /** Original error kept for logs only. It is never serialized into the response. */
  cause?: unknown;
}

/**
 * Expected, controlled application error. Anything that is not an `HttpError`
 * (or a known body-parser failure) is treated as unexpected and answered with
 * a generic 500.
 */
export class HttpError extends Error {
  readonly code: ProblemCode;
  readonly status: number;
  readonly title: string;
  readonly detail: string | undefined;
  readonly errors: readonly FieldError[] | undefined;
  readonly headers: Readonly<Record<string, string>> | undefined;

  constructor(code: ProblemCode, options: HttpErrorOptions = {}) {
    const definition = PROBLEM_DEFINITIONS[code];
    super(
      options.detail ?? definition.title,
      options.cause === undefined ? {} : { cause: options.cause },
    );
    this.name = 'HttpError';
    this.code = code;
    this.status = definition.status;
    this.title = definition.title;
    this.detail = options.detail;
    this.errors = options.errors;
    this.headers = options.headers;
  }
}

type DetailOptions = Omit<HttpErrorOptions, 'detail'>;

function factory(code: ProblemCode) {
  return (detail?: string, options: DetailOptions = {}): HttpError =>
    new HttpError(code, detail === undefined ? options : { ...options, detail });
}

export const httpErrors = {
  badRequest: factory('bad_request'),
  unauthorized: factory('unauthorized'),
  forbidden: factory('forbidden'),
  notFound: factory('not_found'),
  conflict: factory('conflict'),
  payloadTooLarge: factory('payload_too_large'),
  tooManyRequests: factory('too_many_requests'),
  serviceUnavailable: factory('service_unavailable'),
  validation: (
    errors: readonly FieldError[],
    detail = 'The request failed validation.',
  ): HttpError => new HttpError('validation_failed', { detail, errors }),
};
