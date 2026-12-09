import { hash, parseOptions, verify } from '@node-rs/argon2';
import { randomBytes } from 'node:crypto';

/** Numeric value of `@node-rs/argon2` `Algorithm.Argon2id` (const enum is not importable under verbatimModuleSyntax). */
export const ARGON2ID_ALGORITHM = 2;

/**
 * Measured locally on 2026-12-07 (Apple Silicon): median ~54 ms for 20 sequential
 * hashes. Floor OWASP (m=19456,t=2) was ~8 ms; raised to 64 MiB / t=3 so the
 * median stays in the 50–300 ms band without dropping below the OWASP floor.
 */
export const ARGON2_POLICY = {
  algorithm: ARGON2ID_ALGORITHM,
  memoryCost: 65_536,
  timeCost: 3,
  parallelism: 1,
  outputLen: 32,
} as const;

export type HashRunner = <T>(work: () => Promise<T>) => Promise<T>;

const directRunner: HashRunner = async (work) => work();

export async function hashPassword(
  password: string,
  run: HashRunner = directRunner,
): Promise<string> {
  return run(() => hash(password, { ...ARGON2_POLICY }));
}

export async function verifyPassword(
  passwordHash: string,
  password: string,
  run: HashRunner = directRunner,
): Promise<boolean> {
  return run(() => verify(passwordHash, password));
}

export function needsRehash(passwordHash: string): boolean {
  try {
    const parsed = parseOptions(passwordHash);
    if (parsed.algorithm !== ARGON2ID_ALGORITHM) {
      return true;
    }
    if (parsed.memoryCost < ARGON2_POLICY.memoryCost) {
      return true;
    }
    if (parsed.timeCost < ARGON2_POLICY.timeCost) {
      return true;
    }
    if (parsed.parallelism < ARGON2_POLICY.parallelism) {
      return true;
    }
    if (parsed.outputLen < ARGON2_POLICY.outputLen) {
      return true;
    }
    return false;
  } catch {
    return true;
  }
}

/** Dummy PHC used to equalize login timing when the user is missing. */
export async function createDummyPasswordHash(): Promise<string> {
  return hashPassword(randomBytes(32).toString('base64url'));
}
