---
id: ARQ-12
titulo: Arquitectura de migración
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

# ARQ-12 - Arquitectura de migración

> Decisiones de diseño aprobadas; implementación y validaciones pendientes. Las propuestas de detalle no constituyen requisitos empresariales confirmados.

## Alcance
Analizar sistemas actuales de HT Semillas y Mahonega y sistema anterior si recuperable. Motor, versión, estructura y volumen desconocidos. Objetivo: todo historial recuperable y validado, sin garantizar completitud. Ingeniería inversa antes del modelo relacional definitivo. No modificar originales ni acceder sin autorización.

## Relevamiento
Copias restauradas aisladas, SHA-256, cifrado y acceso autorizado. Inventariar tablas, columnas, PK/FK, índices, vistas, triggers, procedimientos, volúmenes, archivos y reglas de aplicaciones C#. DBeaver Community; TypeScript principal, mysql2/mssql según motor, Python/pandas y DuckDB auxiliares. No bases reales en Git, IA ni CI. Compatibilidad del motor con equipo local pendiente.

## ETL
Extraer → área intermedia protegida → transformar → validar → cargar → conciliar. Scripts versionados en `scripts/migration/{adapters,extractors,transformers,validators,loaders,reconciliation,mappings,reports,tests}`. Lotes, sistema/tabla/clave origen y versión, mapeos reproducibles, idempotencia, checkpoints y reportes. Detectar duplicados, huérfanos, nulos, estados/fechas/unidades y diferencias monetarias; no corregir silenciosamente. Coincidencias confiables (CUIT validado, etc.), revisión manual ambigua, vínculos por empresa independientes.

## Historia y estado operativo
Separar maestros, historial consultable y saldos conciliados. No reejecutar efectos históricos sobre saldos iniciales. Estrategia contable con +CONTAR y Carlos. Cargar dependencias: configuración, maestros, documentos, movimientos, estado operativo y conciliación. Orden definitivo según fuentes. Conciliar conteos y mapeos, stocks por dueño/depósito/lote, cuentas corrientes por moneda/tercero, fondos, cheques, impuestos y asientos. Diferencias justificadas y aceptadas por responsables.

## Corte y aceptación
Ensayos reproducibles, medición, aceptación de cliente, fecha de corte, congelar escrituras antiguas, extracción final, carga, conciliación y autorización go/no-go. Plan de reversión antes de nuevas operaciones; después, conciliación controlada sin perder movimientos. Conservar originales y consulta histórica cuando posible; evitar doble operación prolongada. Pruebas de transformación, integridad, precisión, aislamiento, idempotencia, interrupción y conciliación. Documentar diccionario, mapeos, excepciones y resultados. No prometer fechas ni histórico completo antes de inspección.

## Documentos relacionados
- [[ARQ-01 - Arquitectura general]]
- [[ARQ-10 - Infraestructura y DevOps]]
- [[ARQ-11 - Seguridad y observabilidad]]
