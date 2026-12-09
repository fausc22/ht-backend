import type { Prisma, PrismaClient } from '../../generated/prisma/client.js';
import { HttpError, httpErrors } from '../../core/errors/http-error.js';
import { buildPageMeta, toSkipTake, type PaginationParams } from '../../core/http/pagination.js';
import {
  PERSISTENCE_UNAVAILABLE_DETAIL,
  toPersistenceError,
} from '../../infrastructure/database/errors.js';
import { createUuidV7 } from '../../shared/uuid-v7.js';
import { recordInTransaction, recordSecurityEvent } from '../auditoria/index.js';
import {
  assertDelegationCeiling,
  CORE_PERMISSIONS,
  hasOtherCompanyAdmin,
  reloadCeilingInTransaction,
  type CompanyContext,
} from '../autorizacion/index.js';

export interface RoleDto {
  id: string;
  code: string;
  name: string;
  active: boolean;
  permissionCodes: string[];
}

async function withPersistence<T>(work: () => Promise<T>): Promise<T> {
  try {
    return await work();
  } catch (error) {
    if (error instanceof HttpError) {
      throw error;
    }
    if (error instanceof Error && 'code' in error && (error as { code: string }).code === 'P2002') {
      throw httpErrors.conflict('A role with the same code already exists in this company.');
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
  active: boolean;
  permissions: Array<{ permission: { code: string } }>;
}): RoleDto {
  return {
    id: row.publicId,
    code: row.code,
    name: row.name,
    active: row.active,
    permissionCodes: row.permissions.map((entry) => entry.permission.code).sort(),
  };
}

const roleInclude = {
  permissions: { include: { permission: true } },
} as const;

export class RolesService {
  constructor(
    private readonly prisma: PrismaClient,
    private readonly clock: () => Date = () => new Date(),
  ) {}

  async list(
    companyId: bigint,
    params: PaginationParams & { active?: boolean | undefined },
  ): Promise<{ items: RoleDto[]; meta: ReturnType<typeof buildPageMeta> }> {
    return withPersistence(async () => {
      const where: Prisma.RolWhereInput = { companyId };
      if (params.active !== undefined) {
        where.active = params.active;
      }
      const { skip, take } = toSkipTake(params);
      const [total, rows] = await Promise.all([
        this.prisma.rol.count({ where }),
        this.prisma.rol.findMany({
          where,
          include: roleInclude,
          orderBy: [{ name: 'asc' }, { code: 'asc' }],
          skip,
          take,
        }),
      ]);
      return { items: rows.map(toDto), meta: buildPageMeta(params, total) };
    });
  }

  async getByPublicId(companyId: bigint, publicId: string): Promise<RoleDto> {
    return withPersistence(async () => {
      const row = await this.prisma.rol.findFirst({
        where: { publicId, companyId },
        include: roleInclude,
      });
      if (row === null) {
        throw httpErrors.notFound('Role not found.');
      }
      return toDto(row);
    });
  }

  listCatalog(): Array<{ code: string; description: string }> {
    return CORE_PERMISSIONS.map((entry) => ({
      code: entry.code,
      description: entry.description,
    }));
  }

  async create(
    context: CompanyContext,
    input: { code: string; name: string; permissionCodes: string[] },
    requestId: string,
  ): Promise<RoleDto> {
    try {
      return await withPersistence(() =>
        this.prisma.$transaction(async (tx) => {
          const ceiling = await reloadCeilingInTransaction(tx, context);
          assertDelegationCeiling(input.permissionCodes, ceiling);

          const permissions = await tx.permiso.findMany({
            where: { code: { in: input.permissionCodes } },
          });
          if (permissions.length !== input.permissionCodes.length) {
            throw httpErrors.validation([
              { path: 'body.permissionCodes', message: 'Unknown permission code.' },
            ]);
          }

          const created = await tx.rol.create({
            data: {
              publicId: createUuidV7(),
              companyId: context.companyId,
              code: input.code,
              name: input.name,
              active: true,
            },
          });
          if (permissions.length > 0) {
            await tx.rolPermiso.createMany({
              data: permissions.map((permission) => ({
                roleId: created.id,
                permissionId: permission.id,
              })),
            });
          }

          const refreshed = await tx.rol.findUniqueOrThrow({
            where: { id: created.id },
            include: roleInclude,
          });
          const dto = toDto(refreshed);
          await recordInTransaction(tx, {
            actorUserId: context.userId,
            companyId: context.companyId,
            action: 'rol.create',
            resourceType: 'rol',
            resourcePublicId: dto.id,
            after: dto,
            requestId,
            occurredAt: this.clock(),
          });
          return dto;
        }),
      );
    } catch (error) {
      if (error instanceof HttpError && error.status === 403) {
        await recordSecurityEvent(this.prisma, {
          actorUserId: context.userId,
          companyId: context.companyId,
          action: 'authz.delegation_denied',
          resourceType: 'rol',
          after: { outcome: 'denied' },
          requestId,
          occurredAt: this.clock(),
        });
      }
      throw error;
    }
  }

  async update(
    context: CompanyContext,
    publicId: string,
    input: { name?: string | undefined },
    requestId: string,
  ): Promise<RoleDto> {
    return withPersistence(() =>
      this.prisma.$transaction(async (tx) => {
        const existing = await tx.rol.findFirst({
          where: { publicId, companyId: context.companyId },
          include: roleInclude,
        });
        if (existing === null) {
          throw httpErrors.notFound('Role not found.');
        }
        const before = toDto(existing);
        const updated = await tx.rol.update({
          where: { id: existing.id },
          data: {
            ...(input.name !== undefined ? { name: input.name } : {}),
          },
          include: roleInclude,
        });
        const after = toDto(updated);
        await recordInTransaction(tx, {
          actorUserId: context.userId,
          companyId: context.companyId,
          action: 'rol.update',
          resourceType: 'rol',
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
    context: CompanyContext,
    publicId: string,
    active: boolean,
    requestId: string,
  ): Promise<RoleDto> {
    try {
      return await withPersistence(() =>
        this.prisma.$transaction(async (tx) => {
          const ceiling = await reloadCeilingInTransaction(tx, context);
          const existing = await tx.rol.findFirst({
            where: { publicId, companyId: context.companyId },
            include: roleInclude,
          });
          if (existing === null) {
            throw httpErrors.notFound('Role not found.');
          }

          const codes = new Set(existing.permissions.map((entry) => entry.permission.code));
          if (active) {
            assertDelegationCeiling(codes, ceiling);
          } else if (codes.has('membresias.administrar') && codes.has('roles.administrar')) {
            const holders = await tx.membresiaRol.findMany({
              where: { roleId: existing.id, companyId: context.companyId },
            });
            for (const holder of holders) {
              if (!(await hasOtherCompanyAdmin(tx, context.companyId, holder.membershipId))) {
                throw httpErrors.conflict(
                  'Cannot deactivate a role that would remove the last enterprise administrator.',
                );
              }
            }
          }

          if (existing.active === active) {
            return toDto(existing);
          }

          const before = toDto(existing);
          const updated = await tx.rol.update({
            where: { id: existing.id },
            data: { active },
            include: roleInclude,
          });
          const after = toDto(updated);
          await recordInTransaction(tx, {
            actorUserId: context.userId,
            companyId: context.companyId,
            action: active ? 'rol.activate' : 'rol.deactivate',
            resourceType: 'rol',
            resourcePublicId: after.id,
            before,
            after,
            requestId,
            occurredAt: this.clock(),
          });
          return after;
        }),
      );
    } catch (error) {
      if (error instanceof HttpError && error.status === 403) {
        await recordSecurityEvent(this.prisma, {
          actorUserId: context.userId,
          companyId: context.companyId,
          action: 'authz.delegation_denied',
          resourceType: 'rol',
          resourcePublicId: publicId,
          after: { outcome: 'denied' },
          requestId,
          occurredAt: this.clock(),
        });
      }
      throw error;
    }
  }

  async replacePermissions(
    context: CompanyContext,
    publicId: string,
    permissionCodes: string[],
    requestId: string,
  ): Promise<RoleDto> {
    try {
      return await withPersistence(() =>
        this.prisma.$transaction(async (tx) => {
          const ceiling = await reloadCeilingInTransaction(tx, context);
          assertDelegationCeiling(permissionCodes, ceiling);

          const existing = await tx.rol.findFirst({
            where: { publicId, companyId: context.companyId },
            include: roleInclude,
          });
          if (existing === null) {
            throw httpErrors.notFound('Role not found.');
          }

          const permissions = await tx.permiso.findMany({
            where: { code: { in: permissionCodes } },
          });
          if (permissions.length !== permissionCodes.length) {
            throw httpErrors.validation([
              { path: 'body.permissionCodes', message: 'Unknown permission code.' },
            ]);
          }

          const next = new Set(permissionCodes);
          if (
            existing.active &&
            !(next.has('membresias.administrar') && next.has('roles.administrar'))
          ) {
            const holders = await tx.membresiaRol.findMany({
              where: { roleId: existing.id, companyId: context.companyId },
            });
            for (const holder of holders) {
              if (!(await hasOtherCompanyAdmin(tx, context.companyId, holder.membershipId))) {
                throw httpErrors.conflict(
                  'Cannot remove administrator permissions from the last enterprise administrator role.',
                );
              }
            }
          }

          const before = toDto(existing);
          await tx.rolPermiso.deleteMany({ where: { roleId: existing.id } });
          if (permissions.length > 0) {
            await tx.rolPermiso.createMany({
              data: permissions.map((permission) => ({
                roleId: existing.id,
                permissionId: permission.id,
              })),
            });
          }

          const refreshed = await tx.rol.findUniqueOrThrow({
            where: { id: existing.id },
            include: roleInclude,
          });
          const after = toDto(refreshed);
          await recordInTransaction(tx, {
            actorUserId: context.userId,
            companyId: context.companyId,
            action: 'rol.replace_permissions',
            resourceType: 'rol',
            resourcePublicId: after.id,
            before,
            after,
            requestId,
            occurredAt: this.clock(),
          });
          return after;
        }),
      );
    } catch (error) {
      if (error instanceof HttpError && error.status === 403) {
        await recordSecurityEvent(this.prisma, {
          actorUserId: context.userId,
          companyId: context.companyId,
          action: 'authz.delegation_denied',
          resourceType: 'rol',
          resourcePublicId: publicId,
          after: { outcome: 'denied' },
          requestId,
          occurredAt: this.clock(),
        });
      }
      throw error;
    }
  }
}
