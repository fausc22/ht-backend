# ADR-007 — Modelo Core de identidad y RBAC multiempresa

- Estado: propuesta implementada en la Fase 0.7.2, pendiente de revisión por el responsable.
- Fecha: 2026-12-07.
- Referencia: ARQ-02, ARQ-03, ARQ-04, ARQ-09, ARQ-11.

## Contexto

La fase 0.7.1 dejó MySQL 8.4 y Prisma sin modelos. El Core necesita identidad global, empresas, membresías y autorización RBAC antes de autenticación (0.7.3) y auditoría (0.7.5), sin entidades comerciales ni relevamiento legacy.

## Decisión

### Tablas de la primera migración

`empresas`, `usuarios`, `membresias`, `roles`, `permisos`, `membresia_roles`, `rol_permisos`, `administradores_tecnicos`.

Sesión, recuperación de contraseña y eventos de auditoría se documentan y se difieren.

### Integridad multiempresa en MySQL

`membresia_roles.empresa_id` participa en dos FK compuestas hacia `membresias (id, empresa_id)` y `roles (id, empresa_id)`. MySQL rechaza un rol de otra empresa. Prisma no sustituye esa restricción. No hay RLS: el aislamiento de lectura es responsabilidad futura de repositorios y autorización.

### Administrador técnico

Tabla `administradores_tecnicos` (PK `usuario_id`) en lugar de un flag en `usuarios` o una empresa ficticia «sistema». El privilegio es explícito, no implica permisos comerciales y no se hace bootstrap en la migración.

### Identificadores y convenciones

BIGINT UNSIGNED interno; UUIDv7 público generado en aplicación; columnas snake_case en español; campos Prisma camelCase en inglés; collation `utf8mb4_0900_ai_ci`; fechas `DATETIME(3)` UTC; FK `RESTRICT`.

## Alternativas descartadas

- Flag `es_administrador_tecnico` en usuario: fácil de tratar como bypass.
- Empresa «sistema»: mezcla alcance global y empresarial.
- Incluir sesión/auditoría ya: sin escritor ni flujo de autenticación, solo DDL muerto.
- Soft-delete físico genérico con `CASCADE`: pierde trazabilidad y contradice ARQ-04.

## Consecuencias

- Migración `20261207192254_core_identidad` aplicada en `erp_ht_dev` y `erp_ht_test`.
- `npm run test:db` verifica unicidades, FK cruzadas y `RESTRICT`.
- CI aplica `prisma migrate deploy` sobre la base efímera antes de `test:db`.
- Guía: [core-model.md](../core-model.md).
