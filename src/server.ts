import 'dotenv/config';
import { createServer } from 'node:http';
import { createApp } from './app.js';
import { parseEnv } from './config/env.js';
import { createLogger } from './config/logger.js';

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

const config = readConfig();
const logger = createLogger(config);
const app = createApp({ config, logger });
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
    clearTimeout(timer);
    if (error) {
      logger.error({ err: error }, 'Error while closing the server');
      process.exit(1);
    }

    logger.info('Server closed');
    process.exit(0);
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
