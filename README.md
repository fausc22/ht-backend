# ERP HT Semillas / Mahonega — backend

Repositorio privado e independiente. Estado: fundaciones de la API, persistencia, Core (0.7.2), autenticación (0.7.3), autorización RBAC (0.7.4) y administración/auditoría del Core (0.7.5). Servidor Express con RFC 9457, contrato OpenAPI `0.5.0`, Prisma sobre MySQL 8.4, cookies HttpOnly, CSRF HMAC, `X-Empresa-Id` y ABM `/admin` + `/core`. Sin MFA, correo ni módulos comerciales. No habilita producción.

## Empezar

1. Abrir este repositorio como carpeta en Cursor (o workspace multi-root con ambos repositorios).
2. Leer [AGENTS.md](AGENTS.md), [plan de Fase 0](docs/phase-0.md) y [dependencias](docs/dependencies.md).
3. Usar Node.js `24.11.0` (`nvm use`). No instalar otra versión global desde este repositorio. El parche LTS vigente al inicializar era 24.23.0; esta máquina permanece en 24.11.0.
4. Instalar con `npm ci`.
5. Copiar `.env.example` a `.env`. La URL de MySQL del ejemplo es ficticia.

## Documentación

- [Arquitectura aprobada](docs/architecture/README.md)
- [Normas de desarrollo](docs/standards.md)
- [Persistencia local](docs/persistence.md)
- [Autenticación y sesiones](docs/auth.md)
- [Autorización RBAC](docs/authorization.md)
- [Decisiones y pendientes](docs/decisions/README.md)
- [Reglas Cursor](.cursor/rules/)

No incluir credenciales ni datos reales. No contratar VPS todavía. La rama principal existente es `master`. La arquitectura prevé `main` más adelante; esta fase no renombró la rama ni creó `staging` o `develop`.

## Requisitos locales

- Node.js `24.11.0` y npm `11.6.1`, como indica `.nvmrc`.
- macOS ARM64 o Ubuntu Linux. Las dependencias se eligieron con engines compatibles con ambos.
- MySQL **8.4 LTS** del ERP en el puerto **3307** (`scripts/mysql-erp.sh start|stop|status`). Detalle: [docs/persistence.md](docs/persistence.md).
- El MySQL 8.0.44 de Homebrew en el puerto **3306** pertenece a otros proyectos: no se usa ni se modifica.
- Sin MySQL 8.4 local: `npm test`, `prisma validate`/`generate`, lint y build siguen funcionando; `npm run test:db` y el readiness real requieren la base.

## Versiones fijadas

El detalle y las dependencias que siguen pendientes están en [docs/dependencies.md](docs/dependencies.md).

Resumen: TypeScript 5.9.3, Express 5.3.0, Prisma 7.10.1, Zod 4.6.7 y Vitest 5.1.2. Prisma 8 sigue en release candidate y no se instaló.

## Instalación

```bash
nvm use
npm ci
```

`npm ci` instala exactamente `package-lock.json`. No usar `--force` ni `--legacy-peer-deps`.

## Variables de entorno

Copiar `.env.example` a `.env`.

| Variable               | La API la exige      | Default       | Uso                                                           |
| ---------------------- | -------------------- | ------------- | ------------------------------------------------------------- |
| `NODE_ENV`             | no                   | `development` | `development`, `test` o `production`                          |
| `PORT`                 | no                   | `3001`        | Puerto HTTP                                                   |
| `HOST`                 | no                   | `127.0.0.1`   | Interfaz de escucha                                           |
| `LOG_LEVEL`            | no                   | `info`        | Nivel de Pino                                                 |
| `RATE_LIMIT_WINDOW_MS` | no                   | `60000`       | Ventana del límite de peticiones (1 000 a 3 600 000 ms)       |
| `RATE_LIMIT_MAX`       | no                   | `300`         | Peticiones por ventana y por dirección (1 a 100 000)          |
| `DATABASE_URL`         | **sí**               | —             | MySQL de la API y del CLI (`erp_ht_dev` en 3307). No loguear. |
| `TEST_DATABASE_URL`    | no (sí en `test:db`) | —             | Solo `npm run test:db`; debe ser exactamente `erp_ht_test`.   |
| `SHADOW_DATABASE_URL`  | no                   | —             | Solo Prisma CLI (shadow de migrate).                          |
| `AUTH_CSRF_SECRET`     | **sí**               | —             | Secreto HMAC CSRF (≥32). Nunca el valor de ejemplo en prod.   |
| `AUTH_ALLOWED_ORIGINS` | **sí**               | —             | Orígenes exactos separados por coma.                          |
| `AUTH_COOKIE_SECURE`   | no                   | prod=`true`   | `false` solo en development/test para HTTP local.             |

Ejemplo ficticio (puerto 3307):

`mysql://erp_ht_local:not-a-real-secret@127.0.0.1:3307/erp_ht_dev`

## Desarrollo

```bash
npm run dev
```

Compilar y ejecutar el artefacto:

```bash
npm run build
npm start
```

Liveness: `GET http://127.0.0.1:3001/api/v1/health/live` → `200` `{"status":"ok"}` sin consultar MySQL.

Readiness: `GET http://127.0.0.1:3001/api/v1/health/ready` → `200` si MySQL responde a un `SELECT 1`; `503` Problem Details si no. No escribe, no lee tablas comerciales y no revela host ni credenciales.

## Contrato HTTP

Decisión completa en [ADR-001](docs/decisions/ADR-001-contrato-http.md); reglas para escribir endpoints en [docs/standards.md](docs/standards.md).

