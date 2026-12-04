import { Router } from 'express';
import { z } from 'zod';

/** Technical endpoint with its own contract: it is not wrapped in `data`. */
export const healthLiveResponseSchema = z.object({ status: z.literal('ok') }).meta({
  id: 'HealthLive',
});

export type HealthLiveResponse = z.infer<typeof healthLiveResponseSchema>;

/** Liveness only reports that the process answers. It never touches MySQL. */
export function createHealthRouter(): Router {
  const router = Router();

  router.get('/live', (_request, response) => {
    const body: HealthLiveResponse = { status: 'ok' };
    response.status(200).json(body);
  });

  return router;
}
