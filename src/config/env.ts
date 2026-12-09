import { z } from 'zod';
import { parseDatabaseUrl } from '../infrastructure/database/url.js';

const nodeEnvSchema = z.enum(['development', 'test', 'production']);
const logLevelSchema = z.enum(['fatal', 'error', 'warn', 'info', 'debug', 'trace', 'silent']);

/** Documented example value. Production must reject it. */
export const AUTH_CSRF_SECRET_EXAMPLE = 'change-me-auth-csrf-secret-min-32-chars!!';

const booleanFromEnv = z
  .union([z.boolean(), z.enum(['true', 'false', '1', '0'])])
  .transform((value) => value === true || value === 'true' || value === '1');

const envSchema = z.object({
  NODE_ENV: nodeEnvSchema.default('development'),
  PORT: z.coerce.number().int().min(1).max(65535).default(3001),
  HOST: z.string().min(1).default('127.0.0.1'),
  LOG_LEVEL: logLevelSchema.default('info'),
  RATE_LIMIT_WINDOW_MS: z.coerce.number().int().min(1_000).max(3_600_000).default(60_000),
  RATE_LIMIT_MAX: z.coerce.number().int().min(1).max(100_000).default(300),
  /** Runtime MySQL URL for the API process. Never log this value. */
  DATABASE_URL: z.string().min(1),
  AUTH_CSRF_SECRET: z.string().min(32),
  AUTH_CSRF_SECRET_PREVIOUS: z.string().min(32).optional(),
  AUTH_ALLOWED_ORIGINS: z.string().min(1),
  AUTH_COOKIE_SECURE: booleanFromEnv.optional(),
  AUTH_SESSION_IDLE_MS: z.coerce.number().int().min(60_000).max(86_400_000).default(3_600_000),
  AUTH_SESSION_ABSOLUTE_MS: z.coerce
    .number()
    .int()
    .min(60_000)
    .max(604_800_000)
    .default(43_200_000),
  AUTH_ACTIVITY_WRITE_INTERVAL_MS: z.coerce
    .number()
    .int()
    .min(1_000)
    .max(3_600_000)
    .default(300_000),
  AUTH_HASH_CONCURRENCY: z.coerce.number().int().min(1).max(16).default(2),
  AUTH_HASH_QUEUE_MAX: z.coerce.number().int().min(0).max(1_000).default(8),
  AUTH_HASH_QUEUE_TIMEOUT_MS: z.coerce.number().int().min(100).max(60_000).default(2_000),
  AUTH_LOGIN_WINDOW_MS: z.coerce.number().int().min(1_000).max(86_400_000).default(900_000),
  AUTH_LOGIN_IP_MAX: z.coerce.number().int().min(1).max(10_000).default(20),
  AUTH_LOGIN_EMAIL_FAILURE_MAX: z.coerce.number().int().min(1).max(10_000).default(10),
  AUTH_RATE_LIMIT_MAX_KEYS: z.coerce.number().int().min(100).max(1_000_000).default(10_000),
});

export type AppConfig = z.infer<typeof envSchema> & {
  AUTH_COOKIE_SECURE: boolean;
  AUTH_ALLOWED_ORIGINS_LIST: readonly string[];
};

function parseAllowedOrigins(raw: string): string[] {
  const origins = raw
    .split(',')
    .map((part) => part.trim())
    .filter((part) => part.length > 0);
  if (origins.length === 0) {
    throw new Error('AUTH_ALLOWED_ORIGINS must list at least one origin');
  }
  for (const origin of origins) {
    let parsed: URL;
    try {
      parsed = new URL(origin);
    } catch {
      throw new Error('AUTH_ALLOWED_ORIGINS entries must be absolute origins');
    }
    if (parsed.pathname !== '/' || origin.endsWith('/') || parsed.search || parsed.hash) {
      throw new Error('AUTH_ALLOWED_ORIGINS entries must be bare origins without path or query');
    }
  }
  return origins;
}

export function parseEnv(source: NodeJS.ProcessEnv = process.env): AppConfig {
  const result = envSchema.safeParse(source);

  if (!result.success) {
    const details = result.error.issues
      .map((issue) => {
        const path = issue.path.join('.') || '(root)';
        if (
          path === 'DATABASE_URL' ||
          path === 'AUTH_CSRF_SECRET' ||
          path === 'AUTH_CSRF_SECRET_PREVIOUS'
        ) {
          return `${path}: is required and must be valid`;
        }
        return `${path}: ${issue.message}`;
      })
      .join('; ');
    throw new Error(`Invalid environment configuration: ${details}`);
  }

  parseDatabaseUrl(result.data.DATABASE_URL, 'DATABASE_URL');

  let allowedOrigins: string[];
  try {
    allowedOrigins = parseAllowedOrigins(result.data.AUTH_ALLOWED_ORIGINS);
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Invalid AUTH_ALLOWED_ORIGINS';
    throw new Error(`Invalid environment configuration: AUTH_ALLOWED_ORIGINS: ${message}`, {
      cause: error,
    });
  }

  const cookieSecure = result.data.AUTH_COOKIE_SECURE ?? result.data.NODE_ENV === 'production';

  if (result.data.NODE_ENV === 'production' && cookieSecure !== true) {
    throw new Error(
      'Invalid environment configuration: AUTH_COOKIE_SECURE cannot be false in production',
    );
  }

  if (
    result.data.NODE_ENV === 'production' &&
    result.data.AUTH_CSRF_SECRET === AUTH_CSRF_SECRET_EXAMPLE
  ) {
    throw new Error(
      'Invalid environment configuration: AUTH_CSRF_SECRET must not use the example value in production',
    );
  }

  if (result.data.AUTH_SESSION_ABSOLUTE_MS <= result.data.AUTH_SESSION_IDLE_MS) {
    throw new Error(
      'Invalid environment configuration: AUTH_SESSION_ABSOLUTE_MS must be greater than AUTH_SESSION_IDLE_MS',
    );
  }

  if (result.data.AUTH_ACTIVITY_WRITE_INTERVAL_MS >= result.data.AUTH_SESSION_IDLE_MS) {
    throw new Error(
      'Invalid environment configuration: AUTH_ACTIVITY_WRITE_INTERVAL_MS must be less than AUTH_SESSION_IDLE_MS',
    );
  }

  return {
    ...result.data,
    AUTH_COOKIE_SECURE: cookieSecure,
    AUTH_ALLOWED_ORIGINS_LIST: allowedOrigins,
  };
}
