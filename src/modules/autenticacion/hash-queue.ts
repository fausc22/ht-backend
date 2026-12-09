import { httpErrors } from '../../core/errors/http-error.js';
import type { Clock } from './clock.js';
import { systemClock } from './clock.js';
import type { HashRunner } from './credentials.js';

interface Waiter {
  readonly enqueueAtMs: number;
  readonly resolve: () => void;
  readonly reject: (error: Error) => void;
  timer: ReturnType<typeof setTimeout>;
}

/**
 * Bounds concurrent Argon2id work for HTTP handlers. The CLI must not use this
 * queue: interactive bootstrap can wait for hashing without competing with API
 * traffic.
 */
export class HashQueue {
  private active = 0;
  private readonly waiting: Waiter[] = [];

  constructor(
    private readonly concurrency: number,
    private readonly maxWaiting: number,
    private readonly timeoutMs: number,
    private readonly clock: Clock = systemClock,
  ) {}

  get stats(): { active: number; waiting: number } {
    return { active: this.active, waiting: this.waiting.length };
  }

  readonly run: HashRunner = async <T>(work: () => Promise<T>): Promise<T> => {
    await this.acquire();
    try {
      return await work();
    } finally {
      this.release();
    }
  };

  private acquire(): Promise<void> {
    if (this.active < this.concurrency) {
      this.active += 1;
      return Promise.resolve();
    }

    if (this.waiting.length >= this.maxWaiting) {
      return Promise.reject(
        httpErrors.tooManyRequests('Authentication is temporarily busy. Try again later.', {
          headers: { 'Retry-After': '2' },
        }),
      );
    }

    return new Promise<void>((resolve, reject) => {
      const waiter: Waiter = {
        enqueueAtMs: this.clock().getTime(),
        resolve: () => {
          clearTimeout(waiter.timer);
          this.active += 1;
          resolve();
        },
        reject: (error) => {
          clearTimeout(waiter.timer);
          reject(error);
        },
        timer: setTimeout(() => {
          const index = this.waiting.indexOf(waiter);
          if (index >= 0) {
            this.waiting.splice(index, 1);
          }
          reject(
            httpErrors.tooManyRequests('Authentication is temporarily busy. Try again later.', {
              headers: { 'Retry-After': '2' },
            }),
          );
        }, this.timeoutMs),
      };
      this.waiting.push(waiter);
    });
  }

  private release(): void {
    this.active = Math.max(0, this.active - 1);
    const next = this.waiting.shift();
    if (next) {
      next.resolve();
    }
  }
}
