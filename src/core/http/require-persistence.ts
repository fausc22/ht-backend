import type { NextFunction, Request, RequestHandler, Response } from 'express';
import { httpErrors } from '../errors/http-error.js';
import {
  PERSISTENCE_UNAVAILABLE_DETAIL,
  PersistenceError,
} from '../../infrastructure/database/errors.js';
import type { PersistenceProbe } from '../../infrastructure/database/client.js';

/**
 * Blocks commercial handlers when MySQL is unreachable. Health and development
 * documentation must not use this middleware.
 */
export function requirePersistence(probe?: PersistenceProbe): RequestHandler {
  return (request: Request, response: Response, next: NextFunction): void => {
    void (async () => {
      if (!probe) {
        next(httpErrors.serviceUnavailable(PERSISTENCE_UNAVAILABLE_DETAIL));
        return;
      }

      try {
        await probe();
        next();
      } catch (error) {
        next(
          httpErrors.serviceUnavailable(PERSISTENCE_UNAVAILABLE_DETAIL, {
            cause: error instanceof PersistenceError ? error : undefined,
          }),
        );
      }
    })();
  };
}
