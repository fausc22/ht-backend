import { randomBytes } from 'node:crypto';

/**
 * Generates an RFC 9562 UUIDv7 string (time-ordered, random).
 * Application-owned: MySQL `UUID()` is not version 7.
 */
export function createUuidV7(nowMs: number = Date.now()): string {
  if (!Number.isFinite(nowMs) || nowMs < 0 || nowMs > 2 ** 48 - 1) {
    throw new RangeError('createUuidV7: timestamp must fit in 48 bits');
  }

  const bytes = randomBytes(16);
  let ms = BigInt(Math.trunc(nowMs));

  for (let i = 5; i >= 0; i -= 1) {
    bytes[i] = Number(ms & 0xffn);
    ms >>= 8n;
  }

  bytes[6] = (bytes[6]! & 0x0f) | 0x70;
  bytes[8] = (bytes[8]! & 0x3f) | 0x80;

  const hex = Buffer.from(bytes).toString('hex');
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}
