# ADR-009 — Autorización RBAC y contexto por cabecera

- Estado: aceptado (fase 0.7.4)
- Fecha: 2026-12-07

## Contexto

Tras autenticación por cookie (0.7.3) hacía falta aislar empresas y resolver permisos sin Redis, JWT ni RLS. ARQ-06 deja abierta la forma exacta del contexto empresarial; ARQ-03 exige empresa explícita por solicitud.

## Decisión

- Cabecera `X-Empresa-Id` con UUID público, resuelta en cada request.
- Módulo `autorizacion` separado de `autenticacion`, sin ciclo de dependencias.
- Catálogo Core tipado en código, sincronizado a MySQL por CLI idempotente.
- El administrador técnico no hereda permisos empresariales.

## Consecuencias

- Varias pestañas pueden operar empresas distintas con la misma sesión.
- Los módulos futuros deben recibir `CompanyContext` y filtrar por `companyId` interno.
- Hay que sincronizar el catálogo antes de asignar roles en desarrollo (`npm run authz:sync-permissions`).
- La autorización completa de producción sigue pendiente de MFA, auditoría (0.7.5) y ABM administrativo.
