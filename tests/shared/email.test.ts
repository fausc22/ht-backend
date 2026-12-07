import { describe, expect, it } from 'vitest';
import { normalizeEmail } from '../../src/shared/email.js';

describe('normalizeEmail', () => {
  it('trims and lowercases', () => {
    expect(normalizeEmail('  Admin@Example.COM ')).toBe('admin@example.com');
  });

  it('rejects empty and oversized values', () => {
    expect(() => normalizeEmail('   ')).toThrow(/empty/);
    expect(() => normalizeEmail(`${'a'.repeat(250)}@example.com`)).toThrow(/254/);
    expect(() => normalizeEmail('sin-arroba')).toThrow(/@/);
  });
});
