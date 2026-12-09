# Dependencias y versiones

Verificado el 2026-12-03 contra el registro npm, en Node.js 24.11.0 / npm 11.6.1, macOS ARM64. Las versiones de aplicación están fijadas en `package.json` y `package-lock.json`. Instalación reproducible: `npm ci`. `.npmrc` tiene `save-exact=true`. La restauración de Prisma 7 no usó `--force` ni `--legacy-peer-deps`. No se actualizaron herramientas globales.

## Entorno

| Herramienta | Usado en esta fase | Notas                                                                                                                                                               |
| ----------- | ------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Node.js     | 24.11.0            | Línea 24 LTS. El parche vigente al verificar era 24.23.0, con correcciones de seguridad posteriores. No se cambió la instalación local. `engines`: `>=24.11.0 <25`. |
| npm         | 11.6.1             | El que acompaña a ese Node. `engines`: `>=11.6.1 <12`.                                                                                                              |
| MySQL       | no conectado       | Motor aprobado: 8.4 LTS. CLI local detectado: 8.0.44 Homebrew.                                                                                                      |

## Instaladas

Licencias directas: MIT, Apache-2.0 o BSD-2-Clause, salvo la transitiva indicada abajo. Ninguna dependencia directa de pago.

### Producción

| Paquete                        | Versión | Motivo                                                                                                    |
| ------------------------------ | ------- | --------------------------------------------------------------------------------------------------------- |
| express                        | 5.3.0   | Transporte HTTP. El paquete no publica tipos.                                                             |
| @prisma/client                 | 7.10.1  | Cliente generado. Lo instancia `createDatabase` en runtime (fase 0.7.1).                                  |
| @prisma/adapter-mariadb        | 7.10.1  | Adaptador de Prisma 7 para MySQL (`mariadb@3.5.4`). Un pool por proceso.                                  |
| dotenv                         | 18.0.10 | Carga `.env` para el proceso y para `prisma.config.ts`.                                                   |
| zod                            | 4.6.7   | Validación de entorno y de peticiones; fuente del contrato OpenAPI.                                       |
| pino                           | 10.4.0  | Logger.                                                                                                   |
| pino-http                      | 11.0.0  | Access log. Depende de Pino 10.                                                                           |
| helmet                         | 8.3.0   | Cabeceras de seguridad.                                                                                   |
| express-rate-limit             | 8.7.5   | Límite de peticiones en memoria (MIT, Node `>=16`).                                                       |
| @asteasolutions/zod-to-openapi | 9.1.0   | Genera OpenAPI 3.1 desde Zod 4 (MIT). Peer `zod ^4`.                                                      |
| @scalar/express-api-reference  | 0.10.46 | Explorador Scalar, solo en `development` (MIT, Node `>=22`). Trae `@scalar/client-side-rendering@0.4.28`. |
| @node-rs/argon2                | 2.2.2   | Argon2id para contraseñas (MIT). Binarios N-API opcionales por plataforma; sin node-gyp.                  |
| mariadb                        | 3.5.4   | Conexión dedicada para `GET_LOCK` del bootstrap (LGPL-2.1-or-later; misma línea que el adaptador).        |

`@prisma/adapter-mariadb` y el bootstrap dependen de `mariadb@3.5.4`, licencia LGPL-2.1-or-later. Se usa como dependencia de servidor, sin modificarla.

### Desarrollo

