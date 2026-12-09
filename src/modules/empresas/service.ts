import type { Prisma, PrismaClient } from '../../generated/prisma/client.js';
import { HttpError, httpErrors } from '../../core/errors/http-error.js';
import { buildPageMeta, toSkipTake, type PaginationParams } from '../../core/http/pagination.js';
import {
  PERSISTENCE_UNAVAILABLE_DETAIL,
  toPersistenceError,
} from '../../infrastructure/database/errors.js';
import { createUuidV7 } from '../../shared/uuid-v7.js';
import { CORE_PERMISSIONS } from '../autorizacion/index.js';
import { recordInTransaction } from '../auditoria/index.js';

type TxClient = Prisma.TransactionClient;

export interface CompanyDto {
  id: string;
  code: string;
  name: string;
  legalName: string | null;
  taxId: string | null;
  active: boolean;
}

async function withPersistence<T>(work: () => Promise<T>): Promise<T> {
  try {
    return await work();
  } catch (error) {
    if (error instanceof HttpError) {
      throw error;
    }
    if (error instanceof Error && 'code' in error && (error as { code: string }).code === 'P2002') {
      throw httpErrors.conflict('A company with the same unique field already exists.');
    }
    throw httpErrors.serviceUnavailable(PERSISTENCE_UNAVAILABLE_DETAIL, {
      cause: toPersistenceError(error),
    });
  }
}

function toDto(row: {
  publicId: string;
  code: string;
  name: string;
  legalName: string | null;
  taxId: string | null;
  active: boolean;
}): CompanyDto {
  return {
    id: row.publicId,
    code: row.code,
    name: row.name,
    legalName: row.legalName,
    taxId: row.taxId,
    active: row.active,
  };
}

export class EmpresasService {
  constructor(
    private readonly prisma: PrismaClient,
    private readonly clock: () => Date = () => new Date(),
  ) {}

  async list(
    params: PaginationParams & { q?: string | undefined; active?: boolean | undefined },
  ): Promise<{ items: CompanyDto[]; meta: ReturnType<typeof buildPageMeta> }> {
    return withPersistence(async () => {
      const where: Prisma.EmpresaWhereInput = {};
      if (params.active !== undefined) {
        where.active = params.active;
      }
      if (params.q !== undefined) {
        where.OR = [
          { code: { contains: params.q } },
          { name: { contains: params.q } },
          { legalName: { contains: params.q } },
        ];
      }
      const { skip, take } = toSkipTake(params);
      const [total, rows] = await Promise.all([
        this.prisma.empresa.count({ where }),
        this.prisma.empresa.findMany({
          where,
          orderBy: [{ name: 'asc' }, { code: 'asc' }],
          skip,
          take,
        }),
      ]);
      return { items: rows.map(toDto), meta: buildPageMeta(params, total) };
    });
  }

  async getByPublicId(publicId: string): Promise<CompanyDto> {
    return withPersistence(async () => {
      const row = await this.prisma.empresa.findUnique({ where: { publicId } });
      if (row === null) {
        throw httpErrors.notFound('Company not found.');
      }
      return toDto(row);
    });
  }

  async create(
    input: {
      code: string;
      name: string;
      legalName?: string | undefined;
      taxId?: string | undefined;
    },
    actorUserId: bigint,
    requestId: string,
  ): Promise<CompanyDto> {
    return withPersistence(() =>
      this.prisma.$transaction(async (tx) => {
        const created = await tx.empresa.create({
          data: {
            publicId: createUuidV7(),
            code: input.code,
            name: input.name,
            ...(input.legalName !== undefined ? { legalName: input.legalName } : {}),
            ...(input.taxId !== undefined ? { taxId: input.taxId } : {}),
          },
        });
        const dto = toDto(created);
        await recordInTransaction(tx, {
          actorUserId,
          action: 'empresa.create',
          resourceType: 'empresa',
          resourcePublicId: dto.id,
          after: dto,
          requestId,
          occurredAt: this.clock(),
        });
        return dto;
      }),
    );
  }

  async update(
    publicId: string,
    input: {
      name?: string | undefined;
      legalName?: string | null | undefined;
      taxId?: string | null | undefined;
    },
    actorUserId: bigint,
    requestId: string,
  ): Promise<CompanyDto> {
    return withPersistence(() =>
      this.prisma.$transaction(async (tx) => {
        const existing = await tx.empresa.findUnique({ where: { publicId } });
        if (existing === null) {
          throw httpErrors.notFound('Company not found.');
        }
        const before = toDto(existing);
        const updated = await tx.empresa.update({
          where: { publicId },
          data: {
            ...(input.name !== undefined ? { name: input.name } : {}),
            ...(input.legalName !== undefined ? { legalName: input.legalName } : {}),
            ...(input.taxId !== undefined ? { taxId: input.taxId } : {}),
          },
        });
        const after = toDto(updated);
        await recordInTransaction(tx, {
          actorUserId,
          action: 'empresa.update',
          resourceType: 'empresa',
          resourcePublicId: after.id,
          before,
          after,
          requestId,
          occurredAt: this.clock(),
        });
        return after;
      }),
    );
  }

