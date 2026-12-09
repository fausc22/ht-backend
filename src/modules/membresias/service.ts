import type { Prisma, PrismaClient } from '../../generated/prisma/client.js';
import { HttpError, httpErrors } from '../../core/errors/http-error.js';
import { buildPageMeta, toSkipTake, type PaginationParams } from '../../core/http/pagination.js';
import {
  PERSISTENCE_UNAVAILABLE_DETAIL,
  toPersistenceError,
} from '../../infrastructure/database/errors.js';
import { normalizeEmail } from '../../shared/email.js';
import { createUuidV7 } from '../../shared/uuid-v7.js';
import { recordInTransaction, recordSecurityEvent } from '../auditoria/index.js';
import {
  assertDelegationCeiling,
  hasOtherCompanyAdmin,
  membershipEffectivePermissions,
  reloadCeilingInTransaction,
  rolePermissionCodes,
  type CompanyContext,
} from '../autorizacion/index.js';

export interface MembershipDto {
  id: string;
  active: boolean;
  user: {
    id: string;
    email: string;
    firstName: string;
    lastName: string;
    active: boolean;
  };
  roleIds: string[];
}

async function withPersistence<T>(work: () => Promise<T>): Promise<T> {
  try {
    return await work();
  } catch (error) {
    if (error instanceof HttpError) {
      throw error;
    }
    if (error instanceof Error && 'code' in error && (error as { code: string }).code === 'P2002') {
      throw httpErrors.conflict('Membership already exists for this user and company.');
    }
    throw httpErrors.serviceUnavailable(PERSISTENCE_UNAVAILABLE_DETAIL, {
      cause: toPersistenceError(error),
    });
  }
}

function toDto(row: {
  publicId: string;
  active: boolean;
  user: {
    publicId: string;
    email: string;
    firstName: string;
    lastName: string;
    active: boolean;
  };
  roles: Array<{ role: { publicId: string } }>;
}): MembershipDto {
  return {
    id: row.publicId,
    active: row.active,
    user: {
      id: row.user.publicId,
      email: row.user.email,
      firstName: row.user.firstName,
      lastName: row.user.lastName,
      active: row.user.active,
    },
    roleIds: row.roles.map((entry) => entry.role.publicId).sort(),
  };
}

const membershipInclude = {
  user: true,
  roles: { include: { role: true } },
} as const;

export class MembresiasService {
  constructor(
    private readonly prisma: PrismaClient,
    private readonly clock: () => Date = () => new Date(),
  ) {}

  async list(
    companyId: bigint,
    params: PaginationParams & { active?: boolean | undefined },
  ): Promise<{ items: MembershipDto[]; meta: ReturnType<typeof buildPageMeta> }> {
    return withPersistence(async () => {
      const where: Prisma.MembresiaWhereInput = { companyId };
      if (params.active !== undefined) {
        where.active = params.active;
      }
      const { skip, take } = toSkipTake(params);
      const [total, rows] = await Promise.all([
        this.prisma.membresia.count({ where }),
        this.prisma.membresia.findMany({
          where,
          include: membershipInclude,
          orderBy: [{ createdAt: 'asc' }],
          skip,
          take,
        }),
      ]);
      return { items: rows.map(toDto), meta: buildPageMeta(params, total) };
    });
  }

  async getByPublicId(companyId: bigint, publicId: string): Promise<MembershipDto> {
    return withPersistence(async () => {
      const row = await this.prisma.membresia.findFirst({
        where: { publicId, companyId },
        include: membershipInclude,
      });
      if (row === null) {
        throw httpErrors.notFound('Membership not found.');
      }
      return toDto(row);
    });
  }

