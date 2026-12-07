# ADR-006 — Infraestructura de persistencia local y de pruebas

- Estado: propuesta implementada en la Fase 0.7.1, pendiente de revisión por el responsable.
- Fecha: 2026-12-07.
- Referencia: ARQ-04 (persistencia), ARQ-09 (testing), ARQ-10 (infraestructura). El identificador ADR-001 pertenece al contrato HTTP.

## Contexto

Hasta la fase 0.2 el backend validaba el schema de Prisma vacío y no abría MySQL. La fase 0.7.1 necesita un cliente de persistencia, readiness, guardas de testing y un MySQL 8.4 aislado, sin modelos de negocio y sin tocar el MySQL 8.0.44 que ya sirve a otros proyectos locales en el puerto 3306.

## Decisión

### Un MySQL 8.4 propio en el puerto 3307

El motor aprobado sigue siendo MySQL 8.4 LTS. En la máquina de desarrollo convive con Homebrew `mysql@8.0` (3306, datadir `/opt/homebrew/var/mysql`). El ERP usa una instancia **aparte** en `127.0.0.1:3307` con su propio datadir. No se detiene, actualiza ni reconfigura el 8.0 compartido.

### Bases y un usuario local

| Base            | Uso                                          |
| --------------- | -------------------------------------------- |
| `erp_ht_dev`    | Desarrollo y `DATABASE_URL` de la API        |
| `erp_ht_test`   | Solo `TEST_DATABASE_URL` / `npm run test:db` |
| `erp_ht_shadow` | Shadow de Prisma Migrate en desarrollo       |

Usuario local `erp_ht_local` con privilegios solo sobre esas tres bases. No es `root`. En staging/producción futuros se separarán usuarios DML y DDL; hoy no hay servidor remoto.

### Variables

- `DATABASE_URL`: runtime de la API y CLI de Prisma.
- `TEST_DATABASE_URL`: solo pruebas de integración reales; debe apuntar exactamente a `erp_ht_test`.
- `SHADOW_DATABASE_URL`: solo CLI (`prisma.config.ts`), opcional.

La API no lee `TEST_DATABASE_URL` ni `SHADOW_DATABASE_URL`. Los mensajes de validación no incluyen clave, usuario, host ni nombre de base.

### Cliente único por proceso

`createDatabase` vive en `src/infrastructure/database/`, se instancia una vez en `server.ts` y se inyecta el `probe` en `createApp`. No hay singleton de módulo ni pool por request. El adaptador es `@prisma/adapter-mariadb` 7.10.1 (sin `mysql2`).

### Health

- `GET /api/v1/health/live`: sin MySQL.
- `GET /api/v1/health/ready`: `SELECT 1` con tope de 2 s; 503 Problem Details si falla, sin detalles de conexión.

En desarrollo el proceso puede escuchar aunque MySQL no responda al arrancar. En producción falla una sola vez y no escucha.

### Migraciones diferidas

Sin modelos en el schema, no se ejecuta `migrate dev` ni se versiona una migración vacía. La primera migración real corresponde al Core (fase 0.7.2). La shadow se precrea para no exigir `CREATE DATABASE` al usuario de aplicación.

### Testing y CI

`npm test` excluye `tests/db/`. `npm run test:db` exige `TEST_DATABASE_URL` y la guarda de destino (`erp_ht_test`, host local/CI, no `root`, distinto host/puerto/base que `DATABASE_URL`). El job `persistence` de GitHub Actions usa un servicio efímero `mysql:8.4` con `DATABASE_URL` → `erp_ht_dev` (sin conectar) y `TEST_DATABASE_URL` → `erp_ht_test`; no es la arquitectura de despliegue del ERP.

## Alternativas descartadas

- Reutilizar el MySQL 8.0 del puerto 3306: mezcla proyectos y no es la versión aprobada.
- `DATABASE_URL` solo en el CLI y otro formato para la API: duplica configuración.
- Singleton global de Prisma: complica el aislamiento en pruebas.
- Testcontainers/Docker local: fuera de alcance (ARQ-10).
- `overrides` de Effect para el aviso del CLI: Prisma 7 estable aún fija `effect@3.20.0`.

## Consecuencias

- Instalación y ciclo de vida: `brew install mysql@8.4` + `scripts/mysql-erp.sh` (`init` / `start` / `stop` / `status`). No `brew services` ni `brew link --force`.
- El contrato OpenAPI pasa a 0.2.0 con `/health/ready`; el frontend ya lo sincronizó (`api:sync` / provenance con el commit del backend). La UI sigue usando liveness; la integración real comprueba también readiness.
- Sin modelos, `test:db` comprueba conectividad, `SELECT DATABASE()` = `erp_ht_test` y `VERSION()` 8.4.
