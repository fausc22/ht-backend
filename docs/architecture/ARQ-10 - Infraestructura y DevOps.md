---
id: ARQ-10
titulo: Infraestructura y DevOps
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

# ARQ-10 - Infraestructura y DevOps

> Decisiones de diseño aprobadas; implementación y validaciones pendientes. Las propuestas de detalle no constituyen requisitos empresariales confirmados.

## Infraestructura
Única contratación adicional: VPS 4 vCPU/8 GB inicialmente, Ubuntu 24.04 LTS, escalar según mediciones. Caddy TLS, PM2, MySQL privado. Next.js también en VPS; sin Vercel. Producción `erp.htsemillas.com`, staging `staging.erp.htsemillas.com`; Caddy envía `/api/v1` a Express, resto a Next.js. Dominios bajo htsemillas.com. Cookies host-only por entorno. Staging bajo demanda, con datos/configuración persistentes, límites de recursos y secretos separados. Un host es punto único de fallo.

```text
/opt/erp/
  production/ {releases,current,config,storage,logs}
  staging/    {releases,current,config,storage,logs}
  scripts/    {deploy,rollback,backup,restore,healthcheck}
```

## Despliegue
Cuatro procesos PM2 por entorno: frontend, API, worker, scheduler. Usuarios Linux y credenciales separados; staging restringido. Releases inmutables por commit, current symlink, config y archivos persistentes. GitHub Actions staging automático al desplegar (activar entorno para pruebas), producción con autorización manual; compilar fuera del VPS si cuota permite. Mantener manifiesto de versiones compatibles frontend/backend y migraciones. Healthchecks, rollback de código; no restaurar base a ciegas tras nuevas operaciones. Expand-contract y migraciones correctivas.

## Respaldos y recuperación
Restic cifrado, Rclone, backup MySQL completo diario y binlogs frecuentes; destino preferido Workspace existente sujeto a autorización, capacidad y protección contra borrado. Respaldos coordinados de archivos, base y configuración; verificar integridad y restauración mensual. RPO objetivo 15 minutos y RTO 4 horas, no garantías; frecuencia de archivos críticos coherente con RPO, recuperación PITR probada. Objetivo 3-2-1 pendiente de validación, snapshots no sustituyen copias externas. Custodia independiente de claves.

## Operación
UFW, SSH claves, sin root directo, túneles SSH para DB, Fail2ban, WireGuard futuro. Monitoreo esencial antes de producción. Runbooks versionados para deploy, rollback, restore, caída VPS/API, workers, disco, rotación secretos y ARCA. Limitar Chromium, importaciones y compilaciones; medir CPU/RAM/disco. Pendientes: proveedor, capacidad, cuotas y pruebas de recuperación.

## Documentos relacionados
- [[ARQ-01 - Arquitectura general]]
- [[ARQ-08 - Gestión documental]]
- [[ARQ-09 - Testing y calidad]]
- [[ARQ-11 - Seguridad y observabilidad]]
- [[ARQ-12 - Arquitectura de migración]]
