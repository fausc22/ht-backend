# Fase 0 — ejecución incremental

- [x] Repositorios remotos creados (informado por el responsable).
- [x] Copiar y revisar documentación y reglas.
- [x] Inspeccionar entorno y validar versiones exactas, licencias y compatibilidad.
- [x] Aprobar plan e inicializar proyecto local.
- [x] Configurar lint, formato, typecheck, testing y CI (workflow definido; su primera ejecución en GitHub está pendiente hasta el primer push).
- [x] Implementar fundaciones transversales del backend (fase 0.2) y verificar integración local.
- [x] Infraestructura de persistencia MySQL/Prisma, readiness y testing aislado (fase 0.7.1).
- [x] Core mínimo de identidad/empresa/permisos (fase 0.7.2; sin autenticación).
- [ ] Demo navegable con datos ficticios.

Backend, 2026-12-03: quedaron inicializados el toolchain, el servidor mínimo y `GET /api/v1/health/live`. Los scripts cubren lint, formato, typecheck, tests y build. Siguen pendientes CI, OpenAPI, rate limit, errores RFC 9457, readiness y la conexión MySQL. El CLI local es MySQL 8.0.44; el motor aprobado sigue siendo 8.4 LTS. No hubo migraciones ni bases creadas.

Backend, 2026-12-03 (fase 0.2): quedaron implementados errores RFC 9457, `X-Request-ID`, validación Zod estricta, sobre `{ data, meta }`, paginación, OpenAPI 3.1 versionado en `openapi/openapi.json`, Scalar solo en desarrollo, rate limiting en memoria, Helmet con HSTS solo en producción, dependency-cruiser, Husky, lint-staged, commitlint y el workflow de GitHub Actions (`.github/workflows/ci.yml`). La decisión está en [ADR-001](decisions/ADR-001-contrato-http.md). Siguen pendientes la primera ejecución de CI en GitHub, el readiness, la conexión MySQL, `trust proxy` con Caddy, sesiones y los módulos de negocio.

Backend, 2026-12-07 (fase 0.7.1): infraestructura de persistencia sin modelos. `PrismaClient` por proceso (`@prisma/adapter-mariadb`), `/health/ready` con `SELECT 1`, `npm run test:db` con guarda (`erp_ht_test`, distinto de `DATABASE_URL`). MySQL 8.4 local en `127.0.0.1:3307` vía `scripts/mysql-erp.sh` (datadir propio; el 8.0.44 en 3306 intacto). CI: job `persistence` con `mysql:8.4` efímero. Sin migraciones (schema vacío). [ADR-006](decisions/ADR-006-persistencia-local.md), [persistence.md](persistence.md).

Backend, 2026-12-07 (fase 0.7.2): primera migración real del Core (`empresas`, `usuarios`, `membresias`, `roles`, `permisos`, pivotes, `administradores_tecnicos`) con FK compuestas que bloquean roles cruzados. Sesión, recuperación y auditoría diferidas. `test:db` cubre integridad física; CI hace `migrate deploy` antes de las pruebas. Sin autenticación ni endpoints. [ADR-007](decisions/ADR-007-core-identidad-rbac.md), [core-model.md](core-model.md).

Backend: configuración Zod, Express, logging, errores, health live/ready, Prisma local, contrato OpenAPI y tests. Frontend: Next, temas, layout, componentes sobre AntD, mocks y contrato tipado. No crear esquema comercial definitivo. No desarrollar ventas, compras, stock, tesorería, Cuenta y Orden, exportaciones ni contabilidad antes del relevamiento. Interrumpir para revisar prioridades cuando lleguen bases o reunión. No contratar VPS ni desplegar todavía.

Criterio de salida: instalación reproducible, comprobaciones verdes, demo local, aislamiento Core probado si se implementó, decisiones y limitaciones documentadas. No prometer fechas sin estimación.
