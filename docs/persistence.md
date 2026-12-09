# Persistencia — operación local

Guía operativa de la fase 0.7.1. Decisión: [ADR-006](decisions/ADR-006-persistencia-local.md).

## Requisitos

- Node `24.11.0` (`nvm use` en `backend/`).
- MySQL **8.4 LTS** del ERP en `127.0.0.1:3307`, con datadir propio (`/opt/homebrew/var/erp-ht-mysql`).
- El MySQL 8.0 del puerto **3306** no se usa ni se modifica.

## Instalación (una vez)

```bash
brew install mysql@8.4
# No usar brew link --force ni brew services start mysql@8.4 (chocaría con el 8.0).
backend/scripts/mysql-erp.sh init
```

`init` crea el datadir y deja `root` sin clave solo por socket de esta instancia. El backend no usa `root`.

Bases y usuario (como administrador de la instancia 3307, tras el primer `start`):

```sql
CREATE DATABASE erp_ht_dev CHARACTER SET utf8mb4 COLLATE utf8mb4_0900_ai_ci;
CREATE DATABASE erp_ht_test CHARACTER SET utf8mb4 COLLATE utf8mb4_0900_ai_ci;
CREATE DATABASE erp_ht_shadow CHARACTER SET utf8mb4 COLLATE utf8mb4_0900_ai_ci;
CREATE USER 'erp_ht_local'@'127.0.0.1' IDENTIFIED BY 'elegir-una-clave-local';
GRANT ALL PRIVILEGES ON erp_ht_dev.* TO 'erp_ht_local'@'127.0.0.1';
GRANT ALL PRIVILEGES ON erp_ht_test.* TO 'erp_ht_local'@'127.0.0.1';
GRANT ALL PRIVILEGES ON erp_ht_shadow.* TO 'erp_ht_local'@'127.0.0.1';
FLUSH PRIVILEGES;
```

No pegar la clave real en el chat, en Git ni en la documentación.

## Arranque y parada de MySQL 8.4

```bash
backend/scripts/mysql-erp.sh start
backend/scripts/mysql-erp.sh stop
backend/scripts/mysql-erp.sh status
```

Config: [`mysql/my-erp-ht.cnf`](../mysql/my-erp-ht.cnf) (`port=3307`, `mysqlx=0`, UTF-8, UTC).

## Variables de entorno

Copiar `.env.example` a `.env` y completar (solo en `.env`, gitignored):

| Variable              | Quién la lee      | Destino         |
| --------------------- | ----------------- | --------------- |
| `DATABASE_URL`        | API + Prisma CLI  | `erp_ht_dev`    |
| `TEST_DATABASE_URL`   | `npm run test:db` | `erp_ht_test`   |
| `SHADOW_DATABASE_URL` | Solo Prisma CLI   | `erp_ht_shadow` |

```text
DATABASE_URL=mysql://erp_ht_local:...@127.0.0.1:3307/erp_ht_dev
TEST_DATABASE_URL=mysql://erp_ht_local:...@127.0.0.1:3307/erp_ht_test
SHADOW_DATABASE_URL=mysql://erp_ht_local:...@127.0.0.1:3307/erp_ht_shadow
```

## DBeaver

Conexión nueva (no tocar las del MySQL 8.0):

| Campo    | Valor          |
| -------- | -------------- |
| Nombre   | ERP HT — Local |
| Host     | `127.0.0.1`    |
| Puerto   | `3307`         |
| Usuario  | `erp_ht_local` |
| Password | la del `.env`  |
| Base     | `erp_ht_dev`   |

## Arranque de la API

```bash
nvm use
npm ci
npm run prisma:generate
npm run dev
```

- `GET /api/v1/health/live` → proceso HTTP vivo (sin MySQL).
- `GET /api/v1/health/ready` → 200 si `SELECT 1` responde a tiempo; 503 Problem Details si no.

En desarrollo el servidor puede escuchar aunque MySQL esté caído; `/ready` queda en 503. En producción el proceso no escucha si el probe inicial falla.

## Pruebas

```bash
npm test                 # sin MySQL; excluye tests/db
npm run test:db          # exige TEST_DATABASE_URL → erp_ht_test
```

La guarda exige `erp_ht_test`, host local/CI, no `root`, y rechaza el mismo host/puerto/base que `DATABASE_URL`. No confía solo en `NODE_ENV=test`.

## Prisma Client

```text
src/infrastructure/database/   url, client, guard, errors
src/generated/prisma/          salida de prisma generate (gitignored)
```

Un handle por proceso (`createDatabase`), inyectado desde `server.ts`. Pool: 5 conexiones, `connectTimeout` 5 s, sesión UTC (`timezone: 'Z'`).

## Migraciones (cuando existan modelos — fase 0.7.2)

| Comando          | Uso                             | Riesgo                               |
| ---------------- | ------------------------------- | ------------------------------------ |
| `migrate dev`    | Crear migración en desarrollo   | Resetea la shadow (`erp_ht_shadow`)  |
| `migrate deploy` | Aplicar migraciones versionadas | Preferido en CI/staging/prod         |
| `migrate status` | Estado                          | Lectura                              |
| `migrate diff`   | Drift                           | Lectura                              |
| `migrate reset`  | Vacía y reaplica                | Solo con guarda sobre `erp_ht_test`  |
| `db push`        | Prototipo sin historial         | No sustituye migraciones productivas |

El Core de identidad ya tiene migración versionada. No inventar tablas comerciales ni usar `db push`. Detalle: [core-model.md](core-model.md).

## Diagnóstico

1. ¿Escucha 3307? `backend/scripts/mysql-erp.sh status` o `lsof -nP -iTCP:3307 -sTCP:LISTEN`
2. ¿El `.env` apunta a 3307 y a `erp_ht_dev`?
3. ¿`/health/live` es 200 y `/ready` es 503? → HTTP bien, MySQL no.
4. Los logs no deben mostrar la URL completa ni la clave.

## Limitaciones

- En local, el mismo usuario `erp_ht_local` sirve a app, migraciones y tests; la guarda evita que `test:db` escriba en `erp_ht_dev`. En producción se revisarán privilegios separados.
- Core de identidad/RBAC, sesiones y `eventos_auditoria` migrados; autenticación 0.7.3; autorización 0.7.4; ABM/auditoría 0.7.5.
- Sin aislamiento multiempresa en consultas (no hay tablas).
- Sin sync automático del contrato OpenAPI hacia el frontend.
- El aviso de `effect` en el CLI de Prisma permanece documentado en `docs/dependencies.md`.
