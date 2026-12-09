import { describe, expect, it } from 'vitest';
import { AuthRateLimiter } from '../../src/modules/autenticacion/auth-rate-limit.js';
import { HttpError } from '../../src/core/errors/http-error.js';

describe('auth rate limiter', () => {
  it('purges expired windows and enforces limits', () => {
    let now = 1_000;
    const limiter = new AuthRateLimiter(
      { windowMs: 1_000, maxKeys: 10, ipMax: 2, emailFailureMax: 2 },
      () => new Date(now),
    );

    limiter.assertLoginAllowed('1.1.1.1', 'a@example.com');
    limiter.recordLoginAttempt('1.1.1.1', 'a@example.com', false);
    limiter.recordLoginAttempt('1.1.1.1', 'a@example.com', false);

    expect(() => limiter.assertLoginAllowed('1.1.1.1', 'a@example.com')).toThrow(HttpError);

    now = 3_000;
    expect(limiter.size()).toEqual({ ip: 0, email: 0 });
    expect(() => limiter.assertLoginAllowed('1.1.1.1', 'a@example.com')).not.toThrow();
  });
});
