import { describe, expect, it } from 'vitest';
import {
  ARGON2_POLICY,
  hashPassword,
  needsRehash,
  verifyPassword,
} from '../../src/modules/autenticacion/credentials.js';
import { hash } from '@node-rs/argon2';

describe('credentials', () => {
  it('hashes and verifies with Argon2id policy parameters', async () => {
    const password = 'una contraseña suficientemente larga';
    const hashed = await hashPassword(password);

    expect(hashed.startsWith('$argon2id$')).toBe(true);
    expect(hashed).toContain(`m=${ARGON2_POLICY.memoryCost}`);
    expect(hashed).toContain(`t=${ARGON2_POLICY.timeCost}`);
    expect(await verifyPassword(hashed, password)).toBe(true);
    expect(await verifyPassword(hashed, `${password}!`)).toBe(false);
    expect(needsRehash(hashed)).toBe(false);
  });

  it('detects weaker parameters as needing rehash', async () => {
    const weak = await hash('una contraseña suficientemente larga', {
      algorithm: 2,
      memoryCost: 19_456,
      timeCost: 2,
      parallelism: 1,
      outputLen: 32,
    });
    expect(needsRehash(weak)).toBe(true);
  });
});
