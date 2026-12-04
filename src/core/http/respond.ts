import type { Response } from 'express';

/**
 * Success envelope for JSON resources and collections: `{ data, meta? }`.
 *
 * Not used for file downloads, streams, binary responses or technical
 * endpoints with their own contract (for example `GET /api/v1/health/live`).
 *
 * BIGINT and DECIMAL values must already be strings in `data`; see
 * docs/standards.md.
 */
export interface DataEnvelope<T, M = undefined> {
  data: T;
  meta?: M;
}

function envelope<T, M>(data: T, meta: M | undefined): DataEnvelope<T, M> {
  return meta === undefined ? { data } : { data, meta };
}

/** 200 for queries and successful operations. */
export function sendOk<T, M = undefined>(response: Response, data: T, meta?: M): void {
  response.status(200).json(envelope(data, meta));
}

/** 201 for created resources. `location` is optional and must be a path. */
export function sendCreated<T>(response: Response, data: T, location?: string): void {
  if (location !== undefined) {
    response.setHeader('Location', location);
  }

  response.status(201).json(envelope(data, undefined));
}

/** 204 without a body. */
export function sendNoContent(response: Response): void {
  response.status(204).end();
}
