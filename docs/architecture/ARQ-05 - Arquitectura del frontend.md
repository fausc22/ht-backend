---
id: ARQ-05
titulo: Arquitectura del frontend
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

# ARQ-05 - Arquitectura del frontend

> Decisiones de diseño aprobadas; implementación y validaciones pendientes. Las propuestas de detalle no constituyen requisitos empresariales confirmados.

## Experiencia de usuario
ERP empresarial moderno y minimalista, desktop-first responsive tablet/móvil, modo claro y oscuro, logo y acentos por empresa, dashboard por rol, sidebar colapsable, búsqueda global, favoritos y atajos. Español argentino preparado para i18n. Páginas completas para operaciones complejas y modales para simples. Tablas con filtros avanzados, paginación servidor, columnas configurables y exportación autorizada. Objetivo WCAG 2.2 AA sujeto a verificación.

## Stack y responsabilidades
Next.js App Router, Ant Design para componentes, Tailwind para layout, TanStack Query para estado remoto, React Hook Form con Zod para formularios (sin doble estado AntD), React local para UI, URL para filtros, Zustand solo si aparece necesidad. Day.js, Lucide, Recharts cuando corresponda. Design System propio y Storybook progresivo. Express conserva reglas de negocio; no duplicarlas en Server Actions.

```text
frontend/src/
  app/ (auth y erp)
  features/ (por dominio)
  components/ (ui, layouts, forms, tables, feedback)
  lib/ (api, auth, utils)
  providers/
  hooks/
  stores/
  types/
  config/
  theme/
```

## Datos y seguridad
Cliente generado desde OpenAPI vía openapi-typescript/openapi-fetch. Claves de caché incluyen empresa; limpiar al cerrar sesión y evitar mostrar datos de empresa anterior al cambiar contexto. No cachear respuestas privadas en Next.js o service worker. Confirmación financiera solo tras respuesta del servidor. Formatear moneda es-AR sin pérdida decimal. Permisos de UI complementan, no sustituyen, backend.

## PWA
Instalable, online-only: detectar falta de conexión, indicar indisponibilidad y permitir reintento seguro. Sin cola offline, sincronización ni operaciones financieras locales. Serwist sujeto a compatibilidad; evaluar cuando se implemente. Probar navegación móvil, accesibilidad y formularios críticos.

## Documentos relacionados
- [[ARQ-01 - Arquitectura general]]
- [[ARQ-03 - Autenticación y autorización]]
- [[ARQ-04 - Persistencia y multiempresa]]
- [[ARQ-06 - API e integraciones]]
- [[ARQ-07 - Procesos asincrónicos y eventos]]
