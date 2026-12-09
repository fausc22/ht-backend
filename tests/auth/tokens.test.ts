import { describe, expect, it } from 'vitest';
import {
  createSessionToken,
  hashSessionToken,
  isSessionTokenFormat,
} from '../../src/modules/autenticacion/tokens.js';

describe('session tokens', () => {
  it('creates opaque base64url tokens and stores only their hash', () => {
    const token = createSessionToken();
    expect(isSessionTokenFormat(token)).toBe(true);
    expect(hashSessionToken(token)).toMatch(/^[a-f0-9]{64}$/);
    expect(hashSessionToken(token)).not.toBe(token);
  });
});
