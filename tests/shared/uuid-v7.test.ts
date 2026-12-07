import { describe, expect, it } from 'vitest';
import { createUuidV7 } from '../../src/shared/uuid-v7.js';

describe('createUuidV7', () => {
  it('returns a version-7 UUID string', () => {
    const value = createUuidV7(1_704_067_200_000);
    expect(value).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-7[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
  });

  it('is ordered by timestamp for distinct milliseconds', () => {
    const earlier = createUuidV7(1_000);
    const later = createUuidV7(2_000);
    expect(earlier < later).toBe(true);
  });

  it('rejects an out-of-range timestamp', () => {
    expect(() => createUuidV7(-1)).toThrow(RangeError);
  });
});