  async link(
    context: CompanyContext,
    input: { email: string; roleIds: string[] },
    requestId: string,
  ): Promise<MembershipDto> {
    let email: string;
    try {
      email = normalizeEmail(input.email);
    } catch {
      throw httpErrors.validation([{ path: 'body.email', message: 'Invalid email.' }]);
    }

    try {
      return await withPersistence(() =>
        this.prisma.$transaction(async (tx) => {
          const ceiling = await reloadCeilingInTransaction(tx, context);
          const user = await tx.usuario.findUnique({ where: { email } });
          if (user === null || !user.active) {
            throw httpErrors.notFound('User not found.');
          }

          const roles = await tx.rol.findMany({
            where: {
              companyId: context.companyId,
              publicId: { in: input.roleIds },
              active: true,
            },
          });
          if (roles.length !== input.roleIds.length) {
            throw httpErrors.notFound('One or more roles were not found in this company.');
          }

          const granted = new Set<string>();
          for (const role of roles) {
            for (const code of await rolePermissionCodes(tx, role.id)) {
              granted.add(code);
            }
          }
          assertDelegationCeiling(granted, ceiling);

          let membership = await tx.membresia.findUnique({
            where: {
              userId_companyId: { userId: user.id, companyId: context.companyId },
            },
            include: membershipInclude,
          });

          if (membership === null) {
            membership = await tx.membresia.create({
              data: {
                publicId: createUuidV7(),
                userId: user.id,
                companyId: context.companyId,
                active: true,
              },
              include: membershipInclude,
            });
          } else if (!membership.active) {
            membership = await tx.membresia.update({
              where: { id: membership.id },
              data: { active: true },
              include: membershipInclude,
            });
          }

          await tx.membresiaRol.deleteMany({
            where: { membershipId: membership.id, companyId: context.companyId },
          });
          if (roles.length > 0) {
            await tx.membresiaRol.createMany({
              data: roles.map((role) => ({
                membershipId: membership!.id,
                roleId: role.id,
                companyId: context.companyId,
              })),
            });
          }

          const refreshed = await tx.membresia.findUniqueOrThrow({
            where: { id: membership.id },
            include: membershipInclude,
          });
          const dto = toDto(refreshed);
          await recordInTransaction(tx, {
            actorUserId: context.userId,
            companyId: context.companyId,
            action: 'membresia.create',
            resourceType: 'membresia',
            resourcePublicId: dto.id,
            after: { ...dto, roleIds: dto.roleIds },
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
          resourceType: 'membresia',
          after: { outcome: 'denied' },
          requestId,
          occurredAt: this.clock(),
        });
      }
      throw error;
    }
  }

  async setActive(
    context: CompanyContext,
    publicId: string,
    active: boolean,
    requestId: string,
  ): Promise<MembershipDto> {
    try {
      return await withPersistence(() =>
        this.prisma.$transaction(async (tx) => {
          const ceiling = await reloadCeilingInTransaction(tx, context);
          const existing = await tx.membresia.findFirst({
            where: { publicId, companyId: context.companyId },
            include: membershipInclude,
          });
          if (existing === null) {
            throw httpErrors.notFound('Membership not found.');
          }

          if (active) {
            const effective = await membershipEffectivePermissions(
              tx,
              existing.id,
              context.companyId,
            );
            assertDelegationCeiling(effective, ceiling);
          } else {
            const current = await membershipEffectivePermissions(
              tx,
              existing.id,
              context.companyId,
            );
            if (
              current.has('membresias.administrar') &&
              current.has('roles.administrar') &&
              !(await hasOtherCompanyAdmin(tx, context.companyId, existing.id))
            ) {
              throw httpErrors.conflict(
                'Cannot deactivate the last enterprise administrator membership.',
              );
            }
          }

          if (existing.active === active) {
            return toDto(existing);
          }

          const before = toDto(existing);
          const updated = await tx.membresia.update({
            where: { id: existing.id },
            data: { active },
            include: membershipInclude,
          });
          const after = toDto(updated);
          await recordInTransaction(tx, {
            actorUserId: context.userId,
            companyId: context.companyId,
            action: active ? 'membresia.activate' : 'membresia.deactivate',
            resourceType: 'membresia',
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
          resourceType: 'membresia',
          resourcePublicId: publicId,
          after: { outcome: 'denied' },
          requestId,
          occurredAt: this.clock(),
        });
      }
      throw error;
    }
  }

  async replaceRoles(
    context: CompanyContext,
    publicId: string,
    rolePublicIds: string[],
    requestId: string,
  ): Promise<MembershipDto> {
    try {
      return await withPersistence(() =>
        this.prisma.$transaction(async (tx) => {
          const ceiling = await reloadCeilingInTransaction(tx, context);
          const existing = await tx.membresia.findFirst({
            where: { publicId, companyId: context.companyId },
            include: membershipInclude,
          });
          if (existing === null) {
            throw httpErrors.notFound('Membership not found.');
          }

          const roles = await tx.rol.findMany({
            where: {
              companyId: context.companyId,
              publicId: { in: rolePublicIds },
              active: true,
            },
          });
          if (roles.length !== rolePublicIds.length) {
            throw httpErrors.notFound('One or more roles were not found in this company.');
          }

          const granted = new Set<string>();
          for (const role of roles) {
            for (const code of await rolePermissionCodes(tx, role.id)) {
              granted.add(code);
            }
          }
          assertDelegationCeiling(granted, ceiling);

          if (
            existing.active &&
            !(granted.has('membresias.administrar') && granted.has('roles.administrar')) &&
            (await membershipEffectivePermissions(tx, existing.id, context.companyId)).has(
              'roles.administrar',
            ) &&
            (await membershipEffectivePermissions(tx, existing.id, context.companyId)).has(
              'membresias.administrar',
            ) &&
            !(await hasOtherCompanyAdmin(tx, context.companyId, existing.id))
          ) {
            throw httpErrors.conflict(
              'Cannot remove the last enterprise administrator role assignment.',
            );
          }

          const before = toDto(existing);
          await tx.membresiaRol.deleteMany({
            where: { membershipId: existing.id, companyId: context.companyId },
          });
          if (roles.length > 0) {
            await tx.membresiaRol.createMany({
              data: roles.map((role) => ({
                membershipId: existing.id,
                roleId: role.id,
                companyId: context.companyId,
              })),
            });
          }

          const refreshed = await tx.membresia.findUniqueOrThrow({
            where: { id: existing.id },
            include: membershipInclude,
          });
          const after = toDto(refreshed);
          await recordInTransaction(tx, {
            actorUserId: context.userId,
            companyId: context.companyId,
            action: 'membresia.replace_roles',
            resourceType: 'membresia',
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
          resourceType: 'membresia',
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
