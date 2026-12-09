import 'dotenv/config';
import { createHash } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import request from 'supertest';
import { pino } from 'pino';
import type { Express } from 'express';
import { createApp } from '../../src/app.js';
import { createDatabase, type DatabaseHandle } from '../../src/infrastructure/database/client.js';
import { assertTestDatabaseTarget } from '../../src/infrastructure/database/guard.js';
import {
  createFirstTechnicalAdmin,
  BootstrapError,
  hashPassword,
} from '../../src/modules/autenticacion/index.js';
import { hashSessionToken } from '../../src/modules/autenticacion/tokens.js';
import { createUuidV7 } from '../../src/shared/uuid-v7.js';
import { AUTH_CSRF_SECRET_EXAMPLE } from '../../src/config/env.js';
import { testConfig } from '../helpers/config.js';

const rawUrl = process.env.TEST_DATABASE_URL;
if (!rawUrl) {
  throw new Error('TEST_DATABASE_URL is required for npm run test:db.');
}
assertTestDatabaseTarget(rawUrl, 'TEST_DATABASE_URL');

const PREFIX = 't073_';
const ORIGIN = 'http://localhost:3000';
const PASSWORD = 'auth-test-password-ok';

function cookieFrom(response: { headers: Record<string, unknown> }): string {
  const raw = response.headers['set-cookie'];
  const values = Array.isArray(raw) ? raw : raw === undefined ? [] : [String(raw)];
  const session = values.find((value) => value.startsWith('erp_session='));
  expect(session).toBeDefined();
  return session!.split(';')[0]!;
}

