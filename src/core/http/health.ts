import type { NextFunction, Request, Response, Router } from 'express';
import { Router as createRouter } from 'express';
import { z } from 'zod';
import {
  PERSISTENCE_UNAVAILABLE_DETAIL,
  PersistenceError,
} from '../../infrastructure/database/errors.js';
import type { PersistenceProbe } from '../../infrastructure/database/client.js';
import { httpErrors } from '../errors/http-error.js';

/** Technical endpoint with its own contract: it is not wrapped in `data`. */
export const healthLiveResponseSchema = z.object({ status: z.literal('ok') }).meta({
  id: 'HealthLive',
});

export const healthReadyResponseSchema = z.object({ status: z.literal('ok') }).meta({
  id: 'HealthReady',
});

export type HealthLiveResponse = z.infer<typeof healthLiveResponseSchema>;
export type HealthReadyResponse = z.infer<typeof healthReadyResponseSchema>;

export interface HealthRouterDependencies {
  /** Optional so unit tests can exercise HTTP without a real MySQL. */
  probe?: PersistenceProbe;
}

/** Liveness only reports that the process answers. It never touches MySQL. */
export function createHealthRouter(dependencies: HealthRouterDependencies = {}): Router {
  const router = createRouter();
  const { probe } = dependencies;

  router.get('/live', (_request, response) => {
    const body: HealthLiveResponse = { status: 'ok' };
    response.status(200).json(body);
  });

  router.get('/ready', (_request: Request, response: Response, next: NextFunction) => {
    void (async () => {
      if (!probe) {
        next(httpErrors.serviceUnavailable(PERSISTENCE_UNAVAILABLE_DETAIL));
        return;
      }

      try {
        await probe();
        const body: HealthReadyResponse = { status: 'ok' };
        response.status(200).json(body);
      } catch (error) {
        next(
          httpErrors.serviceUnavailable(PERSISTENCE_UNAVAILABLE_DETAIL, {
            cause: error instanceof PersistenceError ? error : undefined,
          }),
        );
      }
    })();
  });

  return router;
}
