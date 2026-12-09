import { describe, expect, it } from 'vitest';
import { HashQueue } from '../../src/modules/autenticacion/hash-queue.js';
import { HttpError } from '../../src/core/errors/http-error.js';

describe('hash queue', () => {
  it('rejects when the waiting queue is saturated', async () => {
    const queue = new HashQueue(1, 1, 5_000, () => new Date());
    let release!: () => void;
    const gate = new Promise<void>((resolve) => {
      release = resolve;
    });

    const first = queue.run(async () => {
      await gate;
      return 'one';
    });

    const second = queue.run(async () => 'two');

    await expect(queue.run(async () => 'three')).rejects.toMatchObject({
      code: 'too_many_requests',
    } satisfies Partial<HttpError>);

    release();
    await expect(first).resolves.toBe('one');
    await expect(second).resolves.toBe('two');
  });
});
