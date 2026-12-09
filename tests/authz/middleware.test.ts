import type { Express } from 'express';
import request from 'supertest';
import { describe, expect, it, vi } from 'vitest';
import type { AuthenticatedIdentity } from '../../src/modules/autenticacion/types.js';
import {
  createRequireEmpresaContext,
  createRequirePermission,
  createRequireTechnicalAdmin,
} from '../../src/modules/autorizacion/middleware.js';
import type { CompanyContext } from '../../src/modules/autorizacion/types.js';
import { createProbeApp } from '../helpers/probe-app.js';

const identity: AuthenticatedIdentity = {
  userId: 11n,
  publicId: '019a0000-0000-7000-8000-000000000011',
  email: 'user@example.com',
  firstName: 'A',
  lastName: 'B',
  technicalAdmin: false,
  mustChangePassword: false,
  sessionId: 1n,
  sessionToken: 'token',
};

function companyContext(overrides: Partial<CompanyContext> = {}): CompanyContext {
  return {
    userId: identity.userId,
    companyId: 21n,
    membershipId: 31n,
    companyPublicId: '019a0000-0000-7000-8000-000000000021',
    membershipPublicId: '019a0000-0000-7000-8000-000000000031',
    companyCode: 'HT',
    companyName: 'HT Semillas',
    permissions: new Set(['empresas.consultar']),
    technicalAdmin: false,
    ...overrides,
  };
}

function mountProbe(options: {
  withAuth?: boolean;
  prisma?: {
    $queryRaw?: ReturnType<typeof vi.fn>;
    administradorTecnico?: { findUnique: ReturnType<typeof vi.fn> };
  };
  context?: CompanyContext;
}): Express {
  return createProbeApp((app) => {
    if (options.withAuth !== false) {
      app.use((req, _res, next) => {
        req.auth = identity;
        next();
      });
    }

    const seededContext = options.context;
    if (seededContext !== undefined) {
      app.use((req, _res, next) => {
        req.companyContext = seededContext;
        next();
      });
    }

    const prisma = (options.prisma ?? {}) as never;

    app.get('/probe/context', createRequireEmpresaContext(prisma), (req, res) => {
      res.json({
        companyPublicId: req.companyContext?.companyPublicId,
        permissions: [...(req.companyContext?.permissions ?? [])],
      });
    });

    app.get(
      '/probe/permission',
      (req, _res, next) => {
        if (req.companyContext === undefined) {
          req.companyContext = companyContext();
        }
        next();
      },
      createRequirePermission('usuarios.administrar'),
      (_req, res) => {
        res.json({ ok: true });
      },
    );

    app.get('/probe/technical', createRequireTechnicalAdmin(prisma), (_req, res) => {
      res.json({ ok: true });
    });
  });
}

describe('authorization middleware', () => {
  it('rejects missing or invalid X-Empresa-Id with 422', async () => {
    const app = mountProbe({
      prisma: { $queryRaw: vi.fn() },
    });

    const missing = await request(app).get('/probe/context');
    expect(missing.status).toBe(422);

    const invalid = await request(app).get('/probe/context').set('X-Empresa-Id', 'not-a-uuid');
    expect(invalid.status).toBe(422);
  });

  it('denies by default when the required permission is absent', async () => {
    const app = mountProbe({
      context: companyContext({ permissions: new Set(['empresas.consultar']) }),
    });
    const response = await request(app).get('/probe/permission');
    expect(response.status).toBe(403);
    expect(response.body.detail).toBe('Permission denied.');
  });

  it('allows when the required permission is present', async () => {
    const app = mountProbe({
      context: companyContext({
        permissions: new Set(['usuarios.administrar', 'empresas.consultar']),
      }),
    });
    const response = await request(app).get('/probe/permission');
    expect(response.status).toBe(200);
    expect(response.body.ok).toBe(true);
  });

  it('requires technical admin without fabricating company permissions', async () => {
    const findUnique = vi.fn().mockResolvedValue(null);
    const app = mountProbe({
      prisma: { administradorTecnico: { findUnique } },
    });
    const denied = await request(app).get('/probe/technical');
    expect(denied.status).toBe(403);

    findUnique.mockResolvedValue({ userId: identity.userId });
    const allowed = await request(app).get('/probe/technical');
    expect(allowed.status).toBe(200);
  });
});
