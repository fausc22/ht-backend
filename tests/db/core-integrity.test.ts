import 'dotenv/config';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createDatabase, type DatabaseHandle } from '../../src/infrastructure/database/client.js';
import { assertTestDatabaseTarget } from '../../src/infrastructure/database/guard.js';
import { normalizeEmail } from '../../src/shared/email.js';
import { createUuidV7 } from '../../src/shared/uuid-v7.js';
import { Prisma } from '../../src/generated/prisma/client.js';

/**
 * Physical integrity of the Core model against MySQL 8.4 (`erp_ht_test` only).
 */
const rawUrl = process.env.TEST_DATABASE_URL;

if (!rawUrl) {
  throw new Error(
    'TEST_DATABASE_URL is required for npm run test:db. Configure the local MySQL 8.4 test database first.',
  );
}

assertTestDatabaseTarget(rawUrl, 'TEST_DATABASE_URL');

const PREFIX = 't072_';

function isPrismaKnown(
  error: unknown,
  code: string,
): error is Prisma.PrismaClientKnownRequestError {
  return error instanceof Prisma.PrismaClientKnownRequestError && error.code === code;
}

describe('Core identity integrity on MySQL', () => {
  let database: DatabaseHandle;
  let companyAId: bigint;
  let companyBId: bigint;
  let userId: bigint;
  let membershipAId: bigint;
  let roleAId: bigint;
  let roleBId: bigint;
  let permissionId: bigint;

  beforeAll(async () => {
    database = createDatabase(rawUrl);
    const db = (
      await database.prisma.$queryRaw<Array<{ db: string | null }>>`SELECT DATABASE() AS db`
    )[0]?.db;
    expect(db).toBe('erp_ht_test');

    // Clean leftovers from a previous aborted run (order respects RESTRICT).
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
    await database.prisma.permiso.deleteMany({
      where: { code: { startsWith: PREFIX } },
    });
    await database.prisma.usuario.deleteMany({
      where: { email: { startsWith: PREFIX } },
    });
    await database.prisma.empresa.deleteMany({
      where: { code: { startsWith: PREFIX } },
    });

    const companyA = await database.prisma.empresa.create({
      data: {
        publicId: createUuidV7(),
        code: `${PREFIX}A`,
        name: 'Empresa A sintética',
      },
    });
    const companyB = await database.prisma.empresa.create({
      data: {
        publicId: createUuidV7(),
        code: `${PREFIX}B`,
        name: 'Empresa B sintética',
      },
    });
    companyAId = companyA.id;
    companyBId = companyB.id;

    const user = await database.prisma.usuario.create({
      data: {
        publicId: createUuidV7(),
        email: normalizeEmail(`${PREFIX}user@example.com`),
        firstName: 'Usuario',
        lastName: 'Prueba',
      },
    });
    userId = user.id;

    const membership = await database.prisma.membresia.create({
      data: {
        publicId: createUuidV7(),
        userId,
        companyId: companyAId,
      },
    });
    membershipAId = membership.id;

    const roleA = await database.prisma.rol.create({
      data: {
        publicId: createUuidV7(),
        companyId: companyAId,
        code: `${PREFIX}admin`,
        name: 'Administrador A',
      },
    });
    const roleB = await database.prisma.rol.create({
      data: {
        publicId: createUuidV7(),
        companyId: companyBId,
        code: `${PREFIX}admin`,
        name: 'Administrador B',
      },
    });
    roleAId = roleA.id;
    roleBId = roleB.id;

    const permission = await database.prisma.permiso.create({
      data: {
        code: `${PREFIX}empresas.leer`,
        description: 'Permiso sintético de lectura',
      },
    });
    permissionId = permission.id;
  });

  afterAll(async () => {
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
    await database.prisma.permiso.deleteMany({
      where: { code: { startsWith: PREFIX } },
    });
    await database.prisma.usuario.deleteMany({
      where: { email: { startsWith: PREFIX } },
    });
    await database.prisma.empresa.deleteMany({
      where: { code: { startsWith: PREFIX } },
    });
    await database.disconnect();
  });

  it('rejects a second user with the same email in another capitalization', async () => {
    try {
      await database.prisma.usuario.create({
        data: {
          publicId: createUuidV7(),
          email: `${PREFIX}USER@EXAMPLE.COM`,
          firstName: 'Otro',
          lastName: 'Usuario',
        },
      });
      expect.fail('expected unique violation on email');
    } catch (error) {
      expect(isPrismaKnown(error, 'P2002')).toBe(true);
    }
  });

  it('rejects a duplicate membership for the same user and company', async () => {
    try {
      await database.prisma.membresia.create({
        data: {
          publicId: createUuidV7(),
          userId,
          companyId: companyAId,
        },
      });
      expect.fail('expected unique violation on membership');
    } catch (error) {
      expect(isPrismaKnown(error, 'P2002')).toBe(true);
    }
  });

  it('allows the same role code on another company and rejects a duplicate in the same company', async () => {
    expect(roleAId).not.toBe(roleBId);

    try {
      await database.prisma.rol.create({
        data: {
          publicId: createUuidV7(),
          companyId: companyAId,
          code: `${PREFIX}admin`,
          name: 'Duplicado A',
        },
      });
      expect.fail('expected unique violation on role code');
    } catch (error) {
      expect(isPrismaKnown(error, 'P2002')).toBe(true);
    }
  });

  it('assigns multiple roles and permissions, and rejects duplicates', async () => {
    const secondRole = await database.prisma.rol.create({
      data: {
        publicId: createUuidV7(),
        companyId: companyAId,
        code: `${PREFIX}consulta`,
        name: 'Consulta A',
      },
    });

    await database.prisma.membresiaRol.create({
      data: { membershipId: membershipAId, roleId: roleAId, companyId: companyAId },
    });
    await database.prisma.membresiaRol.create({
      data: { membershipId: membershipAId, roleId: secondRole.id, companyId: companyAId },
    });
    await database.prisma.rolPermiso.create({
      data: { roleId: roleAId, permissionId },
    });

    const assigned = await database.prisma.membresiaRol.count({
      where: { membershipId: membershipAId },
    });
    expect(assigned).toBe(2);

    try {
      await database.prisma.membresiaRol.create({
        data: { membershipId: membershipAId, roleId: roleAId, companyId: companyAId },
      });
      expect.fail('expected duplicate membresia_roles');
    } catch (error) {
      expect(isPrismaKnown(error, 'P2002')).toBe(true);
    }

    try {
      await database.prisma.rolPermiso.create({
        data: { roleId: roleAId, permissionId },
      });
      expect.fail('expected duplicate rol_permisos');
    } catch (error) {
      expect(isPrismaKnown(error, 'P2002')).toBe(true);
    }
  });

  it('rejects a role that belongs to another company', async () => {
    try {
      await database.prisma.membresiaRol.create({
        data: { membershipId: membershipAId, roleId: roleBId, companyId: companyAId },
      });
      expect.fail('expected foreign key failure for cross-company role');
    } catch (error) {
      expect(isPrismaKnown(error, 'P2003')).toBe(true);
    }
  });

  it('rejects relations to missing parents', async () => {
    try {
      await database.prisma.membresia.create({
        data: {
          publicId: createUuidV7(),
          userId: 9_000_000_000_001n,
          companyId: companyAId,
        },
      });
      expect.fail('expected FK failure for missing user');
    } catch (error) {
      expect(isPrismaKnown(error, 'P2003')).toBe(true);
    }
  });

  it('restricts deleting a company that still has memberships', async () => {
    try {
      await database.prisma.empresa.delete({ where: { id: companyAId } });
      expect.fail('expected RESTRICT on company delete');
    } catch (error) {
      expect(isPrismaKnown(error, 'P2003') || isPrismaKnown(error, 'P2014')).toBe(true);
    }
  });

  it('rolls back a Prisma transaction that fails mid-way', async () => {
    const before = await database.prisma.empresa.count({
      where: { code: { startsWith: PREFIX } },
    });

    await expect(
      database.prisma.$transaction(async (tx) => {
        await tx.empresa.create({
          data: {
            publicId: createUuidV7(),
            code: `${PREFIX}TX`,
            name: 'Empresa transacción',
          },
        });
        throw new Error('forced rollback');
      }),
    ).rejects.toThrow(/forced rollback/);

    const after = await database.prisma.empresa.count({
      where: { code: { startsWith: PREFIX } },
    });
    expect(after).toBe(before);
  });

  it('stores an explicit technical administrator without commercial privileges', async () => {
    await database.prisma.administradorTecnico.create({
      data: { userId },
    });
    const row = await database.prisma.administradorTecnico.findUnique({ where: { userId } });
    expect(row?.userId).toBe(userId);

    try {
      await database.prisma.administradorTecnico.create({ data: { userId } });
      expect.fail('expected unique technical admin');
    } catch (error) {
      expect(isPrismaKnown(error, 'P2002')).toBe(true);
    }
  });
});
