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
import {
  resolveCompanyContext,
  syncPermissionCatalog,
} from '../../src/modules/autorizacion/index.js';
import { createUuidV7 } from '../../src/shared/uuid-v7.js';
import { testConfig } from '../helpers/config.js';

const rawUrl = process.env.TEST_DATABASE_URL;
if (!rawUrl) {
  throw new Error('TEST_DATABASE_URL is required for npm run test:db.');
}
assertTestDatabaseTarget(rawUrl, 'TEST_DATABASE_URL');

const PREFIX = 't074_';
const ORIGIN = 'http://localhost:3000';
const PASSWORD = 'authz-test-password-ok';

function cookieFrom(response: { headers: Record<string, unknown> }): string {
  const raw = response.headers['set-cookie'];
  const values = Array.isArray(raw) ? raw : raw === undefined ? [] : [String(raw)];
  const session = values.find((value) => value.startsWith('erp_session='));
  expect(session).toBeDefined();
  return session!.split(';')[0]!;
}

describe('authorization RBAC on MySQL', () => {
  let database: DatabaseHandle;
  let app: Express;
  const nowMs = Date.parse('2026-12-07T16:00:00.000Z');

  const emailMember = `${PREFIX}member@example.com`;
  const emailTech = `${PREFIX}tech@example.com`;

  let companyAPublicId: string;
  let companyBPublicId: string;
  let companyInactivePublicId: string;
  let membershipAId: bigint;
  let roleAId: bigint;
  let userMemberId: bigint;

  beforeAll(async () => {
    database = createDatabase(rawUrl);
    const db = (
      await database.prisma.$queryRaw<Array<{ db: string | null }>>`SELECT DATABASE() AS db`
    )[0]?.db;
    expect(db).toBe('erp_ht_test');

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
    await database.prisma.permiso.deleteMany({
      where: { code: { startsWith: PREFIX } },
    });

    const syncFirst = await syncPermissionCatalog(database.prisma);
    expect(syncFirst.inserted.length + syncFirst.unchanged.length + syncFirst.updated.length).toBe(
      9,
    );
    const syncSecond = await syncPermissionCatalog(database.prisma);
    expect(syncSecond.inserted).toEqual([]);
    expect(syncSecond.updated).toEqual([]);
    expect(syncSecond.unchanged.length).toBe(9);

    await database.prisma.permiso.create({
      data: {
        code: `${PREFIX}orphaned`,
        description: 'Código huérfano fuera del catálogo activo',
      },
    });

    const companyA = await database.prisma.empresa.create({
      data: {
        publicId: createUuidV7(),
        code: `${PREFIX}A`,
        name: 'Empresa A authz',
      },
    });
    const companyB = await database.prisma.empresa.create({
      data: {
        publicId: createUuidV7(),
        code: `${PREFIX}B`,
        name: 'Empresa B authz',
      },
    });
    const companyInactive = await database.prisma.empresa.create({
      data: {
        publicId: createUuidV7(),
        code: `${PREFIX}X`,
        name: 'Empresa inactiva',
        active: false,
      },
    });
    companyAPublicId = companyA.publicId;
    companyBPublicId = companyB.publicId;
    companyInactivePublicId = companyInactive.publicId;

    const passwordHash = await hashPassword(PASSWORD);
    const member = await database.prisma.usuario.create({
      data: {
        publicId: createUuidV7(),
        email: emailMember,
        firstName: 'Member',
        lastName: 'Authz',
        passwordHash,
        credentialsUpdatedAt: new Date(nowMs),
      },
    });
    userMemberId = member.id;

    const tech = await database.prisma.usuario.create({
      data: {
        publicId: createUuidV7(),
        email: emailTech,
        firstName: 'Tech',
        lastName: 'Admin',
        passwordHash,
        credentialsUpdatedAt: new Date(nowMs),
      },
    });
    await database.prisma.administradorTecnico.create({
      data: { userId: tech.id },
    });

    const membershipA = await database.prisma.membresia.create({
      data: {
        publicId: createUuidV7(),
        userId: member.id,
        companyId: companyA.id,
      },
    });
    membershipAId = membershipA.id;

    await database.prisma.membresia.create({
      data: {
        publicId: createUuidV7(),
        userId: member.id,
        companyId: companyB.id,
      },
    });

    const roleA = await database.prisma.rol.create({
      data: {
        publicId: createUuidV7(),
        companyId: companyA.id,
        code: `${PREFIX}ops`,
        name: 'Operaciones A',
      },
    });
    roleAId = roleA.id;

    const roleA2 = await database.prisma.rol.create({
      data: {
        publicId: createUuidV7(),
        companyId: companyA.id,
        code: `${PREFIX}ops2`,
        name: 'Operaciones A2',
      },
    });

    const roleB = await database.prisma.rol.create({
      data: {
        publicId: createUuidV7(),
        companyId: companyB.id,
        code: `${PREFIX}ops`,
        name: 'Operaciones B',
      },
    });

    const permissionEmpresas = await database.prisma.permiso.findUniqueOrThrow({
      where: { code: 'empresas.consultar' },
    });
    const permissionUsuarios = await database.prisma.permiso.findUniqueOrThrow({
      where: { code: 'usuarios.consultar' },
    });
    const permissionRoles = await database.prisma.permiso.findUniqueOrThrow({
      where: { code: 'roles.consultar' },
    });
    await database.prisma.rolPermiso.createMany({
      data: [
        { roleId: roleA.id, permissionId: permissionEmpresas.id },
        { roleId: roleA.id, permissionId: permissionUsuarios.id },
        { roleId: roleA2.id, permissionId: permissionEmpresas.id },
        { roleId: roleA2.id, permissionId: permissionRoles.id },
        { roleId: roleB.id, permissionId: permissionEmpresas.id },
      ],
    });

    await database.prisma.membresiaRol.createMany({
      data: [
        {
          membershipId: membershipA.id,
          roleId: roleA.id,
          companyId: companyA.id,
        },
        {
          membershipId: membershipA.id,
          roleId: roleA2.id,
          companyId: companyA.id,
        },
      ],
    });

    const membershipB = await database.prisma.membresia.findFirstOrThrow({
      where: { userId: member.id, companyId: companyB.id },
    });
    await database.prisma.membresiaRol.create({
      data: {
        membershipId: membershipB.id,
        roleId: roleB.id,
        companyId: companyB.id,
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
    await database.prisma.permiso.deleteMany({
      where: { code: { startsWith: PREFIX } },
    });
    await database.disconnect();
  });

  async function loginAs(email: string): Promise<string> {
    const login = await request(app)
      .post('/api/v1/auth/login')
      .set('Origin', ORIGIN)
      .set('Content-Type', 'application/json')
      .send({ email, password: PASSWORD });
    expect(login.status).toBe(200);
    return cookieFrom(login);
  }

  it('lists authorized companies and resolves distinct contexts per X-Empresa-Id', async () => {
    const cookie = await loginAs(emailMember);

    const empresas = await request(app).get('/api/v1/auth/empresas').set('Cookie', cookie);
    expect(empresas.status).toBe(200);
    expect(empresas.headers['cache-control']).toBe('no-store');
    expect(empresas.body.data).toHaveLength(2);
    expect(empresas.body.data.map((row: { code: string }) => row.code).sort()).toEqual([
      `${PREFIX}A`,
      `${PREFIX}B`,
    ]);

    const contextA = await request(app)
      .get('/api/v1/auth/contexto')
      .set('Cookie', cookie)
      .set('X-Empresa-Id', companyAPublicId);
    expect(contextA.status).toBe(200);
    expect(contextA.body.data.company.id).toBe(companyAPublicId);
    expect(contextA.body.data.permissions).toEqual([
      'empresas.consultar',
      'roles.consultar',
      'usuarios.consultar',
    ]);

    const contextB = await request(app)
      .get('/api/v1/auth/contexto')
      .set('Cookie', cookie)
      .set('X-Empresa-Id', companyBPublicId);
    expect(contextB.status).toBe(200);
    expect(contextB.body.data.company.id).toBe(companyBPublicId);
    expect(contextB.body.data.permissions).toEqual(['empresas.consultar']);
  });

  it('rejects missing context, foreign company, inactive company and manipulated UUID', async () => {
    const cookie = await loginAs(emailMember);

    const missing = await request(app).get('/api/v1/auth/contexto').set('Cookie', cookie);
    expect(missing.status).toBe(422);

    const foreign = await request(app)
      .get('/api/v1/auth/contexto')
      .set('Cookie', cookie)
      .set('X-Empresa-Id', createUuidV7());
    expect(foreign.status).toBe(403);
    expect(foreign.body.detail).toBe('You do not have access to this company.');

    const inactive = await request(app)
      .get('/api/v1/auth/contexto')
      .set('Cookie', cookie)
      .set('X-Empresa-Id', companyInactivePublicId);
    expect(inactive.status).toBe(403);
    expect(inactive.body.detail).toBe(foreign.body.detail);
  });

  it('does not grant company access to a technical admin without membership', async () => {
    const cookie = await loginAs(emailTech);

    const empresas = await request(app).get('/api/v1/auth/empresas').set('Cookie', cookie);
    expect(empresas.status).toBe(200);
    expect(empresas.body.data).toEqual([]);

    const context = await request(app)
      .get('/api/v1/auth/contexto')
      .set('Cookie', cookie)
      .set('X-Empresa-Id', companyAPublicId);
    expect(context.status).toBe(403);
  });

  it('hides revoked membership and inactive role on the next request', async () => {
    const cookie = await loginAs(emailMember);

    const before = await resolveCompanyContext(database.prisma, userMemberId, companyAPublicId);
    expect(before.permissions.has('usuarios.consultar')).toBe(true);

    await database.prisma.rol.update({
      where: { id: roleAId },
      data: { active: false },
    });

    const afterRole = await resolveCompanyContext(database.prisma, userMemberId, companyAPublicId);
    expect(afterRole.permissions.has('usuarios.consultar')).toBe(false);
    expect(afterRole.permissions.has('roles.consultar')).toBe(true);

    await database.prisma.rol.update({
      where: { id: roleAId },
      data: { active: true },
    });

    await database.prisma.membresia.update({
      where: { id: membershipAId },
      data: { active: false },
    });

    const revoked = await request(app)
      .get('/api/v1/auth/contexto')
      .set('Cookie', cookie)
      .set('X-Empresa-Id', companyAPublicId);
    expect(revoked.status).toBe(403);

    await database.prisma.membresia.update({
      where: { id: membershipAId },
      data: { active: true },
    });
  });

  it('ignores orphaned permission codes and keeps sync from deleting assignments', async () => {
    const orphan = await database.prisma.permiso.findUniqueOrThrow({
      where: { code: `${PREFIX}orphaned` },
    });
    await database.prisma.rolPermiso.create({
      data: { roleId: roleAId, permissionId: orphan.id },
    });

    const context = await resolveCompanyContext(database.prisma, userMemberId, companyAPublicId);
    expect(context.permissions.has(`${PREFIX}orphaned`)).toBe(false);

    const sync = await syncPermissionCatalog(database.prisma);
    expect(sync.unknownInDatabase).toContain(`${PREFIX}orphaned`);

    const assignment = await database.prisma.rolPermiso.findUnique({
      where: {
        roleId_permissionId: {
          roleId: roleAId,
          permissionId: orphan.id,
        },
      },
    });
    expect(assignment).not.toBeNull();

    await database.prisma.rolPermiso.delete({
      where: {
        roleId_permissionId: {
          roleId: roleAId,
          permissionId: orphan.id,
        },
      },
    });
  });

  it('keeps login, CSRF and health working alongside authorization routes', async () => {
    const login = await request(app)
      .post('/api/v1/auth/login')
      .set('Origin', ORIGIN)
      .set('Content-Type', 'application/json')
      .send({ email: emailMember, password: PASSWORD });
    expect(login.status).toBe(200);
    const cookie = cookieFrom(login);

    const csrf = await request(app).get('/api/v1/auth/csrf').set('Cookie', cookie);
    expect(csrf.status).toBe(200);
    expect(csrf.body.data.csrfToken).toMatch(/^[A-Za-z0-9_-]+$/);

    const live = await request(app).get('/api/v1/health/live');
    expect(live.status).toBe(200);
    const ready = await request(app).get('/api/v1/health/ready');
    expect(ready.status).toBe(200);
  });
});
