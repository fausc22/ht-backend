---
id: ARQ-06
titulo: API e integraciones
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

# ARQ-06 - API e integraciones

> Decisiones de diseño aprobadas; implementación y validaciones pendientes. Las propuestas de detalle no constituyen requisitos empresariales confirmados.

## Contratos
REST `/api/v1`, mismo origen por entorno, Zod como fuente de esquemas y OpenAPI generado desde backend. Scalar para documentación (restringida en producción), Bruno para colecciones, openapi-typescript y openapi-fetch para frontend. Publicar contrato versionado y detectar cambios incompatibles en CI. No duplicar tipos manualmente.

Éxito: `{data: ...}`; listas `{data: [], meta: {page,pageSize,total,totalPages}}`; errores RFC 9457 con type, title, status, detail, code y requestId sin detalles internos. HTTP 201 creación, 202 tareas aceptadas, 204 sin cuerpo, 409 conflictos, 422 validación, 429 límites. Acciones de negocio explícitas como confirmar/anular, no PATCH arbitrario de estado. Filtros, orden y tamaño de página permitidos y validados. Contexto empresarial explícito; ruta o header exacto pendiente.

## Integraciones
Adaptadores por proveedor: ARCA, correo (Resend Free), cotizaciones, documentos y Google futuro. Cotizaciones automáticas cuando sea posible, manuales autorizadas y auditadas. No enviar correos reales ni emitir comprobantes reales desde staging. Certificados ARCA separados por CUIT y entorno. Servicios fiscales exactos pendientes de relevamiento.

## Fiabilidad
Timeout, reintento acotado con backoff/jitter solo para fallos transitorios, idempotencia y conciliación. Clave de idempotencia por empresa/operación/actor y huella de payload; rechazar reutilización incompatible. ARCA con respuesta incierta exige consulta/reconciliación antes de reenviar. No mantener transacción MySQL abierta durante llamada externa. Webhooks autenticados y protegidos contra replay. Panel de tareas fallidas y reintentos autorizados.

## Testing
Contratos, adaptadores simulados, compatibilidad, cuotas, timeouts y respuestas ambiguas. Verificar planes gratuitos y proveedores antes de producción; si se agota correo, preservar operaciones principales.

## Documentos relacionados
- [[ARQ-01 - Arquitectura general]]
- [[ARQ-04 - Persistencia y multiempresa]]
- [[ARQ-05 - Arquitectura del frontend]]
- [[ARQ-07 - Procesos asincrónicos y eventos]]
- [[ARQ-08 - Gestión documental]]
