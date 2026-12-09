import { httpErrors } from '../../core/errors/http-error.js';
import type { Clock } from './clock.js';
import { systemClock } from './clock.js';

interface CounterEntry {
  count: number;
  windowStartedAtMs: number;
}

export interface AuthRateLimitConfig {
  readonly windowMs: number;
  readonly maxKeys: number;
  readonly ipMax: number;
  readonly emailFailureMax: number;
}

/**
 * In-memory login abuse controls. Counters reset on process restart and are not
 * shared across processes. Expired windows are purged on each check.
 */
export class AuthRateLimiter {
  private readonly ipCounters = new Map<string, CounterEntry>();
  private readonly emailFailureCounters = new Map<string, CounterEntry>();

  constructor(
    private readonly config: AuthRateLimitConfig,
    private readonly clock: Clock = systemClock,
  ) {}

  assertLoginAllowed(ip: string, email: string): void {
    this.purgeExpired(this.ipCounters);
    this.purgeExpired(this.emailFailureCounters);

    const now = this.clock().getTime();
    const ipEntry = this.readOrCreate(this.ipCounters, ip, now);
    if (ipEntry.count >= this.config.ipMax) {
      throw this.tooMany(ipEntry);
    }

    const emailEntry = this.emailFailureCounters.get(email);
    if (emailEntry && now - emailEntry.windowStartedAtMs < this.config.windowMs) {
      if (emailEntry.count >= this.config.emailFailureMax) {
        throw this.tooMany(emailEntry);
      }
    }
  }

  recordLoginAttempt(ip: string, email: string, success: boolean): void {
    this.purgeExpired(this.ipCounters);
    this.purgeExpired(this.emailFailureCounters);

    const now = this.clock().getTime();
    const ipEntry = this.readOrCreate(this.ipCounters, ip, now);
    ipEntry.count += 1;

    if (!success) {
      const emailEntry = this.readOrCreate(this.emailFailureCounters, email, now);
      emailEntry.count += 1;
    }
  }

  /** Test helper: number of live keys after purging expired windows. */
  size(): { ip: number; email: number } {
    this.purgeExpired(this.ipCounters);
    this.purgeExpired(this.emailFailureCounters);
    return { ip: this.ipCounters.size, email: this.emailFailureCounters.size };
  }

  private readOrCreate(map: Map<string, CounterEntry>, key: string, now: number): CounterEntry {
    const existing = map.get(key);
    if (existing && now - existing.windowStartedAtMs < this.config.windowMs) {
      return existing;
    }

    if (!map.has(key) && map.size >= this.config.maxKeys) {
      throw httpErrors.tooManyRequests('Too many authentication attempts. Try again later.', {
        headers: { 'Retry-After': String(Math.ceil(this.config.windowMs / 1000)) },
      });
    }

    const created: CounterEntry = { count: 0, windowStartedAtMs: now };
    map.set(key, created);
    return created;
  }

  private purgeExpired(map: Map<string, CounterEntry>): void {
    const now = this.clock().getTime();
    for (const [key, entry] of map) {
      if (now - entry.windowStartedAtMs >= this.config.windowMs) {
        map.delete(key);
      }
    }
  }

  private tooMany(entry: CounterEntry) {
    const elapsed = this.clock().getTime() - entry.windowStartedAtMs;
    const retryAfterSeconds = Math.max(1, Math.ceil((this.config.windowMs - elapsed) / 1000));
    return httpErrors.tooManyRequests('Too many authentication attempts. Try again later.', {
      headers: { 'Retry-After': String(retryAfterSeconds) },
    });
  }
}
