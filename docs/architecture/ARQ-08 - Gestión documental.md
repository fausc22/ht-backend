---
id: ARQ-08
titulo: Gestión documental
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

# ARQ-08 - Gestión documental

> Decisiones de diseño aprobadas; implementación y validaciones pendientes. Las propuestas de detalle no constituyen requisitos empresariales confirmados.

## Almacenamiento
Servicio documental central, archivos privados en VPS mediante adaptador compatible con proveedor futuro. MySQL almacena metadatos, no blobs: empresa, clave opaca, nombre original, MIME, tamaño, checksum SHA-256, categoría, versión, autor y fecha. Vínculos autorizados a entidades, integridad y aislamiento empresarial. Descargas mediante backend, no URLs públicas permanentes. Directorios persistentes separados por entorno y fuera de releases.

## Seguridad y consistencia
Validar extensión y contenido real, tamaño y ruta; nombres generados; cuarentena y análisis antimalware (ClamAV candidato), fail closed si análisis no disponible. Restringir previews y ejecución; proteger contra traversal y archivos comprimidos maliciosos. Estados de carga y recuperación idempotente: disco y MySQL no comparten ACID. Escritura temporal y promoción controlada, limpieza de huérfanos con gracia. Respaldos coordinados y pruebas de integridad.

## Documentos
Puppeteer + Handlebars mediante worker, PDF-lib bajo demanda. Plantillas centralizadas, versionadas y personalizables por empresa mediante datos controlados; no HTML arbitrario ejecutable. Aislar Chromium y limitar concurrencia/red. Documentos definitivos inmutables junto con datos fuente y versión de plantilla; borradores regenerables. Versionado selectivo, retención por categoría y expiración de temporales; obligaciones fiscales y legales pendientes.

## Intercambio
ExcelJS, csv-parse/stringify y Zod. Importar: carga → validación → detección duplicados → vista previa → autorización → revalidación worker → informe. Definir atomicidad o parcialidad por tipo; no omitir reglas de dominio. Exportar PDF/XLSX/CSV con permisos, consistencia y prevención de inyección de fórmulas. Centro documental con búsqueda de metadatos. OCR y Google Drive funcional postergados.

## Testing
Archivos maliciosos, interrupciones, tamaños, permisos, checksum, PDFs definitivos, importación repetida y restauración. Dimensionar disco y retención tras relevamiento.

## Documentos relacionados
- [[ARQ-01 - Arquitectura general]]
- [[ARQ-06 - API e integraciones]]
- [[ARQ-07 - Procesos asincrónicos y eventos]]
- [[ARQ-09 - Testing y calidad]]
- [[ARQ-10 - Infraestructura y DevOps]]