  async setActive(
    publicId: string,
    active: boolean,
    actorUserId: bigint,
    requestId: string,
  ): Promise<CompanyDto> {
    return withPersistence(() =>
      this.prisma.$transaction(async (tx) => {
        const existing = await tx.empresa.findUnique({ where: { publicId } });
        if (existing === null) {
          throw httpErrors.notFound('Company not found.');
        }
        if (existing.active === active) {
          return toDto(existing);
        }
        const before = toDto(existing);
        const updated = await tx.empresa.update({
          where: { publicId },
          data: { active },
        });
        const after = toDto(updated);
        await recordInTransaction(tx, {
          actorUserId,
          action: active ? 'empresa.activate' : 'empresa.deactivate',
          resourceType: 'empresa',
          resourcePublicId: after.id,
          before,
          after,
          requestId,
          occurredAt: this.clock(),
        });
        return after;
      }),
    );
  }

  /**
   * Creates or reuses the company `administrador` role with the full Core catalog
   * and assigns it to an existing active user. Technical admin gets no membership.
   */
  async bootstrapInitialAdmin(
    companyPublicId: string,
    userPublicId: string,
    actorUserId: bigint,
    requestId: string,
  ): Promise<{ membershipId: string; roleId: string; userId: string }> {
    return withPersistence(() =>
      this.prisma.$transaction(async (tx) => {
        const company = await tx.empresa.findUnique({ where: { publicId: companyPublicId } });
        if (company === null || !company.active) {
          throw httpErrors.notFound('Company not found.');
        }

        await tx.$queryRaw`SELECT id FROM empresas WHERE id = ${company.id} FOR UPDATE`;

        const existingAdmin = await tx.$queryRaw<Array<{ membershipId: bigint }>>`
          SELECT DISTINCT m.id AS membershipId
          FROM membresias m
          INNER JOIN membresia_roles mr
            ON mr.membresia_id = m.id AND mr.empresa_id = m.empresa_id
          INNER JOIN roles r
            ON r.id = mr.rol_id AND r.empresa_id = m.empresa_id AND r.activo = TRUE
          INNER JOIN rol_permisos rp ON rp.rol_id = r.id
          INNER JOIN permisos p ON p.id = rp.permiso_id AND p.codigo = 'roles.administrar'
          WHERE m.empresa_id = ${company.id} AND m.activo = TRUE
          LIMIT 1
        `;
        if (existingAdmin.length > 0) {
          throw httpErrors.conflict('Company already has an active enterprise administrator.');
        }

        const user = await tx.usuario.findUnique({ where: { publicId: userPublicId } });
        if (user === null || !user.active) {
          throw httpErrors.notFound('User not found.');
        }

        let membership = await tx.membresia.findUnique({
          where: {
            userId_companyId: { userId: user.id, companyId: company.id },
          },
        });
        if (membership === null) {
          membership = await tx.membresia.create({
            data: {
              publicId: createUuidV7(),
              userId: user.id,
              companyId: company.id,
              active: true,
            },
          });
        } else if (!membership.active) {
          membership = await tx.membresia.update({
            where: { id: membership.id },
            data: { active: true },
          });
        }

        let role = await tx.rol.findUnique({
          where: {
            companyId_code: { companyId: company.id, code: 'administrador' },
          },
        });
        if (role === null) {
          role = await tx.rol.create({
            data: {
              publicId: createUuidV7(),
              companyId: company.id,
              code: 'administrador',
              name: 'Administrador',
              active: true,
            },
          });
        } else if (!role.active) {
          role = await tx.rol.update({
            where: { id: role.id },
            data: { active: true },
          });
        }

        await this.assignFullCatalog(tx, role.id);

        await tx.membresiaRol.deleteMany({
          where: { membershipId: membership.id, companyId: company.id },
        });
        await tx.membresiaRol.create({
          data: {
            membershipId: membership.id,
            roleId: role.id,
            companyId: company.id,
          },
        });

        const result = {
          membershipId: membership.publicId,
          roleId: role.publicId,
          userId: user.publicId,
        };
        await recordInTransaction(tx, {
          actorUserId,
          companyId: company.id,
          action: 'empresa.bootstrap_admin',
          resourceType: 'membresia',
          resourcePublicId: membership.publicId,
          after: result,
          requestId,
          occurredAt: this.clock(),
        });
        return result;
      }),
    );
  }

  private async assignFullCatalog(tx: TxClient, roleId: bigint): Promise<void> {
    const permissions = await tx.permiso.findMany({
      where: { code: { in: [...CORE_PERMISSIONS.map((entry) => entry.code)] } },
    });
    if (permissions.length !== CORE_PERMISSIONS.length) {
      throw httpErrors.conflict(
        'Permission catalog is incomplete. Run authz:sync-permissions first.',
      );
    }
    await tx.rolPermiso.deleteMany({ where: { roleId } });
    await tx.rolPermiso.createMany({
      data: permissions.map((permission) => ({
        roleId,
        permissionId: permission.id,
      })),
    });
  }
}
