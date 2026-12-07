import { describe, expect, it, vi } from 'vitest';
import {
  DATABASE_PROBE_TIMEOUT_MS,
  createDatabase,
  withTimeout,
} from '../../src/infrastructure/database/client.js';
import { PersistenceError, toPersistenceError } from '../../src/infrastructure/database/errors.js';
import { requirePersistence } from '../../src/core/http/require-persistence.js';
import { HttpError } from '../../src/core/errors/http-error.js';
import type { NextFunction, Request, Response } from 'express';

describe('createDatabase', () => {
  it('builds a handle from a valid URL without opening a remote connection eagerly', async () => {
    const database = createDatabase(
      'mysql://erp_ht_local:not-a-real-secret@127.0.0.1:3307/erp_ht_dev',
    );

    expect(database.prisma).toBeDefined();
    expect(typeof database.probe).toBe('function');
    expect(typeof database.disconnect).toBe('function');
    await database.disconnect();
  });
});

describe('withTimeout', () => {
  it('rejects with PersistenceError when the operation exceeds the budget', async () => {
    const pending = new Promise<void>(() => undefined);

    await expect(withTimeout(pending, 20)).rejects.toMatchObject({
      name: 'PersistenceError',
      code: 'timeout',
    });
  });
});

describe('toPersistenceError', () => {
  it('maps timeout-looking messages without echoing secrets', () => {
    const error = toPersistenceError(
      new Error('connect ETIMEDOUT mysql://user:hunter2@127.0.0.1:3307/erp_ht_dev'),
    );
    expect(error).toBeInstanceOf(PersistenceError);
    expect(error.code).toBe('timeout');
    expect(error.message).not.toMatch(/hunter2|mysql:\/\//);
  });
});

describe('PersistenceError', () => {
  it('keeps a stable code for timeouts', () => {
    const error = new PersistenceError('timeout', 'Database connectivity timed out.');
    expect(error.code).toBe('timeout');
    expect(error.message).not.toMatch(/mysql:\/\/|password|3307/);
  });
});

describe('requirePersistence', () => {
  it('answers 503 when there is no probe', async () => {
    const middleware = requirePersistence();
    const next = vi.fn() as unknown as NextFunction;

    middleware({} as Request, {} as Response, next);
    await vi.waitFor(() => expect(next).toHaveBeenCalled());

    const error = (next as ReturnType<typeof vi.fn>).mock.calls[0]?.[0] as HttpError;
    expect(error).toBeInstanceOf(HttpError);
    expect(error.status).toBe(503);
    expect(error.detail).not.toMatch(/mysql:\/\/|password|host|port/i);
  });

  it('passes through when the probe succeeds', async () => {
    const middleware = requirePersistence(async () => undefined);
    const next = vi.fn() as unknown as NextFunction;

    middleware({} as Request, {} as Response, next);
    await vi.waitFor(() => expect(next).toHaveBeenCalledWith());
  });

  it('maps a failed probe to service unavailable without leaking details', async () => {
    const middleware = requirePersistence(async () => {
      throw new PersistenceError('unavailable', 'Database is unavailable.');
    });
    const next = vi.fn() as unknown as NextFunction;

    middleware({} as Request, {} as Response, next);
    await vi.waitFor(() => expect(next).toHaveBeenCalled());

    const error = (next as ReturnType<typeof vi.fn>).mock.calls[0]?.[0] as HttpError;
    expect(error.status).toBe(503);
    expect(JSON.stringify(error)).not.toMatch(/mysql:\/\/|secret|127\.0\.0\.1/);
  });
});

describe('probe timeout constant', () => {
  it('keeps the readiness budget short', () => {
    expect(DATABASE_PROBE_TIMEOUT_MS).toBe(2_000);
  });
});
