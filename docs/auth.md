# Autenticación y sesiones

Fase 0.7.3 (auth) + 0.7.4 (autorización). Contrato OpenAPI `0.4.0`. Ver también [authorization.md](authorization.md). Esta fase no autoriza producción ni usuarios reales del cliente.

## Flujo de login

1. El cliente envía `POST /api/v1/auth/login` same-origin con `Origin` permitido, `Content-Type: application/json` y `{ email, password }`.
2. El servidor normaliza el email, aplica rate limiting, verifica Argon2id (o un hash dummy si el usuario no existe) y crea una sesión opaca.
3. Responde `{ data: { user, csrfToken } }` y `Set-Cookie` HttpOnly. El token de sesión no aparece en JSON.

## Modelo de sesiones

Tabla `sesiones`: hash SHA-256 del token, usuario, alta, última actividad, expiración absoluta, revocación y motivo. Sin id público y sin JWT. Sin Redis.

## Política de contraseñas

- Mínimo 15 y máximo 128 puntos de código Unicode.
- Sin trim, lowercase ni reglas de composición.
- Denylist local acotada (no es un corpus de filtraciones).
- Argon2id con `m=65536`, `t=3`, `p=1`, salida de 32 bytes (mediana local ~54 ms el 2026-12-07).

## Cookies

- Desarrollo/test HTTP: `erp_session` sin Secure cuando `AUTH_COOKIE_SECURE=false`.
- Producción: `__Host-erp_session`, Secure obligatorio.
- HttpOnly, SameSite=Lax, Path=/, sin Domain.

## CSRF

HMAC-SHA-256 con `AUTH_CSRF_SECRET` y prefijo de propósito `erp-ht.csrf.v1.` sobre el token de sesión. Estable durante la vida de la sesión: varias pestañas y `GET /api/v1/auth/csrf` obtienen el mismo valor sin mutar la sesión. Rotación con `AUTH_CSRF_SECRET_PREVIOUS` solo para verificar. Allowlist estricta de `Origin` en mutaciones. Login exige Origin y JSON.

## Expiración y revocación

- Inactividad nominal: 60 minutos. Margen máximo de escritura de actividad: 5 minutos. Vigente mientras `now < ultima_actividad + 60m + 5m`.
- Absoluta: 12 horas, sin margen.
- Motivos: `logout`, `logout_all`, `password_change`.
- Limpieza futura: borrar por `expira_en` / `revocada_en` sin worker en esta fase.

## Bootstrap

`npm run auth:bootstrap` solo acepta `127.0.0.1:3307/erp_ht_dev`, TTY interactivo y exclusión con `GET_LOCK` sobre una conexión MariaDB dedicada (el pool de Prisma no fija candados asesorados). No hay credenciales predeterminadas. El procedimiento productivo queda pendiente.

## Recuperación

Diferida por completo (sin tabla ni endpoint) hasta existir entrega segura.

## Rate limiting

Además del límite global: por IP y fallos por email, en memoria, con limpieza de ventanas vencidas. Cola Argon2id HTTP: 2 en curso, 8 en espera, timeout 2 s. Con `trust proxy` apagado la IP puede ser la del proxy.

## Contrato para el frontend (0.7.6)

- Same-origin (`credentials: 'include'`).
- Guardar CSRF solo en memoria.
- Enviar `X-CSRF-Token` en mutaciones autenticadas.
- Configurar `AUTH_ALLOWED_ORIGINS` con el origen del navegador.

## Riesgos y limitaciones

Sin MFA, sin HTTPS/Caddy productivos, rate limit no distribuido. Autorización en [authorization.md](authorization.md). ABM/auditoría en [administration.md](administration.md). Alta administrativa puede exigir `mustChangePassword`. No habilita producción.
