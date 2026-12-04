import type { Request, RequestHandler } from 'express';
import type { z } from 'zod';
import { httpErrors, type FieldError } from '../errors/http-error.js';

/**
 * Schemas for the three request inputs. Each one must be a Zod object.
 *
 * Policy applied by `validate`:
 * - Unknown keys are rejected (the schema is made strict), so a typo never
 *   passes silently. The failure is a 422 with the offending key listed.
 * - Query and route parameters arrive as strings. They are converted only
 *   where the schema says so (for example `z.coerce.number()`).
 */
export interface RequestSchemas {
  body?: z.ZodObject;
  query?: z.ZodObject;
  params?: z.ZodObject;
}

/** Parsed values by location, typed from the schemas passed to `validate`. */
export type Validated<S extends RequestSchemas> = {
  [K in keyof S]: S[K] extends z.ZodType ? z.output<S[K]> : never;
};

const LOCATIONS = ['body', 'query', 'params'] as const;

// Express 5 exposes `req.query` as a read-only getter, so validated values are
// stored beside the request instead of being assigned back to it.
const validatedByRequest = new WeakMap<Request, Record<string, unknown>>();

function readLocation(request: Request, location: (typeof LOCATIONS)[number]): unknown {
  switch (location) {
    case 'body':
      return request.body ?? {};
    case 'query':
      return request.query;
    case 'params':
      return request.params;
  }
}

export function validate<const S extends RequestSchemas>(schemas: S): RequestHandler {
  const strictSchemas = LOCATIONS.map(
    (location) => [location, schemas[location]?.strict()] as const,
  );

  return (request, _response, next) => {
    const errors: FieldError[] = [];
    const values: Record<string, unknown> = {};

    for (const [location, schema] of strictSchemas) {
      if (schema === undefined) {
        continue;
      }

      const result = schema.safeParse(readLocation(request, location));
      if (result.success) {
        values[location] = result.data;
        continue;
      }

      for (const issue of result.error.issues) {
        errors.push({
          path: [location, ...issue.path.map(String)].join('.'),
          message: issue.message,
        });
      }
    }

    if (errors.length > 0) {
      next(httpErrors.validation(errors));
      return;
    }

    validatedByRequest.set(request, values);
    next();
  };
}

/**
 * Returns the values parsed by the `validate` middleware of the same route.
 * Handlers must read them from here and must not parse the request again.
 */
export function getValidated<S extends RequestSchemas>(request: Request): Validated<S> {
  const values = validatedByRequest.get(request);
  if (values === undefined) {
    throw new Error('getValidated was called on a route without the validate middleware.');
  }

  return values as Validated<S>;
}
