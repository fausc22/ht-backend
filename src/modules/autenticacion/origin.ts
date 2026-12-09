import type { Request } from 'express';
import { httpErrors } from '../../core/errors/http-error.js';

/** Strict Origin allowlist. Missing Origin is rejected for state-changing auth routes. */
export function assertAllowedOrigin(request: Request, allowedOrigins: readonly string[]): void {
  const originHeader = request.headers.origin;
  if (typeof originHeader !== 'string' || originHeader.length === 0) {
    throw httpErrors.forbidden('Origin header is required.');
  }

  if (!allowedOrigins.includes(originHeader)) {
    throw httpErrors.forbidden('Origin is not allowed.');
  }
}

export function assertJsonContentType(request: Request): void {
  const contentType = request.headers['content-type'];
  if (typeof contentType !== 'string' || !contentType.toLowerCase().includes('application/json')) {
    throw httpErrors.badRequest('Content-Type must be application/json.');
  }
}
