import { PrismaMariaDb } from '@prisma/adapter-mariadb';
import { PrismaClient } from '../../generated/prisma/client.js';
import { PersistenceError, toPersistenceError } from './errors.js';
import { parseDatabaseUrl } from './url.js';

export const DATABASE_POOL_SIZE = 5;
export const DATABASE_CONNECT_TIMEOUT_MS = 5_000;
export const DATABASE_PROBE_TIMEOUT_MS = 2_000;

export type PersistenceProbe = () => Promise<void>;

export interface DatabaseHandle {
  readonly prisma: PrismaClient;
  /** Cheap connectivity check (`SELECT 1`) with a hard timeout. */
  probe: PersistenceProbe;
  disconnect: () => Promise<void>;
}

export function withTimeout<T>(promise: Promise<T>, timeoutMs: number): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  return new Promise<T>((resolve, reject) => {
    timer = setTimeout(() => {
      reject(new PersistenceError('timeout', 'Database connectivity timed out.'));
    }, timeoutMs);

    promise.then(
      (value) => {
        if (timer !== undefined) clearTimeout(timer);
        resolve(value);
      },
      (error: unknown) => {
        if (timer !== undefined) clearTimeout(timer);
        reject(toPersistenceError(error));
      },
    );
  });
}

/**
 * Builds one Prisma client and its MariaDB pool for the process. Call once from
 * `server.ts` and pass `probe` into `createApp`. Not a module-level singleton.
 */
export function createDatabase(databaseUrl: string): DatabaseHandle {
  const parsed = parseDatabaseUrl(databaseUrl);
  const adapter = new PrismaMariaDb({
    host: parsed.host,
    port: parsed.port,
    user: parsed.user,
    password: parsed.password,
    database: parsed.database,
    connectionLimit: DATABASE_POOL_SIZE,
    connectTimeout: DATABASE_CONNECT_TIMEOUT_MS,
    timezone: 'Z',
  });
  const prisma = new PrismaClient({ adapter });

  return {
    prisma,
    async probe() {
      try {
        await withTimeout(prisma.$queryRaw`SELECT 1`, DATABASE_PROBE_TIMEOUT_MS);
      } catch (error) {
        throw toPersistenceError(error);
      }
    },
    async disconnect() {
      await prisma.$disconnect();
    },
  };
}
