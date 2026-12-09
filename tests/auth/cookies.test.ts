import { describe, expect, it } from 'vitest';
import {
  SESSION_COOKIE_NAME_INSECURE,
  SESSION_COOKIE_NAME_SECURE,
  sessionCookiePolicy,
} from '../../src/modules/autenticacion/cookies.js';

describe('session cookies', () => {
  it('uses __Host- only when Secure is enabled', () => {
    expect(sessionCookiePolicy(true)).toEqual({
      secure: true,
      name: SESSION_COOKIE_NAME_SECURE,
    });
    expect(sessionCookiePolicy(false)).toEqual({
      secure: false,
      name: SESSION_COOKIE_NAME_INSECURE,
    });
  });
});
