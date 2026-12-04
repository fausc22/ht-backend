---
id: ARQ-04
titulo: Persistencia y multiempresa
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

# ARQ-04 - Persistencia y multiempresa

> Decisiones de diseño aprobadas; implementación y validaciones pendientes. Las propuestas de detalle no constituyen requisitos empresariales confirmados.

## Modelo
MySQL 8.4 LTS InnoDB, Prisma ORM y Prisma Migrate versionado. Base compartida con aislamiento lógico por empresa; contexto obligatorio en repositorios, restricciones únicas y claves foráneas compuestas donde corresponda. MySQL no ofrece RLS equivalente a PostgreSQL; Prisma no garantiza aislamiento. Probar consultas crudas y relaciones cruzadas. Identidad compartida de terceros y productos mediante TerceroEmpresa y ProductoEmpresa; condiciones comerciales, saldos, precios y stock separados. Depósitos físicos potencialmente compartidos; titularidad, custodia, lotes y disponibilidad diferenciados. Transferencia física no implica transferencia de propiedad.

## Tipos y precisión
BIGINT autoincremental interno; UUID v7 público cuando sea útil. BIGINT y Decimal se serializan como strings sin pérdida. Usar DECIMAL y Prisma.Decimal, nunca float para cálculos financieros. Propuesta de precisiones: dinero (20,4), precio y cantidad (20,6), cotización (20,8), porcentaje (9,6); validar requisitos fiscales. Moneda original, tipo de cambio, fecha/fuente y equivalente funcional; conservar cotización histórica. Instantes UTC, fecha comercial DATE.

## Integridad
ACID, bloqueo optimista por versión para ediciones, pesimista para stock, saldos y secuencias críticas. Transacciones cortas, reintentos acotados ante deadlock, claves únicas para idempotencia. Movimientos financieros y de inventario trazables, reversión/anulación en vez de edición destructiva. Desactivar o eliminar controladamente según ciclo de vida. No event sourcing generalizado.

## Rendimiento y cambios
Índices según empresa y consultas, paginación servidor, evitar N+1, pooling, EXPLAIN ANALYZE y consultas lentas. SQL parametrizado para reportes complejos. Migraciones estructurales reproducibles, staging previo, backups de riesgo y expand-contract. DDL MySQL no siempre reversible transaccionalmente. Prohibir modificaciones manuales no versionadas en producción.

## Pendientes
Esquema definitivo, unidades, impuestos, costos, valuación, saldos iniciales, plan de cuentas, reglas de redondeo y alcance histórico. No generar Prisma schema definitivo antes de ingeniería inversa.

## Documentos relacionados
- [[ARQ-01 - Arquitectura general]]
- [[ARQ-02 - Arquitectura del backend]]
- [[ARQ-03 - Autenticación y autorización]]
- [[ARQ-05 - Arquitectura del frontend]]
- [[ARQ-06 - API e integraciones]]
