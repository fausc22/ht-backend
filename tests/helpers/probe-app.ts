import express, { type Express } from 'express';
import { pino, type Logger } from 'pino';
import type { AppConfig } from '../../src/config/env.js';
import { applyErrorPipeline, applyRequestPipeline } from '../../src/core/http/pipeline.js';
import { testConfig } from './config.js';

export interface LogCapture {
  logger: Logger;
  /** Parsed JSON log lines written so far. */
  entries: Record<string, unknown>[];
}

/** A real pino logger whose output is collected in memory instead of written to stdout. */
export function createLogCapture(level = 'info'): LogCapture {
  const entries: Record<string, unknown>[] = [];
  const logger = pino(
    { level },
    {
      write(line: string) {
        entries.push(JSON.parse(line) as Record<string, unknown>);
      },
    },
  );

  return { logger, entries };
}

export interface ProbeOptions {
  config?: Partial<AppConfig>;
  logger?: Logger;
}

/**
 * Isolated application that reuses the real request and error pipeline but
 * mounts only the routes the test registers. Test-only routes never exist in
 * the production application.
 */
export function createProbeApp(
  routes: (app: Express) => void,
  { config = {}, logger = pino({ level: 'silent' }) }: ProbeOptions = {},
): Express {
  const app = express();

  applyRequestPipeline(app, { config: testConfig(config), logger });
  routes(app);
  applyErrorPipeline(app);

  return app;
}
