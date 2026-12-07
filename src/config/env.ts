import { z } from 'zod';
import { parseDatabaseUrl } from '../infrastructure/database/url.js';

const nodeEnvSchema = z.enum(['development', 'test', 'production']);
const logLevelSchema = z.enum(['fatal', 'error', 'warn', 'info', 'debug', 'trace', 'silent']);

const envSchema = z.object({
  NODE_ENV: nodeEnvSchema.default('development'),
  PORT: z.coerce.number().int().min(1).max(65535).default(3001),
  HOST: z.string().min(1).default('127.0.0.1'),
  LOG_LEVEL: logLevelSchema.default('info'),
  RATE_LIMIT_WINDOW_MS: z.coerce.number().int().min(1_000).max(3_600_000).default(60_000),
  RATE_LIMIT_MAX: z.coerce.number().int().min(1).max(100_000).default(300),
  /** Runtime MySQL URL for the API process. Never log this value. */
  DATABASE_URL: z.string().min(1),
});

export type AppConfig = z.infer<typeof envSchema>;

export function parseEnv(source: NodeJS.ProcessEnv = process.env): AppConfig {
  const result = envSchema.safeParse(source);

  if (!result.success) {
    const details = result.error.issues
      .map((issue) => {
        const path = issue.path.join('.') || '(root)';
        // Avoid echoing user-supplied values that might contain a password.
        if (path === 'DATABASE_URL') {
          return 'DATABASE_URL: is required and must be a valid mysql:// URL';
        }
        return `${path}: ${issue.message}`;
      })
      .join('; ');
    throw new Error(`Invalid environment configuration: ${details}`);
  }

  // Structural check of the URL; throws a safe message without credentials.
  parseDatabaseUrl(result.data.DATABASE_URL, 'DATABASE_URL');

  return result.data;
}
