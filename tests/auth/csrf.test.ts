import { describe, expect, it } from 'vitest';
import { deriveCsrfToken, verifyCsrfToken } from '../../src/modules/autenticacion/csrf.js';
import { createSessionToken } from '../../src/modules/autenticacion/tokens.js';

describe('CSRF HMAC', () => {
  const secret = 'unit-test-csrf-secret-value-32chars!!';
  const previous = 'previous-csrf-secret-value-32chars!!';

  it('derives a stable token for the same session', () => {
    const sessionToken = createSessionToken();
    const first = deriveCsrfToken(sessionToken, secret);
    const second = deriveCsrfToken(sessionToken, secret);
    expect(first).toBe(second);
    expect(verifyCsrfToken(sessionToken, first, { current: secret })).toBe(true);
  });

  it('accepts the previous secret only for verification', () => {
    const sessionToken = createSessionToken();
    const oldToken = deriveCsrfToken(sessionToken, previous);
    expect(verifyCsrfToken(sessionToken, oldToken, { current: secret, previous })).toBe(true);
    expect(deriveCsrfToken(sessionToken, secret)).not.toBe(oldToken);
  });

  it('rejects a token from another session', () => {
    const a = createSessionToken();
    const b = createSessionToken();
    const token = deriveCsrfToken(a, secret);
    expect(verifyCsrfToken(b, token, { current: secret })).toBe(false);
  });
});
