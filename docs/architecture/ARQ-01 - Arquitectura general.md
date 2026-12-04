---
id: ARQ-01
titulo: Arquitectura general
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

# ARQ-01 - Arquitectura general

> Decisiones de diseño aprobadas; implementación y validaciones pendientes. Las propuestas de detalle no constituyen requisitos empresariales confirmados.

## Objetivo y alcance
ERP multiempresa para HT Semillas y Mahonega, con independencia jurídica, comercial y contable, catálogos compartidos controlados y operación centralizada. El diseño funcional permanece sujeto a aceptación del cliente.

## Arquitectura aprobada
Monolito modular, dos repositorios Git independientes (`ht/backend` y `ht/frontend`), npm y lockfiles propios. Backend Express/Node.js LTS/TypeScript strict; frontend Next.js App Router/TypeScript/Ant Design/Tailwind; MySQL 8.4 LTS InnoDB y Prisma. Backend autoridad de negocio y persistencia. REST versionada y OpenAPI como contrato. PWA instalable online-only. Sin monorepo, microservicios, Redis ni Docker inicialmente.

```mermaid
flowchart TD
 U[Usuarios] --> C[Caddy HTTPS]
 C --> F[Next.js]
 C -->|/api/v1| A[Express modular]
 A --> D[(MySQL)]
 W[Worker y Scheduler] --> D
 A --> S[Archivos privados]
 W --> S
 W --> I[Integraciones externas]
 D --> B[Respaldo externo cifrado]
 S --> B
```

## Principios obligatorios
Simplicidad, modularidad, integridad, aislamiento empresarial, seguridad, trazabilidad, automatización, testing y evolución incremental. Una sola contratación adicional: VPS. Los servicios gratuitos se validarán por licencia comercial y cuotas; no activar pagos sin autorización.

## Dominios funcionales
Core multiempresa; usuarios y permisos; terceros/CRM; productos; ventas; compras; inventario; tesorería; cuenta y orden; exportaciones; reportes; contabilidad e impuestos. Cada entidad tendrá un módulo propietario; reglas definitivas pendientes de validación.

## Evolución
Fundaciones locales → core → funcionalidades verticales → preparación productiva → migración y estabilización. Una rama inicial; staging y main permanentes antes de producción. No iniciar configuración ni cerrar esquema sin relevamiento. Versiones exactas pendientes de compatibilidad. Decisiones importantes se registrarán en ADR.

## Documentos relacionados
- [[ARQ-02 - Arquitectura del backend]]
- [[ARQ-03 - Autenticación y autorización]]
- [[ARQ-04 - Persistencia y multiempresa]]
- [[ARQ-05 - Arquitectura del frontend]]
- [[ARQ-06 - API e integraciones]]
- [[ARQ-07 - Procesos asincrónicos y eventos]]
- [[ARQ-08 - Gestión documental]]
- [[ARQ-09 - Testing y calidad]]
- [[ARQ-10 - Infraestructura y DevOps]]
- [[ARQ-11 - Seguridad y observabilidad]]
- [[ARQ-12 - Arquitectura de migración]]
