# Normas comunes del ERP

## Autoridad y alcance

Arquitectura v1.0 aprobada; requerimientos empresariales aún pendientes de validación. Dos repositorios Git independientes, npm, sin monorepo ni paquete compartido. Obsidian es la fuente de diseño; docs/architecture conserva una instantánea de referencia, no una segunda fuente editable. Ante contradicciones, detenerse y pedir decisión. No inventar requisitos, permisos reales, reglas fiscales ni modelos comerciales. La fase actual permite fundaciones locales y Core mínimo previa aprobación; no migrar datos reales ni desarrollar circuitos comerciales.

## Flujo de trabajo

1. Leer AGENTS.md, las reglas pertinentes y documentos relacionados antes de proponer cambios.
2. Inspeccionar estado Git y archivos existentes; preservar cambios del usuario. Presentar plan, archivos afectados, riesgos y pruebas; esperar aprobación para cambios relevantes.
3. Implementar en incrementos pequeños, sin refactorizaciones ajenas. No ejecutar comandos destructivos, instalaciones globales, commits, pushes, despliegues ni migraciones sin autorización específica.
4. Ejecutar comprobaciones disponibles; reportar comandos, resultados, fallos y pendientes. No afirmar que se ejecutaron pruebas inexistentes.
5. Documentar decisiones nuevas mediante ADR aprobado; actualizar contratos y pruebas junto con el cambio.

## Restricciones

Única contratación adicional: VPS. Servicios gratuitos sujetos a licencia comercial, cuotas y aprobación; nunca habilitar sobrecostos. Sin Docker, Redis, BullMQ, Kafka, microservicios, Kubernetes ni event sourcing generalizado. Incorporar herramientas cuando exista necesidad. No exponer secretos, datos reales, certificados, respaldos ni credenciales a Git, logs o IA. Usar fixtures sintéticos. No acceder a otros proyectos. TypeScript strict; nombres técnicos en inglés, dominio en español; interfaz es-AR. Evitar any, casts injustificados, abstracciones especulativas y duplicación.

## Entrega

main durante desarrollo inicial; staging y main al preparar producción. Staging automático bajo demanda; producción manual. No crear ramas ni publicar cambios sin autorización. Commits convencionales. CI debe comprobar lint, typecheck, tests, build y contratos según disponibilidad. Cada cambio debe contemplar seguridad, aislamiento, errores, pruebas, documentación y aceptación funcional cuando corresponda.

## Contrato HTTP

Detalle y justificación en [ADR-001](decisions/ADR-001-contrato-http.md). Reglas para quien escribe un endpoint:

- Errores esperados: lanzar o pasar a `next` un `httpErrors.*` (`src/core/errors/http-error.ts`). No construir cuerpos de error a mano ni poner datos internos en `detail`. Cualquier otro error sale como 500 genérico.
- Validar siempre con `validate({ body, query, params })` y leer con `getValidated`. No reparsear la petición ni asignar `req.query`. Las claves desconocidas son 422.
- Responder con `sendOk`, `sendCreated` o `sendNoContent`. Colecciones con `paginationQuerySchema` y `buildPageMeta`; cada módulo declara explícitamente sus filtros y su lista de orden permitida.
- BIGINT y DECIMAL se serializan como cadenas.
- Cada endpoint se registra en el compositor OpenAPI (`src/openapi/application-document.ts`; base en `src/core/openapi/document.ts`, contrato `0.5.0`) y se regenera `openapi/openapi.json` con `npm run openapi:generate`. El archivo versionado se revisa en el PR. Cambios aditivos suben la versión menor; un cambio incompatible requiere `/api/v2`.
- Rutas empresariales usan `X-Empresa-Id` y los middleware de `modules/autorizacion`. ABM y auditoría: [administration.md](administration.md).
- `X-Request-ID` es un dato de correlación, nunca de autorización ni de idempotencia.
- Las pruebas de rutas usan aplicaciones sonda (`tests/helpers/probe-app.ts`) que reutilizan el pipeline real; no se agregan endpoints de prueba a la aplicación real.

## Límites de módulos

`npm run architecture` (dependency-cruiser) falla ante ciclos, imports de `modules` desde `config`, `core`, `shared` o `infrastructure`, acceso a internos de otro módulo (solo se permite su `index.ts`), imports de `app.ts` y `server.ts`, de `tests` y de dependencias de desarrollo desde `src/`. Las reglas viven en `dependency-cruiser.config.js`.

## Persistencia

- MySQL 8.4 del ERP en `127.0.0.1:3307`. No usar el MySQL 8.0 compartido del puerto 3306.
- Un `createDatabase` por proceso en `src/infrastructure/database/`, inyectado desde `server.ts`. Sin singleton de módulo.
- `DATABASE_URL` es obligatoria para la API. `TEST_DATABASE_URL` solo para `npm run test:db` y debe apuntar a `erp_ht_test`, distinto de `DATABASE_URL` (guarda explícita; no basta `NODE_ENV=test`).
- `/health/live` no toca MySQL. `/health/ready` hace `SELECT 1` y responde 503 sin filtrar host, puerto ni credenciales.
- No ejecutar `migrate reset` ni operaciones destructivas fuera de `erp_ht_test` autorizado. Migraciones versionadas del Core: ver [core-model.md](core-model.md).
- Guía: [persistence.md](persistence.md). Decisión: [ADR-006](decisions/ADR-006-persistencia-local.md).

## Commits y hooks

Commits en formato Conventional Commits (`feat(core): ...`). Los hooks de Husky se instalan con `npm ci` (script `prepare`). `pre-commit` corre lint-staged y `commit-msg` corre commitlint. No omitirlos con `--no-verify` salvo aprobación expresa. CI corre todas las comprobaciones completas igualmente.
