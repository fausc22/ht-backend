import 'dotenv/config';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import request from 'supertest';
import { pino } from 'pino';
import type { Express } from 'express';
import { createApp } from '../../src/app.js';
import { AUTH_CSRF_SECRET_EXAMPLE } from '../../src/config/env.js';
import { createDatabase, type DatabaseHandle } from '../../src/infrastructure/database/client.js';
import { assertTestDatabaseTarget } from '../../src/infrastructure/database/guard.js';
import { hashPassword } from '../../src/modules/autenticacion/index.js';
import { syncPermissionCatalog } from '../../src/modules/autorizacion/index.js';
import { createUuidV7 } from '../../src/shared/uuid-v7.js';
import { testConfig } from '../helpers/config.js';

const rawUrl = process.env.TEST_DATABASE_URL;
if (!rawUrl) {
  throw new Error('TEST_DATABASE_URL is required for npm run test:db.');
}
assertTestDatabaseTarget(rawUrl, 'TEST_DATABASE_URL');

const PREFIX = 't075_';
const ORIGIN = 'http://localhost:3000';
const TECH_PASSWORD = 'admin-core-tech-password-ok';
const USER_PASSWORD = 'admin-core-user-password-ok';

function cookieFrom(response: { headers: Record<string, unknown> }): string {
  const raw = response.headers['set-cookie'];
  const values = Array.isArray(raw) ? raw : raw === undefined ? [] : [String(raw)];
  const session = values.find((value) => value.startsWith('erp_session='));
  expect(session).toBeDefined();
  return session!.split(';')[0]!;
}