describe('auth sessions on MySQL', () => {
  let database: DatabaseHandle;
  let app: Express;
  const nowMs = Date.parse('2026-12-07T15:00:00.000Z');
  const email = `${PREFIX}user@example.com`;

  beforeAll(async () => {
    database = createDatabase(rawUrl);
    const db = (
      await database.prisma.$queryRaw<Array<{ db: string | null }>>`SELECT DATABASE() AS db`
    )[0]?.db;
    expect(db).toBe('erp_ht_test');

    await database.prisma.eventoAuditoria.deleteMany({
      where: { actor: { email: { startsWith: PREFIX } } },
    });
    await database.prisma.sesion.deleteMany({
      where: { user: { email: { startsWith: PREFIX } } },
    });
    await database.prisma.administradorTecnico.deleteMany({
      where: { user: { email: { startsWith: PREFIX } } },
    });
    await database.prisma.usuario.deleteMany({
      where: { email: { startsWith: PREFIX } },
    });

    const passwordHash = await hashPassword(PASSWORD);
    await database.prisma.usuario.create({
      data: {
        publicId: createUuidV7(),
        email,
        firstName: 'Auth',
        lastName: 'Tester',
        passwordHash,
        credentialsUpdatedAt: new Date(nowMs),
      },
    });

    app = await createApp({
      config: testConfig({
        DATABASE_URL: rawUrl,
        AUTH_CSRF_SECRET: AUTH_CSRF_SECRET_EXAMPLE,
        AUTH_COOKIE_SECURE: false,
        AUTH_LOGIN_IP_MAX: 100,
        AUTH_LOGIN_EMAIL_FAILURE_MAX: 100,
      }),
      logger: pino({ level: 'silent' }),
      prisma: database.prisma,
      probe: () => database.probe(),
      clock: () => new Date(nowMs),
    });
  });

  afterAll(async () => {
    await database.prisma.eventoAuditoria.deleteMany({
      where: { actor: { email: { startsWith: PREFIX } } },
    });
    await database.prisma.sesion.deleteMany({
      where: { user: { email: { startsWith: PREFIX } } },
    });
    await database.prisma.administradorTecnico.deleteMany({
      where: { user: { email: { startsWith: PREFIX } } },
    });
    await database.prisma.usuario.deleteMany({
      where: { email: { startsWith: PREFIX } },
    });
    await database.disconnect();
  });

  it('logs in, exposes me/csrf, and never returns the session token in JSON', async () => {
    const login = await request(app)
      .post('/api/v1/auth/login')
      .set('Origin', ORIGIN)
      .set('Content-Type', 'application/json')
      .send({ email: email.toUpperCase(), password: PASSWORD });

    expect(login.status).toBe(200);
    expect(login.headers['cache-control']).toBe('no-store');
    expect(login.body.data.user.email).toBe(email);
    expect(login.body.data.csrfToken).toMatch(/^[A-Za-z0-9_-]+$/);
    expect(JSON.stringify(login.body)).not.toMatch(/erp_session=|hash_token|argon2/i);

    const cookie = cookieFrom(login);
    const token = decodeURIComponent(cookie.slice('erp_session='.length));
    const stored = await database.prisma.sesion.findUnique({
      where: { tokenHash: hashSessionToken(token) },
    });
    expect(stored).not.toBeNull();
    expect(stored!.tokenHash).toBe(createHash('sha256').update(token, 'utf8').digest('hex'));
    expect(stored!.tokenHash).not.toBe(token);

    const me = await request(app).get('/api/v1/auth/me').set('Cookie', cookie);
    expect(me.status).toBe(200);
    expect(me.headers['cache-control']).toBe('no-store');
    expect(me.body.data).toMatchObject({
      email,
      technicalAdmin: false,
      mustChangePassword: false,
    });

    const csrfA = await request(app).get('/api/v1/auth/csrf').set('Cookie', cookie);
    const csrfB = await request(app).get('/api/v1/auth/csrf').set('Cookie', cookie);
    expect(csrfA.status).toBe(200);
    expect(csrfA.body.data.csrfToken).toBe(csrfB.body.data.csrfToken);
    expect(csrfA.body.data.csrfToken).toBe(login.body.data.csrfToken);

    const logout = await request(app)
      .post('/api/v1/auth/logout')
      .set('Origin', ORIGIN)
      .set('Cookie', cookie)
      .set('X-CSRF-Token', login.body.data.csrfToken);
    expect(logout.status).toBe(204);
  });

  it('rejects unknown, disabled and wrong-password logins with the same detail', async () => {
    const user = await database.prisma.usuario.findUniqueOrThrow({ where: { email } });
    await database.prisma.usuario.update({
      where: { id: user.id },
      data: { active: false },
    });

    const disabled = await request(app)
      .post('/api/v1/auth/login')
      .set('Origin', ORIGIN)
      .send({ email, password: PASSWORD });

    await database.prisma.usuario.update({
      where: { id: user.id },
      data: { active: true },
    });

    const missing = await request(app)
      .post('/api/v1/auth/login')
      .set('Origin', ORIGIN)
      .send({ email: `${PREFIX}missing@example.com`, password: PASSWORD });

    const wrong = await request(app)
      .post('/api/v1/auth/login')
      .set('Origin', ORIGIN)
      .send({ email, password: 'definitely-not-the-password' });

    for (const response of [disabled, missing, wrong]) {
      expect(response.status).toBe(401);
      expect(response.body.detail).toBe('Invalid email or password.');
    }
  });

  it('rejects login CSRF via missing or foreign Origin', async () => {
    const missingOrigin = await request(app)
      .post('/api/v1/auth/login')
      .send({ email, password: PASSWORD });
    expect(missingOrigin.status).toBe(403);

    const foreign = await request(app)
      .post('/api/v1/auth/login')
      .set('Origin', 'https://evil.example')
      .send({ email, password: PASSWORD });
    expect(foreign.status).toBe(403);
  });

  it('supports two tabs with the same CSRF token and logout-all', async () => {
    const login = await request(app)
      .post('/api/v1/auth/login')
      .set('Origin', ORIGIN)
      .send({ email, password: PASSWORD });
    const cookie = cookieFrom(login);
    const csrf = login.body.data.csrfToken;

    const tabA = await request(app).get('/api/v1/auth/csrf').set('Cookie', cookie);
    const tabB = await request(app).get('/api/v1/auth/csrf').set('Cookie', cookie);
    expect(tabA.body.data.csrfToken).toBe(csrf);
    expect(tabB.body.data.csrfToken).toBe(csrf);

    const second = await request(app)
      .post('/api/v1/auth/login')
      .set('Origin', ORIGIN)
      .send({ email, password: PASSWORD });
    const cookie2 = cookieFrom(second);

    const logoutAll = await request(app)
      .post('/api/v1/auth/logout-all')
      .set('Origin', ORIGIN)
      .set('Cookie', cookie)
      .set('X-CSRF-Token', csrf);
    expect(logoutAll.status).toBe(204);

    expect((await request(app).get('/api/v1/auth/me').set('Cookie', cookie)).status).toBe(401);
    expect((await request(app).get('/api/v1/auth/me').set('Cookie', cookie2)).status).toBe(401);
  });

  it('changes password, revokes old sessions and issues a new one', async () => {
    const login = await request(app)
      .post('/api/v1/auth/login')
      .set('Origin', ORIGIN)
      .send({ email, password: PASSWORD });
    const cookie = cookieFrom(login);
    const csrf = login.body.data.csrfToken;
    const nextPassword = 'auth-test-password-new';

    const changed = await request(app)
      .post('/api/v1/auth/change-password')
      .set('Origin', ORIGIN)
      .set('Cookie', cookie)
      .set('X-CSRF-Token', csrf)
      .send({ currentPassword: PASSWORD, newPassword: nextPassword });
    expect(changed.status).toBe(200);
    const newCookie = cookieFrom(changed);

    expect((await request(app).get('/api/v1/auth/me').set('Cookie', cookie)).status).toBe(401);
    expect((await request(app).get('/api/v1/auth/me').set('Cookie', newCookie)).status).toBe(200);

    // Restore original password for later tests.
    const restoreLogin = await request(app)
      .post('/api/v1/auth/login')
      .set('Origin', ORIGIN)
      .send({ email, password: nextPassword });
    const restoreCookie = cookieFrom(restoreLogin);
    await request(app)
      .post('/api/v1/auth/change-password')
      .set('Origin', ORIGIN)
      .set('Cookie', restoreCookie)
      .set('X-CSRF-Token', restoreLogin.body.data.csrfToken)
      .send({ currentPassword: nextPassword, newPassword: PASSWORD });
  });

  it('expires sessions by absolute time and by idle with margin', async () => {
    const login = await request(app)
      .post('/api/v1/auth/login')
      .set('Origin', ORIGIN)
      .send({ email, password: PASSWORD });
    const cookie = cookieFrom(login);
    const token = decodeURIComponent(cookie.slice('erp_session='.length));
    const session = await database.prisma.sesion.findUniqueOrThrow({
      where: { tokenHash: hashSessionToken(token) },
    });

    await database.prisma.sesion.update({
      where: { id: session.id },
      data: {
        lastActivityAt: new Date(nowMs - 3_600_000 - 300_000),
      },
    });
    expect((await request(app).get('/api/v1/auth/me').set('Cookie', cookie)).status).toBe(401);

    const login2 = await request(app)
      .post('/api/v1/auth/login')
      .set('Origin', ORIGIN)
      .send({ email, password: PASSWORD });
    const cookie2 = cookieFrom(login2);
    const token2 = decodeURIComponent(cookie2.slice('erp_session='.length));
    const session2 = await database.prisma.sesion.findUniqueOrThrow({
      where: { tokenHash: hashSessionToken(token2) },
    });
    await database.prisma.sesion.update({
      where: { id: session2.id },
      data: { expiresAt: new Date(nowMs - 1) },
    });
    expect((await request(app).get('/api/v1/auth/me').set('Cookie', cookie2)).status).toBe(401);
  });

  it('keeps health endpoints working', async () => {
    expect((await request(app).get('/api/v1/health/live')).status).toBe(200);
    expect((await request(app).get('/api/v1/health/ready')).status).toBe(200);
  });

  it('creates a first technical admin once and rejects concurrent duplicates', async () => {
    await database.prisma.administradorTecnico.deleteMany({
      where: { user: { email: { startsWith: `${PREFIX}boot` } } },
    });
    await database.prisma.usuario.deleteMany({
      where: { email: { startsWith: `${PREFIX}boot` } },
    });

    const bootEmail = `${PREFIX}boot@example.com`;
    const first = createFirstTechnicalAdmin(
      database.prisma,
      {
        email: bootEmail,
        password: PASSWORD,
        passwordConfirmation: PASSWORD,
        firstName: 'Boot',
        lastName: 'Admin',
      },
      { databaseUrl: rawUrl },
    );
    const second = createFirstTechnicalAdmin(
      database.prisma,
      {
        email: `${PREFIX}boot2@example.com`,
        password: PASSWORD,
        passwordConfirmation: PASSWORD,
      },
      { databaseUrl: rawUrl },
    );

    const results = await Promise.allSettled([first, second]);
    const fulfilled = results.filter((result) => result.status === 'fulfilled');
    const rejected = results.filter((result) => result.status === 'rejected');
    expect(fulfilled).toHaveLength(1);
    expect(rejected).toHaveLength(1);
    if (rejected[0]?.status === 'rejected') {
      expect(rejected[0].reason).toBeInstanceOf(BootstrapError);
    }

    await expect(
      createFirstTechnicalAdmin(
        database.prisma,
        {
          email: `${PREFIX}boot3@example.com`,
          password: PASSWORD,
          passwordConfirmation: PASSWORD,
        },
        { databaseUrl: rawUrl },
      ),
    ).rejects.toMatchObject({ code: 'admin_exists' });
  });
});
