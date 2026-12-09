import type { Prisma, PrismaClient } from '../../generated/prisma/client.js';
import { HttpError, httpErrors } from '../../core/errors/http-error.js';
import {
  PERSISTENCE_UNAVAILABLE_DETAIL,
  toPersistenceError,
} from '../../infrastructure/database/errors.js';
import { createUuidV7 } from '../../shared/uuid-v7.js';
import type { AuditAction, AuditResourceType } from './actions.js';
import { enforceAuditJsonSize, sanitizeAuditPayload } from './sanitize.js';

type TxClient = Prisma.TransactionClient;

export interface AuditRecordInput {
  actorUserId?: bigint | null;
  companyId?: bigint | null;
  action: AuditAction;
  resourceType: AuditResourceType;
  resourcePublicId?: string | null;
  before?: unknown;
  after?: unknown;
  requestId: string;
  occurredAt?: Date;
}

async function withPersistence<T>(work: () => Promise<T>): Promise<T> {
  try {
    return await work();
  } catch (error) {
    if (error instanceof HttpError) {
      throw error;
    }
    throw httpErrors.serviceUnavailable(PERSISTENCE_UNAVAILABLE_DETAIL, {
      cause: toPersistenceError(error),
    });
  }
}

function toCreateData(input: AuditRecordInput): Prisma.EventoAuditoriaUncheckedCreateInput {
  const before = enforceAuditJsonSize(sanitizeAuditPayload(input.resourceType, input.before));
  const after = enforceAuditJsonSize(sanitizeAuditPayload(input.resourceType, input.after));

  return {
    publicId: createUuidV7(),
    actorUserId: input.actorUserId ?? null,
    companyId: input.companyId ?? null,
    action: input.action,
    resourceType: input.resourceType,
    resourcePublicId: input.resourcePublicId ?? null,
    ...(before === null ? {} : { beforeJson: before as Prisma.InputJsonValue }),
    ...(after === null ? {} : { afterJson: after as Prisma.InputJsonValue }),
    requestId: input.requestId.slice(0, 64),
    occurredAt: input.occurredAt ?? new Date(),
  };
}

/** Writes an audit event inside an open transaction. Failure rolls back the business change. */
export async function recordInTransaction(
  tx: TxClient,
  input: AuditRecordInput,
): Promise<{ publicId: string }> {
  const created = await tx.eventoAuditoria.create({ data: toCreateData(input) });
  return { publicId: created.publicId };
}

/**
 * Best-effort security/denial event outside the rejected transaction so it survives rollback.
 * Persistence failures are swallowed after logging to the caller.
 */
export async function recordSecurityEvent(
  prisma: PrismaClient,
  input: AuditRecordInput,
): Promise<void> {
  try {
    await withPersistence(() => prisma.eventoAuditoria.create({ data: toCreateData(input) }));
  } catch {
    // Security audit must not break the HTTP response path.
  }
}

export interface AuditQueryFilters {
  page: number;
  pageSize: number;
  from?: Date | undefined;
  to?: Date | undefined;
  actorPublicId?: string | undefined;
  action?: string | undefined;
  resourceType?: string | undefined;
  resourcePublicId?: string | undefined;
  /** Required when companyScope is `company`. */
  companyId: bigint | null;
  /** `all` = technical admin (no company filter). `company` = only that company. */
  companyScope: 'all' | 'company';
}

export interface AuditEventDto {
  id: string;
  action: string;
  resourceType: string;
  resourceId: string | null;
  actorId: string | null;
  companyId: string | null;
  before: unknown;
  after: unknown;
  requestId: string;
  occurredAt: string;
}

export async function queryAuditEvents(
  prisma: PrismaClient,
  filters: AuditQueryFilters,
): Promise<{ items: AuditEventDto[]; total: number }> {
  return withPersistence(async () => {
    const where: Prisma.EventoAuditoriaWhereInput = {};

    if (filters.companyScope === 'company') {
      where.companyId = filters.companyId!;
    }

    if (filters.from !== undefined || filters.to !== undefined) {
      where.occurredAt = {
        ...(filters.from !== undefined ? { gte: filters.from } : {}),
        ...(filters.to !== undefined ? { lte: filters.to } : {}),
      };
    }
    if (filters.action !== undefined) {
      where.action = filters.action;
    }
    if (filters.resourceType !== undefined) {
      where.resourceType = filters.resourceType;
    }
    if (filters.resourcePublicId !== undefined) {
      where.resourcePublicId = filters.resourcePublicId;
    }
    if (filters.actorPublicId !== undefined) {
      where.actor = { publicId: filters.actorPublicId };
    }

    const [total, rows] = await Promise.all([
      prisma.eventoAuditoria.count({ where }),
      prisma.eventoAuditoria.findMany({
        where,
        include: {
          actor: { select: { publicId: true } },
          company: { select: { publicId: true } },
        },
        orderBy: [{ occurredAt: 'desc' }, { id: 'desc' }],
        skip: (filters.page - 1) * filters.pageSize,
        take: filters.pageSize,
      }),
    ]);

    return {
      total,
      items: rows.map((row) => ({
        id: row.publicId,
        action: row.action,
        resourceType: row.resourceType,
        resourceId: row.resourcePublicId,
        actorId: row.actor?.publicId ?? null,
        companyId: row.company?.publicId ?? null,
        before: row.beforeJson,
        after: row.afterJson,
        requestId: row.requestId,
        occurredAt: row.occurredAt.toISOString(),
      })),
    };
  });
}
