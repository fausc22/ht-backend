import 'dotenv/config';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { pino } from 'pino';
import request from 'supertest';
import { createApp } from '../../src/app.js';
import { createDatabase, type DatabaseHandle } from '../../src/infrastructure/database/client.js';
import { assertTestDatabaseTarget } from '../../src/infrastructure/database/guard.js';
import { testConfig } from '../helpers/config.js';

/**
 * Real MySQL connectivity. Requires `TEST_DATABASE_URL` pointing at `erp_ht_test`.
 * Fails hard when the variable is missing: these checks are never skipped as green.
 */
const rawUrl = process.env.TEST_DATABASE_URL;

if (!rawUrl) {
  throw new Error(
    'TEST_DATABASE_URL is required for npm run test:db. Configure the local MySQL 8.4 test database first.',
  );
}

const parsed = assertTestDatabaseTarget(rawUrl, 'TEST_DATABASE_URL');

describe('real MySQL connectivity', () => {
  let database: DatabaseHandle;

  beforeAll(() => {
    database = createDatabase(rawUrl);
  });

  afterAll(async () => {
    await database.disconnect();
  });

  it('probes the isolated test database with SELECT 1', async () => {
    await expect(database.probe()).resolves.toBeUndefined();
    expect(parsed.database).toBe('erp_ht_test');
  });

  it('is connected to erp_ht_test on MySQL 8.4', async () => {
    const rows = await database.prisma.$queryRaw<
      Array<{ db: string | null; version: string }>
    >`SELECT DATABASE() AS db, VERSION() AS version`;
    expect(rows).toHaveLength(1);
    expect(rows[0]?.db).toBe('erp_ht_test');
    expect(rows[0]?.version.startsWith('8.4')).toBe(true);
  });

  it('reports readiness through the HTTP endpoint', async () => {
    const app = await createApp({
      config: testConfig({ DATABASE_URL: rawUrl }),
      logger: pino({ level: 'silent' }),
      probe: () => database.probe(),
    });

    const response = await request(app).get('/api/v1/health/ready');
    expect(response.status).toBe(200);
    expect(response.body).toEqual({ status: 'ok' });
  });

  it('keeps liveness independent of the probe result path', async () => {
    const app = await createApp({
      config: testConfig({ DATABASE_URL: rawUrl }),
      logger: pino({ level: 'silent' }),
      probe: () => database.probe(),
    });

    const response = await request(app).get('/api/v1/health/live');
    expect(response.status).toBe(200);
  });

  it('closes the pool without throwing', async () => {
    await expect(database.disconnect()).resolves.toBeUndefined();
    // Recreate for afterAll safety if disconnect was consumed here.
    database = createDatabase(rawUrl);
  });
});
