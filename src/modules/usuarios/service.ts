import type { Prisma, PrismaClient } from '../../generated/prisma/client.js';
import { HttpError, httpErrors } from '../../core/errors/http-error.js';
import { buildPageMeta, toSkipTake, type PaginationParams } from '../../core/http/pagination.js';
import {
  PERSISTENCE_UNAVAILABLE_DETAIL,
  toPersistenceError,
} from '../../infrastructure/database/errors.js';
import { normalizeEmail } from '../../shared/email.js';
import { createUuidV7 } from '../../shared/uuid-v7.js';
import {
  evaluatePasswordPolicy,
  hashPassword,
  type AuthService,
  type HashRunner,
} from '../autenticacion/index.js';
import { recordInTransaction } from '../auditoria/index.js';

export interface AdminUserDto {
  id: string;
  email: string;
  firstName: string;
  lastName: string;
  active: boolean;
  mustChangePassword: boolean;
  technicalAdmin: boolean;
}

async function withPersistence<T>(work: () => Promise<T>): Promise<T> {
  try {
    return await work();
  } catch (error) {
    if (error instanceof HttpError) {
      throw error;
    }
    if (error instanceof Error && 'code' in error && (error as { code: string }).code === 'P2002') {
      throw httpErrors.conflict('A user with the same email already exists.');
    }
    throw httpErrors.serviceUnavailable(PERSISTENCE_UNAVAILABLE_DETAIL, {
      cause: toPersistenceError(error),
    });
  }
}

function toDto(row: {
  publicId: string;
  email: string;
  firstName: string;
  lastName: string;
  active: boolean;
  mustChangePassword: boolean;
  technicalAdmin: { userId: bigint } | null;
}): AdminUserDto {
  return {
    id: row.publicId,
    email: row.email,
    firstName: row.firstName,
    lastName: row.lastName,
    active: row.active,
    mustChangePassword: row.mustChangePassword,
    technicalAdmin: row.technicalAdmin !== null,
  };
}

export class UsuariosService {
  constructor(
    private readonly prisma: PrismaClient,
    private readonly authService: AuthService,
    private readonly hashRunner: HashRunner,
    private readonly clock: () => Date = () => new Date(),
  ) {}

  async list(
    params: PaginationParams & { q?: string | undefined; active?: boolean | undefined },
  ): Promise<{ items: AdminUserDto[]; meta: ReturnType<typeof buildPageMeta> }> {
    return withPersistence(async () => {
      const where: Prisma.UsuarioWhereInput = {};
      if (params.active !== undefined) {
        where.active = params.active;
      }
      if (params.q !== undefined) {
        where.OR = [
          { email: { contains: params.q } },
          { firstName: { contains: params.q } },
          { lastName: { contains: params.q } },
        ];
      }
      const { skip, take } = toSkipTake(params);
      const [total, rows] = await Promise.all([
        this.prisma.usuario.count({ where }),
        this.prisma.usuario.findMany({
          where,
          include: { technicalAdmin: true },
          orderBy: [{ email: 'asc' }],
          skip,
          take,
        }),
      ]);
      return { items: rows.map(toDto), meta: buildPageMeta(params, total) };
    });
  }

  async getByPublicId(publicId: string): Promise<AdminUserDto> {
    return withPersistence(async () => {
      const row = await this.prisma.usuario.findUnique({
        where: { publicId },
        include: { technicalAdmin: true },
      });
      if (row === null) {
        throw httpErrors.notFound('User not found.');
      }
      return toDto(row);
    });
  }

  async create(
    input: { email: string; firstName: string; lastName: string; password: string },
    actorUserId: bigint,
    requestId: string,
  ): Promise<AdminUserDto> {
    let email: string;
    try {
      email = normalizeEmail(input.email);
    } catch {
      throw httpErrors.validation([{ path: 'body.email', message: 'Invalid email.' }]);
    }

    const policy = evaluatePasswordPolicy(input.password);
    if (!policy.ok) {
      throw httpErrors.validation([{ path: 'body.password', message: policy.message }]);
    }

    const passwordHash = await hashPassword(input.password, this.hashRunner);

    return withPersistence(() =>
      this.prisma.$transaction(async (tx) => {
        const created = await tx.usuario.create({
          data: {
            publicId: createUuidV7(),
            email,
            firstName: input.firstName,
            lastName: input.lastName,
            passwordHash,
            credentialsUpdatedAt: this.clock(),
            mustChangePassword: true,
          },
          include: { technicalAdmin: true },
        });
        const dto = toDto(created);
        await recordInTransaction(tx, {
          actorUserId,
          action: 'usuario.create',
          resourceType: 'usuario',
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
    input: { firstName?: string | undefined; lastName?: string | undefined },
    actorUserId: bigint,
    requestId: string,
  ): Promise<AdminUserDto> {
    return withPersistence(() =>
      this.prisma.$transaction(async (tx) => {
        const existing = await tx.usuario.findUnique({
          where: { publicId },
          include: { technicalAdmin: true },
        });
        if (existing === null) {
          throw httpErrors.notFound('User not found.');
        }
        const before = toDto(existing);
        const updated = await tx.usuario.update({
          where: { publicId },
          data: {
            ...(input.firstName !== undefined ? { firstName: input.firstName } : {}),
            ...(input.lastName !== undefined ? { lastName: input.lastName } : {}),
          },
          include: { technicalAdmin: true },
        });
        const after = toDto(updated);
        await recordInTransaction(tx, {
          actorUserId,
          action: 'usuario.update',
          resourceType: 'usuario',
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
  ): Promise<AdminUserDto> {
    return withPersistence(() =>
      this.prisma.$transaction(async (tx) => {
        const existing = await tx.usuario.findUnique({
          where: { publicId },
          include: { technicalAdmin: true },
        });
        if (existing === null) {
          throw httpErrors.notFound('User not found.');
        }

        if (!active && existing.technicalAdmin !== null) {
          const techCount = await tx.administradorTecnico.count();
          if (techCount <= 1) {
            throw httpErrors.conflict('Cannot deactivate the last technical administrator.');
          }
        }

        if (existing.active === active) {
          return toDto(existing);
        }

        const before = toDto(existing);
        const updated = await tx.usuario.update({
          where: { publicId },
          data: { active },
          include: { technicalAdmin: true },
        });

        if (!active) {
          await this.authService.revokeAllSessionsForUser(existing.id, 'user_deactivated', tx);
        }

        const after = toDto(updated);
        await recordInTransaction(tx, {
          actorUserId,
          action: active ? 'usuario.activate' : 'usuario.deactivate',
          resourceType: 'usuario',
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

  async revokeSessions(
    publicId: string,
    actorUserId: bigint,
    requestId: string,
  ): Promise<{ revoked: number }> {
    return withPersistence(() =>
      this.prisma.$transaction(async (tx) => {
        const existing = await tx.usuario.findUnique({ where: { publicId } });
        if (existing === null) {
          throw httpErrors.notFound('User not found.');
        }
        const revoked = await this.authService.revokeAllSessionsForUser(
          existing.id,
          'admin_revoke',
          tx,
        );
        await recordInTransaction(tx, {
          actorUserId,
          action: 'usuario.revoke_sessions',
          resourceType: 'usuario',
          resourcePublicId: publicId,
          after: { id: publicId, revoked },
          requestId,
          occurredAt: this.clock(),
        });
        return { revoked };
      }),
    );
  }
}
