# Administración del Core y auditoría

Fase 0.7.5. Contrato OpenAPI `0.5.0`. Complementa [auth.md](auth.md) y [authorization.md](authorization.md).

## Superficies

- Globales (solo administrador técnico): `/api/v1/admin/empresas`, `/api/v1/admin/usuarios`, `/api/v1/admin/auditoria`.
- Empresariales (`X-Empresa-Id` + permisos): `/api/v1/core/membresias`, `/roles`, `/permisos`, `/auditoria`.

Mutaciones: Origin + CSRF. Privadas: `Cache-Control: no-store`.

## Credencial inicial

El alta de usuario exige contraseña válida (política Argon2id) y deja `mustChangePassword=true`. Hasta el cambio, solo `/auth/me`, `/auth/csrf` y `/auth/change-password` están permitidos.

## Primer administrador empresarial

`POST /api/v1/admin/empresas/:id/administrador-inicial` con `userId` público. Transaccional: rol `administrador` con catálogo Core completo. El técnico no recibe membresía.

## Delegación

`roles.administrar` / `membresias.administrar` no son privilegio ilimitado. Todo conjunto escrito o reactivado debe ser subconjunto de los permisos efectivos del actor releídos en la transacción. Códigos fuera del catálogo se rechazan.

## Auditoría

Tabla `eventos_auditoria`, append-only de aplicación. Éxitos críticos en la misma transacción. Denegaciones relevantes fuera de la transacción rechazada. Sin secretos. Consulta global (técnico) y empresarial (`auditoria.consultar`).

## Limitaciones

Sin ABM de administradores técnicos, sin correo, sin MFA, sin exportación, sin módulos comerciales. No habilita producción.
