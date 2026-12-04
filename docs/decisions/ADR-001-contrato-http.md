# ADR-001 — Contrato HTTP transversal de la API

- Estado: propuesta implementada en la Fase 0.2, pendiente de revisión por el responsable.
- Fecha: 2026-12-03.
- Referencia: ARQ-02 (errores RFC 9457 en la frontera HTTP, Zod valida contratos, dependency-cruiser verifica límites).

## Contexto

Antes de construir módulos hace falta un contrato común para errores, correlación, validación, respuestas, paginación, documentación y límites de carga. Sin él, cada módulo inventaría el suyo y el frontend tendría que adaptarse a cada uno. La API se publica bajo `/api/v1`.

## Decisiones

### Errores

- RFC 9457 Problem Details con `Content-Type: application/problem+json`.
- Campos: `type` (`/problems/<code>`), `title`, `status`, `detail`, `instance` (solo la ruta, sin query), más las extensiones `code`, `requestId` y `errors` (lista `{ path, message }` solo en 422).
- Un único tipo de error esperado, `HttpError`, con códigos cerrados: `bad_request` 400, `unauthorized` 401, `forbidden` 403, `not_found` 404, `conflict` 409, `payload_too_large` 413, `validation_failed` 422, `too_many_requests` 429, `internal_error` 500, `service_unavailable` 503.
- Todo lo que no sea `HttpError` o un fallo conocido de body-parser se responde como 500 genérico. El mensaje, la pila y el contenido de la petición nunca salen en la respuesta; se registran en el log con el mismo `requestId`. Un `internal_error` explícito se trata igual.
- Los 5xx se registran siempre; los errores de cliente (4xx) no se registran como no controlados.

### Correlación

- Cabecera `X-Request-ID`. Se reutiliza el valor entrante solo si es un UUID canónico (versiones 1 a 8); cualquier otro (texto libre, demasiado largo, repetido, con saltos de línea) se descarta y se genera un UUID con `crypto.randomUUID()`.
- El id es una pista de correlación, no una identidad ni un secreto. No se usa para autorización, idempotencia ni deduplicación.
- Una sola fuente: la cabecera de respuesta. La leen pino-http (`genReqId`), los logs de error y el cuerpo Problem Details, de modo que los tres coinciden.
- `RequestContext` contiene solo `{ requestId }`. Los workers y jobs futuros lo recibirán de forma explícita, sin almacenamiento ambiental ni `AsyncLocalStorage` por ahora.

### Validación

- Middleware `validate({ body, query, params })` con esquemas Zod objeto. Cada esquema se aplica en modo estricto: una clave desconocida es un 422, no se ignora.
- Los errores de los tres orígenes se agregan en una sola respuesta 422 con `path` del tipo `body.items.0.name`.
- En Express 5 `req.query` es de solo lectura. Los valores validados se guardan junto a la petición y se leen con `getValidated`; no se reasigna `req.query`.
- Los mensajes de validación no repiten los valores recibidos.

### Respuestas exitosas

- Recursos y colecciones: `{ "data": ..., "meta": ... }` (`meta` solo cuando existe). Códigos 200, 201 (con `Location` opcional) y 204 sin cuerpo.
- Quedan fuera del sobre los endpoints técnicos con contrato propio (`GET /api/v1/health/live` responde `{ "status": "ok" }`), las descargas, los flujos y las respuestas binarias.
- BIGINT y DECIMAL viajan como cadenas JSON.

### Paginación

- `page` y `pageSize` con coerción. Por defecto 1 y 20; `pageSize` máximo 100 y `page` máximo 1 000 000.
- Metadatos `{ page, pageSize, total, totalPages }`. Los filtros y los criterios de orden de cada colección los define su módulo con una lista permitida explícita.

### OpenAPI y explorador

- OpenAPI 3.1 generado desde los esquemas Zod por `npm run openapi:generate`, sin arrancar el servidor ni conectar a MySQL, y versionado en `openapi/openapi.json`. CI regenera y falla si el archivo cambia.
- `info.version` (`API_CONTRACT_VERSION`) sube la versión menor con cambios aditivos. Un cambio incompatible dentro de `/api/v1` no está permitido: exige `/api/v2`.
- Scalar en `/api/v1/docs` y el documento en `/api/v1/openapi.json` solo con `NODE_ENV=development`. En `test` y `production` no se montan y responden el 404 estándar. Todavía no hay un mecanismo de acceso autorizado, por eso no se publican.

### Seguridad HTTP

- Helmet con su política por defecto. `Strict-Transport-Security` y `upgrade-insecure-requests` solo en producción, porque el servidor local habla HTTP plano.
- Límite de peticiones en memoria: 300 por 60 s y por dirección del socket, configurable con `RATE_LIMIT_MAX` y `RATE_LIMIT_WINDOW_MS`. Cabeceras estándar `RateLimit` y `RateLimit-Policy`; respuesta 429 en Problem Details. El liveness queda fuera para que los chequeos sigan respondiendo.
- No se configura `trust proxy`: `X-Forwarded-For` se ignora hasta que Caddy esté definido, para que un cliente no pueda falsear su identidad ante el límite.
- Cuerpos JSON y de formulario limitados a 100 kb (413 al exceder).

### Calidad en el flujo de trabajo

- dependency-cruiser (`npm run architecture`) con reglas de ciclos, de límites entre `config/core/shared/infrastructure` y `modules`, de acceso entre módulos solo por `index.ts`, de entrypoints, de `tests` y de dependencias de desarrollo. Una prueba ejecuta esas mismas reglas sobre árboles de ejemplo, uno válido y otro con una violación por regla.
- Husky 9: `pre-commit` con lint-staged (ESLint y Prettier solo sobre archivos en stage, sin la suite de pruebas) y `commit-msg` con commitlint (Conventional Commits). `HUSKY=0` los desactiva en CI.
- GitHub Actions con permisos mínimos (`contents: read`) y un job de `npm audit` separado.

## Alternativas descartadas

- Sobre propio de errores (`{ error: { message } }`): no es estándar y no tiene extensiones tipadas.
- Aceptar cualquier `X-Request-ID` entrante: permite inyección en logs y colisiones deliberadas.
- Asignar los valores validados a `req.query`: no es posible en Express 5.
- Rate limiting distribuido (Redis): fuera de las restricciones actuales.
- Publicar Scalar en producción con una contraseña ad hoc: sin identidad no hay acceso autorizado.

## Consecuencias

- Todo módulo nuevo responde con estas formas y las documenta registrando sus esquemas en `src/core/openapi/document.ts`.
- El límite de peticiones se reinicia con el proceso y no se comparte entre procesos: no sirve como control distribuido ni contra ataques a gran escala. Es una primera barrera.
- Sin `trust proxy`, detrás de un proxy inverso todas las peticiones compartirían la dirección del proxy. Debe resolverse junto con la configuración de Caddy.
- Scalar carga su bundle desde jsDelivr (versión fijada) en desarrollo; requiere salida a Internet y muestra una ventana promocional que no se puede apagar.
- Cambiar códigos de error o la forma de `data` y `meta` es un cambio incompatible del contrato.