| Paquete                         | Versión | Motivo                                                                                                                             |
| ------------------------------- | ------- | ---------------------------------------------------------------------------------------------------------------------------------- |
| typescript                      | 5.9.3   | Último 5.9 estable. TypeScript 7.0.2 queda fuera: `typescript-eslint@8.74.0` exige `typescript <6.1.0`. Prisma 7 acepta `>=5.4.0`. |
| tsx                             | 4.23.15 | Ejecución de desarrollo en ESM.                                                                                                    |
| prisma                          | 7.10.1  | CLI alineada con el cliente. El tag `latest` era `8.0.0-rc.39` y no se usó.                                                        |
| @types/node                     | 24.19.4 | Tipos de la línea Node 24. No se usó `@types/node` 26.                                                                             |
| @types/express                  | 5.0.6   | Express 5.3.0 no incluye `types` en el paquete.                                                                                    |
| @eslint/js                      | 10.0.1  | Configuración recomendada de ESLint 10. Peer de `eslint` `^10`.                                                                    |
| eslint                          | 10.16.0 | Flat config. El peer `jiti` es opcional y no se instaló.                                                                           |
| typescript-eslint               | 8.74.0  | Reglas TypeScript.                                                                                                                 |
| prettier                        | 3.10.2  | Formato.                                                                                                                           |
| eslint-config-prettier          | 10.1.9  | Desactiva reglas que chocan con Prettier.                                                                                          |
| vitest                          | 5.1.2   | Pruebas. Exige Node `^22.12 \|\| ^24 \|\| >=26`.                                                                                   |
| vite                            | 8.4.1   | Peer obligatorio de Vitest 5.                                                                                                      |
| @vitest/coverage-v8             | 5.1.2   | Cobertura. `@vitest/browser` es peer opcional y no se instaló.                                                                     |
| supertest                       | 7.3.2   | HTTP en memoria.                                                                                                                   |
| @types/supertest                | 7.2.1   | Supertest 7 no publica tipos.                                                                                                      |
| pino-pretty                     | 13.2.0  | Logs legibles solo con `NODE_ENV=development`.                                                                                     |
| dependency-cruiser              | 18.9.0  | Límites arquitectónicos y ciclos (MIT, Node `^22 \|\| ^24 \|\| >=26`).                                                             |
| husky                           | 9.1.7   | Hooks de Git locales (MIT).                                                                                                        |
| lint-staged                     | 17.6.3  | Comprobaciones sobre archivos en stage (MIT, Node `>=22.22.1`).                                                                    |
| @commitlint/cli                 | 21.3.0  | Valida mensajes de commit (MIT, Node `>=22.12`).                                                                                   |
| @commitlint/config-conventional | 21.3.0  | Reglas Conventional Commits.                                                                                                       |

Prisma CLI, cliente y adaptador quedan en 7.10.1. La CLI acepta Node `^20.19 \|\| ^22.12 \|\| >=24.0`. `prisma validate` y `prisma generate` funcionan con el schema vacío. El cliente se genera en `src/generated/prisma` y la API lo usa vía `@prisma/adapter-mariadb` (sin `mysql2`). El aviso de `effect` del CLI no cambió en esta fase.

## Vulnerabilidad GHSA-7589-6fvf-x4pw

Un `npm audit fix --force` manual bajó el CLI `prisma` de 7.10.1 a 6.12.0 y dejó `@prisma/client` y `@prisma/adapter-mariadb` en 7.10.1. Esa mezcla se revirtió con `npm install` de `prisma@7.10.1`, sin `--force` ni `--legacy-peer-deps`. CLI, cliente, adaptador, `@prisma/config` y `@prisma/engines` vuelven a quedar en 7.10.1.

