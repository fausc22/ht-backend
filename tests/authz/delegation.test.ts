import { describe, expect, it } from 'vitest';
import { HttpError } from '../../src/core/errors/http-error.js';
import {
  assertDelegationCeiling,
  isPermissionSubset,
} from '../../src/modules/autorizacion/index.js';

describe('delegation ceiling', () => {
  it('accepts a subset of the actor permissions', () => {
    const ceiling = new Set(['empresas.consultar', 'roles.consultar', 'roles.administrar']);
    expect(() =>
      assertDelegationCeiling(['empresas.consultar', 'roles.consultar'], ceiling),
    ).not.toThrow();
    expect(isPermissionSubset(['empresas.consultar'], ceiling)).toBe(true);
  });

  it('rejects codes outside the ceiling or outside the catalog', () => {
    const ceiling = new Set(['empresas.consultar']);
    expect(() => assertDelegationCeiling(['roles.administrar'], ceiling)).toThrow(HttpError);
    expect(() => assertDelegationCeiling(['ventas.consultar'], ceiling)).toThrow(HttpError);
    expect(isPermissionSubset(['roles.administrar'], ceiling)).toBe(false);
  });
});
