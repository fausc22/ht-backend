/** Technical persistence failure. Safe for logs: never carries the connection URL. */
export class PersistenceError extends Error {
  readonly code: 'unavailable' | 'timeout' | 'misconfigured';

  constructor(code: PersistenceError['code'], message: string, options?: { cause?: unknown }) {
    super(message, options?.cause === undefined ? undefined : { cause: options.cause });
    this.name = 'PersistenceError';
    this.code = code;
  }
}

export const PERSISTENCE_UNAVAILABLE_DETAIL =
  'La persistencia no está disponible. Reintentá más tarde.';

/** Maps unknown driver/Prisma failures to a safe PersistenceError. */
export function toPersistenceError(error: unknown): PersistenceError {
  if (error instanceof PersistenceError) {
    return error;
  }

  const message = error instanceof Error ? error.message : '';
  if (/timeout|timed out|etimedout/i.test(message)) {
    return new PersistenceError('timeout', 'Database connectivity timed out.', { cause: error });
  }

  return new PersistenceError('unavailable', 'Database is unavailable.', { cause: error });
}
