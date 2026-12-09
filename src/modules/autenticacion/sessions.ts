import type { PrismaClient } from '../../generated/prisma/client.js';
import type { Clock } from './clock.js';
import { createSessionToken, hashSessionToken } from './tokens.js';
import type { SessionRevocationReason } from './types.js';

export interface SessionPolicy {
  readonly idleMs: number;
  readonly absoluteMs: number;
  readonly activityWriteIntervalMs: number;
}

export interface SessionRow {
  id: bigint;
  userId: bigint;
  tokenHash: string;
  createdAt: Date;
  lastActivityAt: Date;
  expiresAt: Date;
  revokedAt: Date | null;
  revocationReason: string | null;
}

export function isIdleExpired(lastActivityAt: Date, now: Date, policy: SessionPolicy): boolean {
  return now.getTime() >= lastActivityAt.getTime() + policy.idleMs + policy.activityWriteIntervalMs;
}

export function isAbsolutelyExpired(expiresAt: Date, now: Date): boolean {
  return now.getTime() >= expiresAt.getTime();
}

export function isSessionTemporallyValid(
  session: Pick<SessionRow, 'lastActivityAt' | 'expiresAt' | 'revokedAt'>,
  now: Date,
  policy: SessionPolicy,
): boolean {
  if (session.revokedAt !== null) {
    return false;
  }
  if (isAbsolutelyExpired(session.expiresAt, now)) {
    return false;
  }
  if (isIdleExpired(session.lastActivityAt, now, policy)) {
    return false;
  }
  return true;
}

export function credentialsInvalidateSession(
  sessionCreatedAt: Date,
  credentialsUpdatedAt: Date | null,
): boolean {
  if (credentialsUpdatedAt === null) {
    return false;
  }
  return sessionCreatedAt.getTime() < credentialsUpdatedAt.getTime();
}

export async function createSessionRecord(
  prisma: PrismaClient | Parameters<Parameters<PrismaClient['$transaction']>[0]>[0],
  userId: bigint,
  now: Date,
  policy: SessionPolicy,
): Promise<{ token: string; session: SessionRow }> {
  const token = createSessionToken();
  const tokenHash = hashSessionToken(token);
  const expiresAt = new Date(now.getTime() + policy.absoluteMs);
  const session = await prisma.sesion.create({
    data: {
      userId,
      tokenHash,
      createdAt: now,
      lastActivityAt: now,
      expiresAt,
    },
  });
  return { token, session };
}

export async function findSessionByTokenHash(
  prisma: PrismaClient,
  tokenHash: string,
): Promise<SessionRow | null> {
  return prisma.sesion.findUnique({ where: { tokenHash } });
}

/**
 * Conditionally bumps lastActivityAt. Never clears revocation or extends
 * absolute expiry. Concurrent writers cannot move activity backwards.
 */
export async function touchSessionActivity(
  prisma: PrismaClient,
  session: SessionRow,
  now: Date,
  policy: SessionPolicy,
): Promise<'updated' | 'skipped' | 'invalid'> {
  if (!isSessionTemporallyValid(session, now, policy)) {
    return 'invalid';
  }

  if (now.getTime() - session.lastActivityAt.getTime() < policy.activityWriteIntervalMs) {
    return 'skipped';
  }

  const intervalAgo = new Date(now.getTime() - policy.activityWriteIntervalMs);
  const idleCutoff = new Date(now.getTime() - policy.idleMs - policy.activityWriteIntervalMs);

  const result = await prisma.sesion.updateMany({
    where: {
      id: session.id,
      revokedAt: null,
      expiresAt: { gt: now },
      lastActivityAt: {
        lte: intervalAgo,
        gt: idleCutoff,
        lt: now,
      },
    },
    data: { lastActivityAt: now },
  });

  if (result.count === 1) {
    return 'updated';
  }

  const fresh = await prisma.sesion.findUnique({ where: { id: session.id } });
  if (fresh === null || !isSessionTemporallyValid(fresh, now, policy)) {
    return 'invalid';
  }

  // Another request already refreshed activity, or the write interval still applies.
  return 'skipped';
}

export async function revokeSession(
  prisma: PrismaClient | Parameters<Parameters<PrismaClient['$transaction']>[0]>[0],
  sessionId: bigint,
  now: Date,
  reason: SessionRevocationReason,
): Promise<number> {
  const result = await prisma.sesion.updateMany({
    where: { id: sessionId, revokedAt: null },
    data: { revokedAt: now, revocationReason: reason },
  });
  return result.count;
}

export async function revokeAllUserSessions(
  prisma: PrismaClient | Parameters<Parameters<PrismaClient['$transaction']>[0]>[0],
  userId: bigint,
  now: Date,
  reason: SessionRevocationReason,
): Promise<number> {
  const result = await prisma.sesion.updateMany({
    where: { userId, revokedAt: null },
    data: { revokedAt: now, revocationReason: reason },
  });
  return result.count;
}

export type { Clock };
