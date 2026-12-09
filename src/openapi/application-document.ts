import { createOpenApiDocument } from '../core/openapi/document.js';
import { authOpenApiSchemas, registerAuthOpenApi } from '../modules/autenticacion/openapi.js';
import { auditoriaOpenApiSchemas, registerAuditoriaOpenApi } from '../modules/auditoria/openapi.js';
import { authzOpenApiSchemas, registerAuthzOpenApi } from '../modules/autorizacion/openapi.js';
import { empresasOpenApiSchemas, registerEmpresasOpenApi } from '../modules/empresas/openapi.js';
import {
  membresiasOpenApiSchemas,
  registerMembresiasOpenApi,
} from '../modules/membresias/openapi.js';
import { registerRolesOpenApi, rolesOpenApiSchemas } from '../modules/roles/openapi.js';
import { registerUsuariosOpenApi, usuariosOpenApiSchemas } from '../modules/usuarios/openapi.js';

/**
 * Full published contract. Lives outside `core/` so foundation layers do not
 * import feature modules.
 */
export function createApplicationOpenApiDocument() {
  return createOpenApiDocument({
    extraSchemas: [
      ...authOpenApiSchemas,
      ...authzOpenApiSchemas,
      ...empresasOpenApiSchemas,
      ...usuariosOpenApiSchemas,
      ...membresiasOpenApiSchemas,
      ...rolesOpenApiSchemas,
      ...auditoriaOpenApiSchemas,
    ],
    register: (registry) => {
      registerAuthOpenApi(registry);
      registerAuthzOpenApi(registry);
      registerEmpresasOpenApi(registry);
      registerUsuariosOpenApi(registry);
      registerMembresiasOpenApi(registry);
      registerRolesOpenApi(registry);
      registerAuditoriaOpenApi(registry);
    },
    extraTags: [
      { name: 'Authentication', description: 'Session login, logout and identity.' },
      {
        name: 'Authorization',
        description: 'Company context and effective RBAC permissions.',
      },
      { name: 'AdminCompanies', description: 'Global company administration.' },
      { name: 'AdminUsers', description: 'Global user administration.' },
      { name: 'AdminAudit', description: 'Global audit query for technical admins.' },
      { name: 'CoreMemberships', description: 'Company membership administration.' },
      { name: 'CoreRoles', description: 'Company role administration.' },
      { name: 'CorePermissions', description: 'Core permission catalog (read-only).' },
      { name: 'CoreAudit', description: 'Company-scoped audit query.' },
    ],
    extraDescription: [
      'Authentication uses opaque HttpOnly cookies and HMAC CSRF tokens. See docs/auth.md.',
      'Company authorization uses the `X-Empresa-Id` header with server-side membership checks. See docs/authorization.md.',
      'Core administration and append-only audit are documented in docs/administration.md.',
    ].join('\n\n'),
  });
}
