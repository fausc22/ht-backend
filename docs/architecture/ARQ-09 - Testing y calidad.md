---
id: ARQ-09
titulo: Testing y calidad
proyecto: ERP HT Semillas - Mahonega
version: "1.0"
estado: arquitectura-aprobada
fecha_creacion: 2026-11-19
tags:
  - erp
  - arquitectura
  - htsemillas
  - mahonega
---

# ARQ-09 - Testing y calidad

> Decisiones de diseño aprobadas; implementación y validaciones pendientes. Las propuestas de detalle no constituyen requisitos empresariales confirmados.

## Estrategia
Vitest unitario, Supertest integración con MySQL real independiente, Playwright E2E para circuitos críticos. React Testing Library y MSW cuando corresponda, Faker para fixtures, fast-check para invariantes financieras, contables y comerciales. Storybook para Design System. Cobertura V8; umbrales progresivos basados en riesgo, no porcentaje arbitrario. TDD selectivo para reglas críticas.

## Entornos y escenarios
Desarrollo local, test reconstruible automáticamente, staging y producción separados. Guardas contra ejecutar scripts destructivos fuera de test. Datos ficticios reproducibles. Verificar transacciones, rollback, idempotencia, concurrencia, importes, balance de asientos, stock, permisos cruzados, documentos, integraciones inciertas y recuperación. Nunca usar credenciales reales en CI.

## Calidad del código
TypeScript strict, ESLint, Prettier, Husky, lint-staged, commitlint y dependency-cruiser. Conventional Commits. GitHub Actions con lint, typecheck, pruebas, build y validación de contratos; oasdiff cuando exista contrato estable. PR y checks antes de promoción; durante etapa inicial una rama, luego staging y main. Resolver aprobación manual compatible con trabajo individual y plan gratuito.

## Metodología
Kanban GitHub Projects/Issues, documentación Obsidian, funcionalidades verticales: criterio de aceptación → contrato → pruebas → backend → frontend → validación. Instrucciones AGENTS.md, CLAUDE.md y reglas Cursor por repositorio sin duplicar fuentes; revisión cruzada de IA y validación humana. No compartir secretos ni registros reales con agentes.

## Definition of Done
Reglas verificadas, tenant y permisos, validación, errores, transacciones e idempotencia según riesgo, auditoría, interfaz responsive, contratos y docs actualizados, pruebas y checks verdes, aceptación funcional cuando corresponda. Incorporar herramientas progresivamente; no configurar proyectos todavía.

## Documentos relacionados
- [[ARQ-01 - Arquitectura general]]
- [[ARQ-07 - Procesos asincrónicos y eventos]]
- [[ARQ-08 - Gestión documental]]
- [[ARQ-10 - Infraestructura y DevOps]]
- [[ARQ-11 - Seguridad y observabilidad]]
