import { describe, expect, it } from 'vitest';
import { createApplicationOpenApiDocument } from '../../src/openapi/application-document.js';

const EXPECTED_ADMIN_OPERATIONS = [
  ['get', '/api/v1/admin/empresas'],
  ['post', '/api/v1/admin/empresas'],
  ['get', '/api/v1/admin/empresas/{id}'],
  ['patch', '/api/v1/admin/empresas/{id}'],
  ['post', '/api/v1/admin/empresas/{id}/activar'],
  ['post', '/api/v1/admin/empresas/{id}/desactivar'],
  ['post', '/api/v1/admin/empresas/{id}/administrador-inicial'],
  ['get', '/api/v1/admin/usuarios'],
  ['post', '/api/v1/admin/usuarios'],
  ['get', '/api/v1/admin/usuarios/{id}'],
  ['patch', '/api/v1/admin/usuarios/{id}'],
  ['post', '/api/v1/admin/usuarios/{id}/activar'],
  ['post', '/api/v1/admin/usuarios/{id}/desactivar'],
  ['post', '/api/v1/admin/usuarios/{id}/revocar-sesiones'],
  ['get', '/api/v1/admin/auditoria'],
] as const;

const EXPECTED_CORE_OPERATIONS = [
  ['get', '/api/v1/core/membresias'],
  ['post', '/api/v1/core/membresias'],
  ['get', '/api/v1/core/membresias/{id}'],
  ['post', '/api/v1/core/membresias/{id}/activar'],
  ['post', '/api/v1/core/membresias/{id}/desactivar'],
  ['put', '/api/v1/core/membresias/{id}/roles'],
  ['get', '/api/v1/core/roles'],
  ['post', '/api/v1/core/roles'],
  ['get', '/api/v1/core/roles/{id}'],
  ['patch', '/api/v1/core/roles/{id}'],
  ['post', '/api/v1/core/roles/{id}/activar'],
  ['post', '/api/v1/core/roles/{id}/desactivar'],
  ['put', '/api/v1/core/roles/{id}/permisos'],
  ['get', '/api/v1/core/permisos'],
  ['get', '/api/v1/core/auditoria'],
] as const;

describe('OpenAPI coverage of Express admin and core routes', () => {
  const doc = createApplicationOpenApiDocument();
  const paths = (doc.paths ?? {}) as Record<string, Record<string, Record<string, unknown>>>;

  it('publishes every /admin/* operation with SessionCookie security and without X-Empresa-Id', () => {
    for (const [method, route] of EXPECTED_ADMIN_OPERATIONS) {
      const op = paths[route]?.[method];
      expect(op, `${method.toUpperCase()} ${route}`).toBeDefined();
      expect(op?.security, `${method.toUpperCase()} ${route} security`).toEqual([
        { SessionCookie: [] },
      ]);
      const params = (op?.parameters as Array<Record<string, unknown>> | undefined) ?? [];
      const hasEmpresaHeader = params.some(
        (param) => param.$ref === '#/components/parameters/XEmpresaId',
      );
      expect(
        hasEmpresaHeader,
        `${method.toUpperCase()} ${route} must not require X-Empresa-Id`,
      ).toBe(false);
      const responses = op?.responses as Record<string, unknown> | undefined;
      expect(responses?.['401'], `${method.toUpperCase()} ${route} 401`).toBeDefined();
      expect(responses?.['403'], `${method.toUpperCase()} ${route} 403`).toBeDefined();
    }
  });

  it('publishes query parameters for /admin/empresas, /admin/usuarios and /admin/auditoria', () => {
    const paramNames = (route: string) => {
      const params = (paths[route]?.get?.parameters as Array<Record<string, unknown>>) ?? [];
      return params.map((param) =>
        typeof param.name === 'string' ? param.name : String(param.$ref ?? ''),
      );
    };

    expect(paramNames('/api/v1/admin/empresas')).toEqual(
      expect.arrayContaining([
        '#/components/parameters/Page',
        '#/components/parameters/PageSize',
        'q',
        'active',
      ]),
    );
    expect(paramNames('/api/v1/admin/usuarios')).toEqual(
      expect.arrayContaining([
        '#/components/parameters/Page',
        '#/components/parameters/PageSize',
        'q',
        'active',
      ]),
    );
    expect(paramNames('/api/v1/admin/auditoria')).toEqual(
      expect.arrayContaining([
        '#/components/parameters/Page',
        '#/components/parameters/PageSize',
        'from',
        'to',
        'actorId',
        'action',
        'resourceType',
        'resourceId',
      ]),
    );
  });

  it('publishes every /core/* operation with SessionCookie security and X-Empresa-Id parameter', () => {
    for (const [method, route] of EXPECTED_CORE_OPERATIONS) {
      const op = paths[route]?.[method];
      expect(op, `${method.toUpperCase()} ${route}`).toBeDefined();
      expect(op?.security, `${method.toUpperCase()} ${route} security`).toEqual([
        { SessionCookie: [] },
      ]);
      const params = (op?.parameters as Array<Record<string, unknown>> | undefined) ?? [];
      const hasEmpresaHeader = params.some(
        (param) => param.$ref === '#/components/parameters/XEmpresaId',
      );
      expect(hasEmpresaHeader, `${method.toUpperCase()} ${route} must require X-Empresa-Id`).toBe(
        true,
      );
    }
  });
});
