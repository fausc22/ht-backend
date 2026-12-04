# ERP HT Semillas / Mahonega — backend

Repositorio privado e independiente. Estado: fundaciones transversales de la API (fase 0.2). Hay un servidor Express con errores RFC 9457, `X-Request-ID`, validación, contrato OpenAPI, rate limiting, health de liveness y Prisma preparado sin modelos ni migraciones. No hay módulos comerciales.

## Empezar

1. Abrir este repositorio como carpeta en Cursor (o workspace multi-root con ambos repositorios).
2. Leer [AGENTS.md](AGENTS.md), [plan de Fase 0](docs/phase-0.md) y [dependencias](docs/dependencies.md).
3. Usar Node.js `24.11.0` (`nvm use`). No instalar otra versión global desde este repositorio. El parche LTS vigente al inicializar era 24.23.0; esta máquina permanece en 24.11.0.
4. Instalar con `npm ci`.
5. Copiar `.env.example` a `.env`. La URL de MySQL del ejemplo es ficticia.

## Documentación

- [Arquitectura aprobada](docs/architecture/README.md)
- [Normas de desarrollo](docs/standards.md)
- [Decisiones y pendientes](docs/decisions/README.md)
- [Reglas Cursor](.cursor/rules/)

No incluir credenciales ni datos reales. No contratar VPS todavía. La rama principal existente es `master`. La arquitectura prevé `main` más adelante; esta fase no renombró la rama ni creó `staging` o `develop`.

## Requisitos locales

- Node.js `24.11.0` y npm `11.6.1`, como indica `.nvmrc`.
- macOS ARM64 o Ubuntu Linux. Las dependencias se eligieron con engines compatibles con ambos.
- MySQL 8.4 LTS es el motor aprobado. No hace falta tenerlo en marcha para el liveness, las pruebas, `prisma validate` ni `prisma generate`.
- El cliente MySQL detectado en esta máquina es 8.0.44 (Homebrew). No se actualizó y no se usó.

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

| Variable               | La API la exige | Default       | Uso                                                     |
| ---------------------- | --------------- | ------------- | ------------------------------------------------------- |
| `NODE_ENV`             | no              | `development` | `development`, `test` o `production`                    |
| `PORT`                 | no              | `3001`        | Puerto HTTP                                             |
| `HOST`                 | no              | `127.0.0.1`   | Interfaz de escucha                                     |
| `LOG_LEVEL`            | no              | `info`        | Nivel de Pino                                           |
| `RATE_LIMIT_WINDOW_MS` | no              | `60000`       | Ventana del límite de peticiones (1 000 a 3 600 000 ms) |
| `RATE_LIMIT_MAX`       | no              | `300`         | Peticiones por ventana y por dirección (1 a 100 000)    |
| `DATABASE_URL`         | no              | —             | Solo la usa el CLI de Prisma. La API no la lee.         |

URL de ejemplo, ficticia:

`mysql://erp_ht_placeholder:not-a-real-secret@127.0.0.1:3306/erp_ht_not_created`

Esa base no existe y no debe crearse en esta etapa.

## Desarrollo

```bash
npm run dev
```

Compilar y ejecutar el artefacto:

```bash
npm run build
npm start
```

Liveness: `GET http://127.0.0.1:3001/api/v1/health/live` responde `200` con `{"status":"ok"}`. No consulta MySQL, no pasa por el límite de peticiones y no usa el sobre `data`. Readiness todavía no existe.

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
npm run architecture
npm run audit:check
```

Las pruebas usan Vitest y Supertest contra la aplicación en memoria. No requieren base de datos ni servicios externos. Las pruebas de comportamiento HTTP usan aplicaciones sonda (`tests/helpers/probe-app.ts`) que montan el pipeline real con rutas solo de prueba.

`npm run architecture` valida los límites entre módulos con dependency-cruiser. `npm run audit:check` ejecuta `npm audit` y falla ante cualquier aviso salvo el documentado en [docs/dependencies.md](docs/dependencies.md) (`effect`, GHSA-7589-6fvf-x4pw), que se sigue mostrando.

## Hooks de Git y CI

`npm ci` instala Husky (script `prepare`). `pre-commit` ejecuta lint-staged (ESLint y Prettier sobre los archivos en stage) y `commit-msg` valida Conventional Commits con commitlint. Para omitirlos en un entorno automatizado: `HUSKY=0`.

El workflow [`.github/workflows/ci.yml`](.github/workflows/ci.yml) corre en push y pull request a `master` con permisos de solo lectura: formato, lint, typecheck, arquitectura, pruebas, build, `prisma validate`/`generate`, regeneración de OpenAPI con comprobación de diferencias y, en un job separado, la auditoría de dependencias. Todavía no se ejecutó en GitHub: no hay commit ni push.

## Prisma y MySQL

El schema no tiene modelos. El generador `prisma-client` escribe en `src/generated/prisma`, carpeta ignorada por Git. `prisma.config.ts` lee `DATABASE_URL`. El servidor no instancia `PrismaClient` ni abre el adaptador.

```bash
npm run prisma:validate
npm run prisma:generate
```

Para conectar más adelante:

1. Disponer de MySQL 8.4 LTS local, separado de datos reales.
2. Crear una base vacía solo cuando esa tarea esté autorizada.
3. Reemplazar `DATABASE_URL` en el `.env` local. No commitear `.env`.
4. Definir modelos aprobados, volver a generar el cliente e instanciar `PrismaClient` con `@prisma/adapter-mariadb`.
5. Agregar el endpoint de readiness cuando esa conexión exista.

No ejecutar `prisma migrate` mientras el schema no tenga modelos aprobados.

## Estructura inicial

```text
src/
  config/        env.ts, logger.ts
  core/
    errors/      HttpError, Problem Details
    http/        request id, validación, respuestas, paginación, seguridad, pipeline, health
    openapi/     documento OpenAPI y router de Scalar
  scripts/       generate-openapi.ts
  app.ts         Express, sin listen
  server.ts      arranque y cierre
  generated/     cliente Prisma generado, ignorado, todavía sin importar
openapi/         openapi.json versionado
scripts/         check-audit.mjs
prisma/
  schema.prisma  sin modelos
prisma.config.ts
dependency-cruiser.config.js
tests/
```

`infrastructure`, `shared`, `modules` y `workers` se crean cuando tengan código. La estructura de dominios aprobada está en ARQ-02.
