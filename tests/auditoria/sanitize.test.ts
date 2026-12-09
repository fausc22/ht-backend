import { describe, expect, it } from 'vitest';
import {
  enforceAuditJsonSize,
  sanitizeAuditPayload,
  AUDIT_JSON_MAX_CHARS,
} from '../../src/modules/auditoria/index.js';

describe('audit payload sanitization', () => {
  it('keeps allowlisted company fields and drops secrets', () => {
    const sanitized = sanitizeAuditPayload('usuario', {
      id: '019a0000-0000-7000-8000-000000000001',
      email: 'a@example.com',
      firstName: 'A',
      lastName: 'B',
      active: true,
      mustChangePassword: true,
      technicalAdmin: false,
      passwordHash: 'secret',
      password: 'also-secret',
      sessionToken: 'token',
    });

    expect(sanitized).toEqual({
      id: '019a0000-0000-7000-8000-000000000001',
      email: 'a@example.com',
      firstName: 'A',
      lastName: 'B',
      active: true,
      mustChangePassword: true,
      technicalAdmin: false,
    });
    expect(JSON.stringify(sanitized)).not.toMatch(/secret|token|hash/i);
  });

  it('truncates oversized JSON payloads', () => {
    const huge = { id: 'x', code: 'y', name: 'n'.repeat(AUDIT_JSON_MAX_CHARS) };
    const enforced = enforceAuditJsonSize(sanitizeAuditPayload('empresa', huge));
    expect(enforced).toMatchObject({ truncated: true });
  });
});
