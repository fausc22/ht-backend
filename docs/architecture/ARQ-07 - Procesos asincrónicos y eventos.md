---
id: ARQ-07
titulo: Procesos asincrónicos y eventos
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

# ARQ-07 - Procesos asincrónicos y eventos

> Decisiones de diseño aprobadas; implementación y validaciones pendientes. Las propuestas de detalle no constituyen requisitos empresariales confirmados.

## Procesos
API, worker y scheduler independientes mediante PM2 por entorno. Cola persistente MySQL sin Redis/BullMQ. Utilizar trabajo síncrono transaccional para operaciones cuya consistencia inmediata es obligatoria; asincronía para PDF, correo, importaciones, exportaciones, reportes y conciliaciones externas.

## Cola
Estados PENDING, PROCESSING, COMPLETED, RETRY, FAILED. Prioridad, intentos, próxima ejecución, lease, identificador de empresa, correlationId y payload versionado. Reclamar mediante transacción corta y SELECT FOR UPDATE SKIP LOCKED; no mantener locks durante procesamiento externo. Recuperar leases vencidos, usar fencing/heartbeat cuando corresponda. Garantía al menos una vez, consumidores idempotentes, backoff con jitter, clasificación de fallos y evitar inanición por prioridad. Reintentos manuales autorizados y auditados.

## Eventos
Eventos tipados, versionados, en pasado; distinguir evento de comando. Transactional Outbox persistido con cambio de negocio cuando sea necesario; despacho y deduplicación por consumidor. No duplicar mecanismos de cola y outbox sin justificación. No usar eventos para reemplazar toda comunicación directa.

## Scheduler y UI
node-cron activa programación persistente y registra tareas sin ejecutar trabajo pesado. Identificador único por ejecución, recuperación de ejecuciones omitidas y control de concurrencia. Centro de tareas con progreso medible, estado y contexto empresarial; notificaciones persistentes y lectura. Polling TanStack Query inicialmente; SSE bajo necesidad.

## Verificación
Probar concurrencia, caídas, expiración de leases, reintentos, rollback de outbox, deduplicación y recuperación. Límites y frecuencias se determinan por carga real. Backups no deben depender exclusivamente del scheduler del ERP.

## Documentos relacionados
- [[ARQ-01 - Arquitectura general]]
- [[ARQ-05 - Arquitectura del frontend]]
- [[ARQ-06 - API e integraciones]]
- [[ARQ-08 - Gestión documental]]
- [[ARQ-09 - Testing y calidad]]
