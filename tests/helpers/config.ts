import type { AppConfig } from '../../src/config/env.js';
import { AUTH_CSRF_SECRET_EXAMPLE } from '../../src/config/env.js';

/** Placeholder URL for unit tests. It is never opened by HTTP probes unless a real probe is injected. */
export const TEST_PLACEHOLDER_DATABASE_URL =
  'mysql://erp_ht_placeholder:not-a-real-secret@127.0.0.1:3307/erp_ht_not_created';

export function testConfig(overrides: Partial<AppConfig> = {}): AppConfig {
  return {
    NODE_ENV: 'test',
    PORT: 3001,
    HOST: '127.0.0.1',
    LOG_LEVEL: 'silent',
    RATE_LIMIT_WINDOW_MS: 60_000,
    RATE_LIMIT_MAX: 300,
    DATABASE_URL: TEST_PLACEHOLDER_DATABASE_URL,
    AUTH_CSRF_SECRET: AUTH_CSRF_SECRET_EXAMPLE,
    AUTH_ALLOWED_ORIGINS: 'http://localhost:3000,http://127.0.0.1:3000',
    AUTH_ALLOWED_ORIGINS_LIST: ['http://localhost:3000', 'http://127.0.0.1:3000'],
    AUTH_COOKIE_SECURE: false,
    AUTH_SESSION_IDLE_MS: 3_600_000,
    AUTH_SESSION_ABSOLUTE_MS: 43_200_000,
    AUTH_ACTIVITY_WRITE_INTERVAL_MS: 300_000,
    AUTH_HASH_CONCURRENCY: 2,
    AUTH_HASH_QUEUE_MAX: 8,
    AUTH_HASH_QUEUE_TIMEOUT_MS: 2_000,
    AUTH_LOGIN_WINDOW_MS: 900_000,
    AUTH_LOGIN_IP_MAX: 20,
    AUTH_LOGIN_EMAIL_FAILURE_MAX: 10,
    AUTH_RATE_LIMIT_MAX_KEYS: 10_000,
    ...overrides,
  };
}
