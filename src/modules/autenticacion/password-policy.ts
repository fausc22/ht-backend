import { isDeniedPassword } from './password-denylist.js';

export const PASSWORD_MIN_CODE_POINTS = 15;
export const PASSWORD_MAX_CODE_POINTS = 128;

export type PasswordPolicyFailure =
  'too_short' | 'too_long' | 'control_character' | 'common_password';

export interface PasswordPolicyResult {
  ok: true;
}

export interface PasswordPolicyError {
  ok: false;
  reason: PasswordPolicyFailure;
  message: string;
}

/**
 * Validates a password that will be hashed. The value is never trimmed,
 * lowercased or otherwise transformed before hashing.
 */
export function evaluatePasswordPolicy(
  password: string,
): PasswordPolicyResult | PasswordPolicyError {
  const codePoints = [...password];
  if (codePoints.length < PASSWORD_MIN_CODE_POINTS) {
    return {
      ok: false,
      reason: 'too_short',
      message: `Password must be at least ${PASSWORD_MIN_CODE_POINTS} characters.`,
    };
  }

  if (codePoints.length > PASSWORD_MAX_CODE_POINTS) {
    return {
      ok: false,
      reason: 'too_long',
      message: `Password must be at most ${PASSWORD_MAX_CODE_POINTS} characters.`,
    };
  }

  for (const char of codePoints) {
    const code = char.codePointAt(0) ?? 0;
    if (code <= 0x1f || code === 0x7f) {
      return {
        ok: false,
        reason: 'control_character',
        message: 'Password must not contain control characters.',
      };
    }
  }

  if (isDeniedPassword(password)) {
    return {
      ok: false,
      reason: 'common_password',
      message: 'Password is too common.',
    };
  }

  return { ok: true };
}
