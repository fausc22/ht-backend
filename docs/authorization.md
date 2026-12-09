# Autorización RBAC y aislamiento multiempresa

Fase 0.7.4. Contrato OpenAPI `0.4.0`. Complementa [auth.md](auth.md). No habilita producción ni módulos comerciales.

## Contexto empresarial

- Cabecera `X-Empresa-Id` con el UUID público de la empresa.
- No se guarda en la sesión: cada pestaña puede enviar una empresa distinta con la misma cookie.
- El servidor resuelve empresa activa, membresía activa y permisos efectivos. El cliente no autoriza.

Errores:

- Cabecera ausente o UUID inválido → 422.
- Empresa inexistente, inactiva, sin membresía o membresía inactiva → 403 genérico.
- Fallo de persistencia → 503 (nunca concede acceso).

## Resolución RBAC

Usuario activo → membresía activa → roles activos de esa empresa → unión de permisos del catálogo Core.

Sin permisos negativos, individuales, jerarquías ni ABAC. Sin caché entre requests. Memoización solo dentro de la solicitud (`request.companyContext`). Códigos en MySQL fuera del catálogo activo se ignoran al resolver.

## Catálogo Core

| Código                                            | Uso                                |
| ------------------------------------------------- | ---------------------------------- |
| `empresas.consultar`                              | Lectura de la empresa del contexto |
| `usuarios.consultar` / `usuarios.administrar`     | Usuarios de la empresa             |
| `membresias.consultar` / `membresias.administrar` | Membresías                         |
| `roles.consultar` / `roles.administrar`           | Roles                              |
| `permisos.consultar`                              | Catálogo visible                   |
| `auditoria.consultar`                             | Lectura futura (0.7.5)             |

Lo global no es un permiso asignable: es la fila de `administradores_tecnicos`.

Sincronización explícita (no al arrancar):

```bash
npm run authz:sync-permissions
```

Solo `127.0.0.1:3307/erp_ht_dev`. Upsert por `codigo`; no borra filas ni `rol_permisos`.

## Middleware

Orden típico de una mutación futura: `requireAuth` → Origin/CSRF → `requireEmpresaContext` → `requirePermission(...)`.

`requireTechnicalAdmin` va después de `requireAuth` y no fabrica contexto empresarial ni permisos comerciales.

## Endpoints

- `GET /api/v1/auth/empresas` — empresas activas con membresía activa.
- `GET /api/v1/auth/contexto` — empresa autorizada y permisos efectivos.

DTO con UUID públicos. `Cache-Control: no-store`.

## Aislamiento

Los servicios futuros reciben `CompanyContext` y filtran por `companyId` interno ya verificado. MySQL no ofrece RLS. Las FK compuestas del Core se preservan. `reloadCompanyContext` está disponible para revalidar antes de confirmar operaciones sensibles.

## Contrato frontend (posterior)

1. Tras el login, llamar `GET /auth/empresas`.
2. Enviar `X-Empresa-Id` en cada request empresarial.
3. Usar `GET /auth/contexto` para pintar permisos de la pestaña.
4. Mantener CSRF y `credentials: 'include'` como en 0.7.3.

## Limitaciones

ABM y auditoría en [administration.md](administration.md). Sin módulos comerciales ni MFA. No habilita producción.
