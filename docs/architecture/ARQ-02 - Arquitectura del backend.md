---
id: ARQ-02
titulo: Arquitectura del backend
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

# ARQ-02 - Arquitectura del backend

> Decisiones de diseño aprobadas; implementación y validaciones pendientes. Las propuestas de detalle no constituyen requisitos empresariales confirmados.

## Diseño modular
Organización por dominio, no por capas globales. Inglés para identificadores técnicos y español para conceptos de negocio. Express como transporte; controladores delgados; servicios aplican reglas; repositorios encapsulan persistencia; Zod valida contratos.

```text
backend/
  prisma/
  scripts/
  tests/
  src/
    config/
    core/
    infrastructure/
    shared/
    modules/
      empresas/
      usuarios/
      terceros/
      productos/
      ventas/
      compras/
      inventario/
      tesoreria/
      cuenta-orden/
      exportaciones/
      reportes/
      contabilidad/
    workers/
    app.ts
    server.ts
```

Cada módulo podrá contener routes, controller, service, repository, schemas, types, events y tests según necesidad; no imponer archivos vacíos ni abstracciones CRUD artificiales. Publicar servicios explícitos; prohibir acceso directo a repositorios internos ajenos y dependencias circulares. Shared solo para utilidades realmente transversales. dependency-cruiser y ESLint verificarán límites.

## Consistencia
Operaciones críticas entre módulos comparten el mismo cliente transaccional Prisma. El servicio orquestador controla la transacción; no abrir transacciones independientes dentro de módulos participantes. No ejecutar llamadas externas dentro de transacciones. Auditoría y outbox se escriben atómicamente cuando corresponda. Los errores de negocio se traducen a RFC 9457 en la frontera HTTP.

## Operación
API, worker y scheduler son procesos independientes del mismo repositorio. Configuración validada al iniciar; cierre ordenado, timeouts, límites de carga y logs Pino correlacionados. No exponer scripts administrativos vía HTTP. Inyección de adaptadores para tests, sin contenedor DI obligatorio.

## Pendientes
Límites definitivos de dominios y flujos transaccionales según reglas del cliente; versiones y convenciones detalladas al inicializar.

## Documentos relacionados
- [[ARQ-01 - Arquitectura general]]
- [[ARQ-03 - Autenticación y autorización]]
- [[ARQ-04 - Persistencia y multiempresa]]
