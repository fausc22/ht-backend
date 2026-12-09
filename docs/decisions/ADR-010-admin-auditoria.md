# ADR-010 — Administración del Core y auditoría persistente

- Estado: aceptado (fase 0.7.5)
- Fecha: 2026-12-07

## Contexto

Tras RBAC (0.7.4) faltaba el ABM real y un registro append-only de acciones administrativas y de seguridad, sin event sourcing ni workers.

## Decisión

- Separar rutas `/admin/*` (técnico) y `/core/*` (empresa).
- Techo de delegación = permisos efectivos del actor.
- Credencial inicial con `debe_cambiar_contrasena` y bloqueo de rutas.
- Auditoría obligatoria en la misma transacción; denegaciones en escritura separada.
- Bootstrap del primer administrador empresarial solo por el técnico.

## Consecuencias

- El frontend 0.7.6 puede consumir ABM y auditoría.
- Hay que sincronizar el catálogo antes de bootstrapear roles.
- MySQL no garantiza inmutabilidad física frente a un DBA.
