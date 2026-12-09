import { describe, expect, it } from 'vitest';
import {
  isAbsolutelyExpired,
  isIdleExpired,
  isSessionTemporallyValid,
} from '../../src/modules/autenticacion/sessions.js';

const policy = {
  idleMs: 3_600_000,
  absoluteMs: 43_200_000,
  activityWriteIntervalMs: 300_000,
};

describe('session idle semantics', () => {
  const createdAt = new Date('2026-12-07T12:00:00.000Z');
  const lastActivityAt = new Date('2026-12-07T12:00:00.000Z');
  const expiresAt = new Date(createdAt.getTime() + policy.absoluteMs);

  it('stays valid until idle + write interval', () => {
    const justBefore = new Date(
      lastActivityAt.getTime() + policy.idleMs + policy.activityWriteIntervalMs - 1,
    );
    expect(isIdleExpired(lastActivityAt, justBefore, policy)).toBe(false);
    expect(
      isSessionTemporallyValid({ lastActivityAt, expiresAt, revokedAt: null }, justBefore, policy),
    ).toBe(true);
  });

  it('expires at idle + write interval', () => {
    const atBoundary = new Date(
      lastActivityAt.getTime() + policy.idleMs + policy.activityWriteIntervalMs,
    );
    expect(isIdleExpired(lastActivityAt, atBoundary, policy)).toBe(true);
  });

  it('absolute expiry ignores the idle margin', () => {
    const recentActivity = new Date(expiresAt.getTime() - 60_000);
    expect(isAbsolutelyExpired(expiresAt, expiresAt)).toBe(true);
    expect(
      isSessionTemporallyValid(
        { lastActivityAt: recentActivity, expiresAt, revokedAt: null },
        expiresAt,
        policy,
      ),
    ).toBe(false);
  });
});
