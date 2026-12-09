import 'dotenv/config';
import { createServer } from 'node:http';
import { createApp } from './app.js';
import { parseEnv } from './config/env.js';
import { createLogger } from './config/logger.js';
import { createDatabase } from './infrastructure/database/client.js';
import { toPersistenceError } from './infrastructure/database/errors.js';

const SHUTDOWN_TIMEOUT_MS = 10_000;

function readConfig() {
  try {
    return parseEnv();
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Invalid environment configuration';
    process.stderr.write(`${message}\n`);
    process.exit(1);
  }
}

async function main(): Promise<void> {
  const config = readConfig();
  const logger = createLogger(config);
  const database = createDatabase(config.DATABASE_URL);

  try {
    await database.probe();
  } catch (error) {
    const persistenceError = toPersistenceError(error);
    if (config.NODE_ENV === 'production') {
      logger.error({ err: persistenceError }, 'Database unavailable at startup');
      await database.disconnect().catch(() => undefined);
      process.exit(1);
    }

    logger.warn(
      { err: persistenceError },
      'Database unavailable at startup; HTTP will start and /health/ready will report not ready',
    );
  }

  const app = await createApp({
    config,
    logger,
    probe: () => database.probe(),
    prisma: database.prisma,
  });
  const server = createServer(app);

  let shuttingDown = false;

  function shutdown(signal: string): void {
    if (shuttingDown) {
      return;
    }

    shuttingDown = true;
    logger.info({ signal }, 'Shutting down');

    const timer = setTimeout(() => {
      logger.error('Forced shutdown after timeout');
      process.exit(1);
    }, SHUTDOWN_TIMEOUT_MS);
    timer.unref();

    server.close((error) => {
      void (async () => {
        try {
          await database.disconnect();
        } catch (disconnectError) {
          logger.error({ err: disconnectError }, 'Error while closing the database pool');
        }

        clearTimeout(timer);
        if (error) {
          logger.error({ err: error }, 'Error while closing the server');
          process.exit(1);
        }

        logger.info('Server closed');
        process.exit(0);
      })();
    });
  }

  process.on('SIGINT', () => {
    shutdown('SIGINT');
  });

  process.on('SIGTERM', () => {
    shutdown('SIGTERM');
  });

  server.on('error', (error) => {
    logger.error({ err: error }, 'Server failed');
    process.exit(1);
  });

  server.listen(config.PORT, config.HOST, () => {
    logger.info({ host: config.HOST, port: config.PORT }, 'Server listening');
  });
}

main().catch((error: unknown) => {
  const message = error instanceof Error ? error.message : 'Failed to start the server';
  process.stderr.write(`${message}\n`);
  process.exit(1);
});