El aviso es [GHSA-7589-6fvf-x4pw](https://github.com/advisories/GHSA-7589-6fvf-x4pw) (CVE-2026-121707), publicado el 4 de noviembre de 2026. `Schema.TemplateLiteral` de `effect` `<=3.22.0` compila cada tramo `Schema.String` como `[\s\S]*?`. Con dos o más tramos de string, una entrada que no coincide provoca backtracking; el aviso mide unos 15 segundos de bloqueo del event loop con 5000 caracteres `:`. El arreglo está en `effect@3.22.1`.

Alcance en este repositorio: `@prisma/config@7.10.1` fija `effect@3.20.0` y solo lo usa el CLI, dependencia de desarrollo (`devOptional` en el lockfile). La API valida con Zod y no importa `effect`. Revisé las versiones estables de `@prisma/config` 7.0.0 a 7.10.1: fijan `effect@3.18.4` o `effect@3.20.0`. No hay una Prisma 7 estable que dependa de `effect` `>=3.22.1`. Prisma `8.0.0-rc.39` sigue en release candidate y no se adopta. No se agregó `overrides`: Effect no garantiza compatibilidad entre 3.20 y 3.22, y Prisma fija el parche de forma exacta.

Mitigación temporal: conservar el trío Prisma en 7.10.1, no ejecutar `npm audit fix --force`, y no alimentar `prisma.config.ts` con contenido no confiable. El proceso HTTP compilado no carga el CLI. `npm audit` sigue mostrando los 3 hallazgos altos de este mismo aviso. Se revisa de nuevo cuando una Prisma 7 estable publique `@prisma/config` con `effect` `>=3.22.1`.

## Fase 0.2: decisiones sobre dependencias

- El explorador Scalar carga su bundle desde jsDelivr (`@scalar/api-reference@1.86.2`, versión fijada con la opción `cdn`) y solo existe con `NODE_ENV=development`. La CSP relajada con nonce se aplica únicamente a `/api/v1/docs`. Con el bundle fijado, el explorador muestra una ventana promocional de Scalar que no se puede desactivar con la configuración disponible; no afecta a la API.
- `@asteasolutions/zod-to-openapi` se usa sin `extendZodWithOpenApi`: los componentes se nombran con `.meta({ id })` de Zod 4 y los parámetros de paginación salen de `z.toJSONSchema`. Extender Zod exige hacerlo antes de crear los esquemas y acopla cada módulo a la librería.
- `lint-staged` exige Node `>=22.22.1` y `@commitlint` `>=22.12`: ambos cumplidos por 24.11.0.
- `@scalar/express-api-reference` y `@asteasolutions/zod-to-openapi` están en `dependencies` porque `app.ts` las importa, pero sus rutas solo se montan con `NODE_ENV=development`; en producción no se construye el documento ni se sirve nada. Las herramientas de calidad (dependency-cruiser, Husky, lint-staged, commitlint) son `devDependencies` y la regla `src-must-not-use-dev-dependencies` impide que `src/` las importe.

## Estrategia de `npm audit` en CI

El workflow tiene un job `audit` separado del job `verify`. Ejecuta `npm run audit:check` (`scripts/check-audit.mjs`), que:

- llama a `npm audit --json` y falla ante cualquier aviso que no sea `GHSA-7589-6fvf-x4pw` sobre `effect`;
- falla si el informe de `npm audit` no es JSON válido, trae un error, o un paquete vulnerable no trae detalle de aviso (falla cerrada);
- imprime siempre el aviso aceptado, de modo que siga visible en cada ejecución.

No se usa `--audit-level` ni `|| true`: eso ocultaría avisos nuevos. Hay pruebas en `tests/scripts/check-audit.test.ts` con un `npm` simulado. Para retirar la excepción, borrar la entrada de `ACCEPTED_ADVISORIES` cuando una Prisma 7 estable publique `@prisma/config` con `effect` `>=3.22.1`.

## Pendientes de una fase posterior

No instaladas a propósito. Siguen reservadas para cuando exista la necesidad descrita en la arquitectura: cookie-parser si hace falta, TOTP, node-cron, Puppeteer, Handlebars, PDF-lib si hace falta, ExcelJS, csv-parse/stringify, Resend, Sentry, prom-client, fast-check, Faker, Nock si hace falta, drivers legacy y auxiliares Python/DuckDB. Bruno para pruebas manuales y oasdiff para contratos. ClamAV, Restic, Rclone, Caddy, PM2, Netdata y Uptime Kuma son herramientas de entorno, no dependencias npm de la aplicación.

`@node-rs/argon2@2.2.2` se adoptó en la fase 0.7.3. Parámetros vigentes: Argon2id, `memoryCost` 65536 KiB, `timeCost` 3, `parallelism` 1. Mediana local ~54 ms (2026-12-07).