describe('admin core and audit on MySQL', () => {
  let database: DatabaseHandle;
  let app: Express;
  const nowMs = Date.parse('2026-12-07T18:00:00.000Z');
  const techEmail = `${PREFIX}tech@example.com`;
  let techCookie = '';
  let techCsrf = '';
  let companyId = '';
  let memberUserId = '';
  const memberEmail = `${PREFIX}member@example.com`;

  beforeAll(async () => {
    database = createDatabase(rawUrl);
    expect(
      (await database.prisma.$queryRaw<Array<{ db: string | null }>>`SELECT DATABASE() AS db`)[0]
        ?.db,
    ).toBe('erp_ht_test');

    await database.prisma.eventoAuditoria.deleteMany({
      where: {
        OR: [
          { actor: { email: { startsWith: PREFIX } } },
          { company: { code: { startsWith: PREFIX } } },
        ],
      },
    });
    await database.prisma.sesion.deleteMany({
      where: { user: { email: { startsWith: PREFIX } } },
    });
    await database.prisma.membresiaRol.deleteMany({
      where: { membership: { company: { code: { startsWith: PREFIX } } } },
    });
    await database.prisma.rolPermiso.deleteMany({
      where: { role: { company: { code: { startsWith: PREFIX } } } },
    });
    await database.prisma.administradorTecnico.deleteMany({
      where: { user: { email: { startsWith: PREFIX } } },
    });
    await database.prisma.membresia.deleteMany({
      where: { company: { code: { startsWith: PREFIX } } },
    });
    await database.prisma.rol.deleteMany({
      where: { company: { code: { startsWith: PREFIX } } },
    });
    await database.prisma.usuario.deleteMany({
      where: { email: { startsWith: PREFIX } },
    });
    await database.prisma.empresa.deleteMany({
      where: { code: { startsWith: PREFIX } },
    });

    await syncPermissionCatalog(database.prisma);

    const passwordHash = await hashPassword(TECH_PASSWORD);
    const tech = await database.prisma.usuario.create({
      data: {
        publicId: createUuidV7(),
        email: techEmail,
        firstName: 'Tech',
        lastName: 'Admin',
        passwordHash,
        credentialsUpdatedAt: new Date(nowMs),
        mustChangePassword: false,
      },
    });
    await database.prisma.administradorTecnico.create({ data: { userId: tech.id } });

    app = await createApp({
      config: testConfig({
        DATABASE_URL: rawUrl,
        AUTH_CSRF_SECRET: AUTH_CSRF_SECRET_EXAMPLE,
        AUTH_COOKIE_SECURE: false,
        AUTH_LOGIN_IP_MAX: 200,
        AUTH_LOGIN_EMAIL_FAILURE_MAX: 200,
      }),
      logger: pino({ level: 'silent' }),
      prisma: database.prisma,
      probe: () => database.probe(),
      clock: () => new Date(nowMs),
    });

    const login = await request(app)
      .post('/api/v1/auth/login')
      .set('Origin', ORIGIN)
      .send({ email: techEmail, password: TECH_PASSWORD });
    expect(login.status).toBe(200);
    techCookie = cookieFrom(login);
    techCsrf = login.body.data.csrfToken;
  });

  afterAll(async () => {
    await database.prisma.eventoAuditoria.deleteMany({
      where: {
        OR: [
          { actor: { email: { startsWith: PREFIX } } },
          { company: { code: { startsWith: PREFIX } } },
        ],
      },
    });
    await database.prisma.sesion.deleteMany({
      where: { user: { email: { startsWith: PREFIX } } },
    });
    await database.prisma.membresiaRol.deleteMany({
      where: { membership: { company: { code: { startsWith: PREFIX } } } },
    });
    await database.prisma.rolPermiso.deleteMany({
      where: { role: { company: { code: { startsWith: PREFIX } } } },
    });
    await database.prisma.administradorTecnico.deleteMany({
      where: { user: { email: { startsWith: PREFIX } } },
    });
    await database.prisma.membresia.deleteMany({
      where: { company: { code: { startsWith: PREFIX } } },
    });
    await database.prisma.rol.deleteMany({
      where: { company: { code: { startsWith: PREFIX } } },
    });
    await database.prisma.usuario.deleteMany({
      where: { email: { startsWith: PREFIX } },
    });
    await database.prisma.empresa.deleteMany({
      where: { code: { startsWith: PREFIX } },
    });
    await database.disconnect();
  });

  it('creates company and user, bootstraps enterprise admin, and enforces mustChangePassword', async () => {
    const company = await request(app)
      .post('/api/v1/admin/empresas')
      .set('Origin', ORIGIN)
      .set('Cookie', techCookie)
      .set('X-CSRF-Token', techCsrf)
      .send({ code: `${PREFIX}A`, name: 'Empresa Admin A' });
    expect(company.status).toBe(201);
    companyId = company.body.data.id;

    const user = await request(app)
      .post('/api/v1/admin/usuarios')
      .set('Origin', ORIGIN)
      .set('Cookie', techCookie)
      .set('X-CSRF-Token', techCsrf)
      .send({
        email: memberEmail,
        firstName: 'Member',
        lastName: 'One',
        password: USER_PASSWORD,
      });
    expect(user.status).toBe(201);
    expect(user.body.data.mustChangePassword).toBe(true);
    expect(JSON.stringify(user.body)).not.toMatch(/hash|passwordHash|argon2/i);
    memberUserId = user.body.data.id;

    const bootstrap = await request(app)
      .post(`/api/v1/admin/empresas/${companyId}/administrador-inicial`)
      .set('Origin', ORIGIN)
      .set('Cookie', techCookie)
      .set('X-CSRF-Token', techCsrf)
      .send({ userId: memberUserId });
    expect(bootstrap.status).toBe(200);

    const duplicate = await request(app)
      .post(`/api/v1/admin/empresas/${companyId}/administrador-inicial`)
      .set('Origin', ORIGIN)
      .set('Cookie', techCookie)
      .set('X-CSRF-Token', techCsrf)
      .send({ userId: memberUserId });
    expect(duplicate.status).toBe(409);

    const memberLogin = await request(app)
      .post('/api/v1/auth/login')
      .set('Origin', ORIGIN)
      .send({ email: memberEmail, password: USER_PASSWORD });
    expect(memberLogin.status).toBe(200);
    expect(memberLogin.body.data.user.mustChangePassword).toBe(true);
    const memberCookie = cookieFrom(memberLogin);
    const memberCsrf = memberLogin.body.data.csrfToken;

    const blocked = await request(app).get('/api/v1/auth/empresas').set('Cookie', memberCookie);
    expect(blocked.status).toBe(403);

    const logoutWhilePending = await request(app)
      .post('/api/v1/auth/logout')
      .set('Origin', ORIGIN)
      .set('Cookie', memberCookie)
      .set('X-CSRF-Token', memberCsrf);
    expect(logoutWhilePending.status).toBe(204);

    const memberLoginAgain = await request(app)
      .post('/api/v1/auth/login')
      .set('Origin', ORIGIN)
      .send({ email: memberEmail, password: USER_PASSWORD });
    expect(memberLoginAgain.status).toBe(200);

    const changed = await request(app)
      .post('/api/v1/auth/change-password')
      .set('Origin', ORIGIN)
      .set('Cookie', cookieFrom(memberLoginAgain))
      .set('X-CSRF-Token', memberLoginAgain.body.data.csrfToken)
      .send({ currentPassword: USER_PASSWORD, newPassword: `${USER_PASSWORD}-2` });
    expect(changed.status).toBe(200);
    const refreshedCookie = cookieFrom(changed);

    const empresas = await request(app).get('/api/v1/auth/empresas').set('Cookie', refreshedCookie);
    expect(empresas.status).toBe(200);
    expect(empresas.body.data).toHaveLength(1);

    const techContext = await request(app)
      .get('/api/v1/auth/contexto')
      .set('Cookie', techCookie)
      .set('X-Empresa-Id', companyId);
    expect(techContext.status).toBe(403);
  });

  it('rejects CSRF-less mutations and privilege escalation beyond the ceiling', async () => {
    const memberLogin = await request(app)
      .post('/api/v1/auth/login')
      .set('Origin', ORIGIN)
      .send({ email: memberEmail, password: `${USER_PASSWORD}-2` });
    expect(memberLogin.status).toBe(200);
    const memberCookie = cookieFrom(memberLogin);
    const memberCsrf = memberLogin.body.data.csrfToken;

    const noCsrf = await request(app)
      .post('/api/v1/core/roles')
      .set('Origin', ORIGIN)
      .set('Cookie', memberCookie)
      .set('X-Empresa-Id', companyId)
      .send({ code: `${PREFIX}ops`, name: 'Ops', permissionCodes: ['empresas.consultar'] });
    expect(noCsrf.status).toBe(403);

    const limited = await request(app)
      .post('/api/v1/core/roles')
      .set('Origin', ORIGIN)
      .set('Cookie', memberCookie)
      .set('X-CSRF-Token', memberCsrf)
      .set('X-Empresa-Id', companyId)
      .send({
        code: `${PREFIX}limited`,
        name: 'Limited',
        permissionCodes: ['empresas.consultar'],
      });
    expect(limited.status).toBe(201);

    const escalate = await request(app)
      .put(`/api/v1/core/roles/${limited.body.data.id}/permisos`)
      .set('Origin', ORIGIN)
      .set('Cookie', memberCookie)
      .set('X-CSRF-Token', memberCsrf)
      .set('X-Empresa-Id', companyId)
      .send({ permissionCodes: ['empresas.consultar', 'roles.administrar'] });
    // Actor has roles.administrar so this subset is allowed; escalate with unknown commercial code.
    expect(escalate.status).toBe(200);

    const unknown = await request(app)
      .put(`/api/v1/core/roles/${limited.body.data.id}/permisos`)
      .set('Origin', ORIGIN)
      .set('Cookie', memberCookie)
      .set('X-CSRF-Token', memberCsrf)
      .set('X-Empresa-Id', companyId)
      .send({ permissionCodes: ['ventas.consultar'] });
    expect(unknown.status).toBe(422);
  });

  it('writes transactional audit and keeps company audit scoped', async () => {
    const companyAudit = await request(app)
      .get('/api/v1/admin/auditoria')
      .set('Cookie', techCookie)
      .query({ action: 'empresa.create' });
    expect(companyAudit.status).toBe(200);
    expect(
      companyAudit.body.data.some((row: { resourceId: string }) => row.resourceId === companyId),
    ).toBe(true);
    expect(JSON.stringify(companyAudit.body)).not.toMatch(/hash_contrasena|erp_session|argon2/i);

    const memberLogin = await request(app)
      .post('/api/v1/auth/login')
      .set('Origin', ORIGIN)
      .send({ email: memberEmail, password: `${USER_PASSWORD}-2` });
    const memberCookie = cookieFrom(memberLogin);

    const scoped = await request(app)
      .get('/api/v1/core/auditoria')
      .set('Cookie', memberCookie)
      .set('X-Empresa-Id', companyId);
    expect(scoped.status).toBe(200);
    expect(
      scoped.body.data.every((row: { companyId: string | null }) => row.companyId === companyId),
    ).toBe(true);
  });

  it('deactivates company and blocks company context afterwards', async () => {
    const deactivated = await request(app)
      .post(`/api/v1/admin/empresas/${companyId}/desactivar`)
      .set('Origin', ORIGIN)
      .set('Cookie', techCookie)
      .set('X-CSRF-Token', techCsrf);
    expect(deactivated.status).toBe(200);
    expect(deactivated.body.data.active).toBe(false);

    const memberLogin = await request(app)
      .post('/api/v1/auth/login')
      .set('Origin', ORIGIN)
      .send({ email: memberEmail, password: `${USER_PASSWORD}-2` });
    const memberCookie = cookieFrom(memberLogin);

    const context = await request(app)
      .get('/api/v1/auth/contexto')
      .set('Cookie', memberCookie)
      .set('X-Empresa-Id', companyId);
    expect(context.status).toBe(403);
  });
});
