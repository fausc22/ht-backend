import type { AppConfig } from '../../src/config/env.js';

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
    ...overrides,
  };
}