- Errores: RFC 9457 (`application/problem+json`) con `code`, `requestId` y, en 422, `errors`. Los errores inesperados salen como 500 genérico y nunca revelan detalles.
- `X-Request-ID`: se reutiliza solo si el cliente envía un UUID válido; si no, se genera uno. El mismo id aparece en la respuesta, en el cuerpo de error y en los logs.
- Éxito: `{ "data": ..., "meta": ... }` (200, 201, 204). Paginación con `page` (1 por defecto) y `pageSize` (20 por defecto, máximo 100).
- Límite de peticiones: 300 por minuto y por dirección, en memoria (se reinicia con el proceso; no es distribuido). Responde 429.
- Cabeceras: Helmet; HSTS y `upgrade-insecure-requests` solo con `NODE_ENV=production`.

### OpenAPI y Scalar

El contrato versionado está en [`openapi/openapi.json`](openapi/openapi.json) (OpenAPI 3.1, generado desde Zod).

```bash
npm run openapi:generate   # escribe openapi/openapi.json sin servidor ni MySQL
npm run openapi:check      # falla si el archivo falta o está desactualizado
```

Con `NODE_ENV=development` el servidor expone `GET /api/v1/openapi.json` y el explorador Scalar en `GET /api/v1/docs`. En `test` y `production` esas rutas no existen (404). Scalar carga su bundle desde jsDelivr, por lo que necesita Internet.

## Calidad

```bash
npm run lint
npm run lint:fix
npm run format
npm run format:check
npm run typecheck
npm run test
npm run test:watch
npm run test:coverage
npm run test:db
npm run architecture
npm run audit:check
```

Las pruebas unitarias (`npm test`) usan Vitest y Supertest en memoria y **no** abren MySQL (`tests/db/` está excluido). `npm run test:db` exige `TEST_DATABASE_URL` hacia `erp_ht_test` y falla si falta. Las pruebas HTTP de comportamiento usan aplicaciones sonda (`tests/helpers/probe-app.ts`).

`npm run architecture` valida los límites entre módulos con dependency-cruiser. `npm run audit:check` ejecuta `npm audit` y falla ante cualquier aviso salvo el documentado en [docs/dependencies.md](docs/dependencies.md) (`effect`, GHSA-7589-6fvf-x4pw), que se sigue mostrando.

## Hooks de Git y CI

`npm ci` instala Husky (script `prepare`). `pre-commit` ejecuta lint-staged (ESLint y Prettier sobre los archivos en stage) y `commit-msg` valida Conventional Commits con commitlint. Para omitirlos en un entorno automatizado: `HUSKY=0`.

El workflow [`.github/workflows/ci.yml`](.github/workflows/ci.yml) corre en push y pull request a `master` con permisos de solo lectura: el job `verify` (formato, lint, typecheck, arquitectura, pruebas sin MySQL, build, Prisma, OpenAPI), el job `persistence` (MySQL 8.4 efímero + `test:db`) y el job `audit`. Todavía no se ejecutó en GitHub: no hay commit ni push.

## Autenticación

Guía: [docs/auth.md](docs/auth.md), [docs/authorization.md](docs/authorization.md), [docs/administration.md](docs/administration.md). Decisiones: [ADR-008](docs/decisions/ADR-008-autenticacion-sesiones.md), [ADR-009](docs/decisions/ADR-009-autorizacion-rbac.md), [ADR-010](docs/decisions/ADR-010-admin-auditoria.md).

Primer administrador técnico local (solo `127.0.0.1:3307/erp_ht_dev`, interactivo):

```bash
npm run auth:bootstrap
```

Sincronizar el catálogo Core de permisos (solo `127.0.0.1:3307/erp_ht_dev`, interactivo):

```bash
npm run authz:sync-permissions
```

Ninguno se ejecuta solo ni en producción. El procedimiento productivo sigue pendiente.

## Prisma y MySQL

Guía operativa: [docs/persistence.md](docs/persistence.md). Modelo Core: [docs/core-model.md](docs/core-model.md). Decisiones: [ADR-006](docs/decisions/ADR-006-persistencia-local.md), [ADR-007](docs/decisions/ADR-007-core-identidad-rbac.md), [ADR-008](docs/decisions/ADR-008-autenticacion-sesiones.md), [ADR-009](docs/decisions/ADR-009-autorizacion-rbac.md).

El schema incluye el Core de identidad (sin entidades comerciales). El generador escribe en `src/generated/prisma` (gitignored). `server.ts` crea un `PrismaClient` con `@prisma/adapter-mariadb` y lo cierra en el graceful shutdown.

```bash
npm run prisma:validate
npm run prisma:generate
```

Usar Prisma Migrate versionado (`migrate dev` / `migrate deploy`). No usar `db push` como historial productivo. No apuntar `DATABASE_URL` al MySQL 8.0 del puerto 3306.

## Estructura inicial

```text
src/
  config/               env.ts, logger.ts
  core/                 errors, http (health live/ready), openapi
  infrastructure/
    database/           url, client, guard, errors
  scripts/              generate-openapi.ts
  app.ts                Express, sin listen
  server.ts             arranque, probe inicial y cierre del pool
  generated/            cliente Prisma generado (gitignored)
openapi/                openapi.json versionado
scripts/                check-audit.mjs
prisma/
  schema.prisma         Core identidad/RBAC (fase 0.7.2)
docs/persistence.md
prisma.config.ts
tests/
  db/                   solo `npm run test:db`
```

`shared`, `modules` y `workers` se crean cuando tengan código. La estructura de dominios aprobada está en ARQ-02.
