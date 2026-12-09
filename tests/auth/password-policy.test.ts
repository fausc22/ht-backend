import { describe, expect, it } from 'vitest';
import { evaluatePasswordPolicy } from '../../src/modules/autenticacion/password-policy.js';

describe('password policy', () => {
  it('accepts a long unicode password with spaces', () => {
    expect(evaluatePasswordPolicy('contraseña segura 🌱🌱')).toEqual({ ok: true });
  });

  it('rejects short passwords', () => {
    const result = evaluatePasswordPolicy('corto-corto');
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.reason).toBe('too_short');
    }
  });

  it('rejects passwords above 128 code points without truncating', () => {
    const password = 'á'.repeat(129);
    const result = evaluatePasswordPolicy(password);
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.reason).toBe('too_long');
    }
  });

  it('rejects control characters and common passwords', () => {
    expect(evaluatePasswordPolicy('password\u0000padded!!')).toMatchObject({
      ok: false,
      reason: 'control_character',
    });
    expect(evaluatePasswordPolicy('PasswordPassword')).toMatchObject({
      ok: false,
      reason: 'common_password',
    });
  });

  it('does not trim before evaluation', () => {
    const withSpaces = `  ${'a'.repeat(15)}  `;
    expect(evaluatePasswordPolicy(withSpaces)).toEqual({ ok: true });
  });
});
