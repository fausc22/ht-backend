# Modelo Core — identidad y RBAC multiempresa

Fase 0.7.2 (+ sesiones 0.7.3, autorización 0.7.4). Decisiones: [ADR-007](decisions/ADR-007-core-identidad-rbac.md), [ADR-008](decisions/ADR-008-autenticacion-sesiones.md), [ADR-009](decisions/ADR-009-autorizacion-rbac.md). Infraestructura: [persistence.md](persistence.md). Auth: [auth.md](auth.md). Autorización: [authorization.md](authorization.md).

## Alcance

Tablas reales de la primera migración (`20261207192254_core_identidad`):

| Tabla MySQL                | Modelo Prisma          | Responsabilidad                                     |
| -------------------------- | ---------------------- | --------------------------------------------------- |
| `empresas`                 | `Empresa`              | Organización que usa el ERP                         |
| `usuarios`                 | `Usuario`              | Identidad global                                    |
| `membresias`               | `Membresia`            | Vínculo usuario–empresa                             |
| `roles`                    | `Rol`                  | Rol configurable por empresa                        |
| `permisos`                 | `Permiso`              | Catálogo global de códigos de aplicación            |
| `membresia_roles`          | `MembresiaRol`         | Asignación de roles a una membresía                 |
| `rol_permisos`             | `RolPermiso`           | Permisos agrupados en un rol                        |
| `administradores_tecnicos` | `AdministradorTecnico` | Privilegio técnico global, sin permisos comerciales |

Diferidos: MFA, `TokenRecuperacion` (recuperación pública), entidades comerciales.

## Diagrama

```mermaid
erDiagram
  Usuario ||--o{ Membresia : pertenece
  Empresa ||--o{ Membresia : tiene
  Empresa ||--o{ Rol : define
  Membresia ||--o{ MembresiaRol : asigna
  Rol ||--o{ MembresiaRol : otorga
  Rol ||--o{ RolPermiso : agrupa
  Permiso ||--o{ RolPermiso : entra
  Usuario ||--o| AdministradorTecnico : alcanceGlobal
```

## Cardinalidades

- Usuario N:M Empresa vía una sola `Membresia` por par.
- Empresa 1:N Rol; Rol N:M Permiso.
- Membresía N:M Rol, siempre con el mismo `empresa_id`.
- Usuario 0..1 AdministradorTecnico.

## Diccionario (columnas físicas)

### empresas

| Columna          | Tipo              | Notas                                 |
| ---------------- | ----------------- | ------------------------------------- |
| `id`             | BIGINT UNSIGNED   | PK interna                            |
| `id_publico`     | CHAR(36)          | UUIDv7, único                         |
| `codigo`         | VARCHAR(32)       | Único; normalización en aplicación    |
| `nombre`         | VARCHAR(160)      |                                       |
| `razon_social`   | VARCHAR(200) NULL | Opcional                              |
| `cuit`           | VARCHAR(11) NULL  | Único; sin dígito verificador todavía |
| `activo`         | BOOLEAN           | Default true                          |
| `creado_en`      | DATETIME(3)       | UTC                                   |
| `actualizado_en` | DATETIME(3)       | UTC (`@updatedAt`)                    |

### usuarios

| Columna                        | Tipo              | Notas                                           |
| ------------------------------ | ----------------- | ----------------------------------------------- |
| `id`                           | BIGINT UNSIGNED   | PK                                              |
| `id_publico`                   | CHAR(36)          | UUIDv7                                          |
| `email`                        | VARCHAR(254)      | Único; trim+lowercase en aplicación             |
| `nombre` / `apellido`          | VARCHAR(80)       |                                                 |
| `hash_contrasena`              | VARCHAR(255) NULL | Argon2id (`m=65536,t=3,p=1`); nunca texto plano |
| `credenciales_actualizadas_en` | DATETIME(3) NULL  |                                                 |
| `activo`, fechas               |                   |                                                 |

Sin `empresa_id`.

### membresias / roles / permisos / pivotes

- `membresias`: única `(usuario_id, empresa_id)` y `(id, empresa_id)`.
- `roles`: única `(empresa_id, codigo)` y `(id, empresa_id)`.
- `permisos`: única `codigo`; sin id público; tabla vacía al migrar.
- `membresia_roles`: PK `(membresia_id, rol_id)` + `empresa_id` en ambas FK compuestas.
- `rol_permisos`: PK `(rol_id, permiso_id)`.
- `administradores_tecnicos`: PK `usuario_id`.

Collation de tablas: `utf8mb4_0900_ai_ci` (coincide con la instancia ERP).

## Restricciones e índices

Únicas e índices de autorización: ver migración SQL y `@@unique` / `@@index` en `prisma/schema.prisma`.

FK: todas `ON DELETE RESTRICT` / `ON UPDATE RESTRICT`. No hay `CASCADE`.

Integridad multiempresa (garantía de MySQL):

```text
membresia_roles (membresia_id, empresa_id) → membresias (id, empresa_id)
membresia_roles (rol_id, empresa_id)       → roles (id, empresa_id)
```

Un rol de otra empresa no puede asignarse. Un `SELECT` sin filtro de empresa sigue viendo todas las filas: no hay RLS. El aislamiento de lectura queda en repositorios y middleware de autorización (`CompanyContext`).

## Ciclo de vida

Priorizar `activo = false` para empresas, usuarios, membresías y roles. El borrado físico de una empresa con membresías o roles falla por `RESTRICT`.

## Helpers de aplicación

- [`src/shared/uuid-v7.ts`](../src/shared/uuid-v7.ts) — UUIDv7 (MySQL `UUID()` no es v7).
- [`src/shared/email.ts`](../src/shared/email.ts) — normalización de email.

No hay controllers, services ni repositories en esta fase.

## Entidades diferidas (diseño)

**Sesion (0.7.3):** hash del token opaco (único), `usuario_id`, alta, expiración, revocación, última actividad. Sin JWT ni token original. Empresa activa en sesión ≠ autorización.

**TokenRecuperacion (0.7.3):** hash de un solo uso, usuario, alta, expiración, `usado_en`.

**EventoAuditoria (0.7.5):** implementado. Append-only de aplicación, `empresa_id` NULL si es global, actor, acción, recurso, fecha, `request_id`, JSON acotado. Sin secretos. Distinto de Pino. La base no impide un `UPDATE` del DBA.

**Usuario.debe_cambiar_contrasena (0.7.5):** fuerza cambio tras alta administrativa.

## Limitaciones

- Autenticación (0.7.3), autorización (0.7.4) y ABM/auditoría (0.7.5) implementados; recuperación pública diferida.
- Catálogo Core tipado en código; sincronización idempotente vía `npm run authz:sync-permissions` (no borra asignaciones).
- CUIT y códigos sin reglas fiscales/comerciales confirmadas.
- BIGINT se serializará como string en JSON cuando existan endpoints.
