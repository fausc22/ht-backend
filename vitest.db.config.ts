import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    environment: 'node',
    include: ['tests/db/**/*.test.ts'],
    fileParallelism: false,
    // Real MySQL: keep the suite sequential and fail if the target is missing.
    hookTimeout: 30_000,
    testTimeout: 30_000,
  },
});
