# ADR-008 — Autenticación con sesiones opacas y CSRF HMAC

- Estado: aceptado (fase 0.7.3)
- Fecha: 2026-12-07

## Contexto

El Core ya persistía usuarios y administradores técnicos sin autenticación. Se necesitaba login real, sesiones revocables y CSRF compatible con varias pestañas, sin JWT ni Redis.

## Decisión

- Cookies HttpOnly con token opaco de 32 bytes; MySQL guarda solo SHA-256.
- CSRF derivado por HMAC-SHA-256 del token de sesión y un secreto de servidor, estable durante la sesión.
- Argon2id vía `@node-rs/argon2@2.2.2` con `m=65536`, `t=3`, `p=1`.
- Recuperación de contraseña diferida.
- Bootstrap CLI restringido a `127.0.0.1:3307/erp_ht_dev`.

## Consecuencias

- Varias pestañas comparten el mismo CSRF sin invalidarse.
- Hay que rotar `AUTH_CSRF_SECRET` con ventana `PREVIOUS`.
- El rate limit en memoria no cubre varios procesos ni ataques distribuidos.
- Producción exige MFA, HTTPS, Caddy, auditoría y autorización multiempresa antes de usuarios reales.
