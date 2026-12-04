---
id: ARQ-11
titulo: Seguridad y observabilidad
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

# ARQ-11 - Seguridad y observabilidad

> Decisiones de diseño aprobadas; implementación y validaciones pendientes. Las propuestas de detalle no constituyen requisitos empresariales confirmados.

## Seguridad
OWASP ASVS y Top 10 como referencias, no certificación. Helmet, CSP ajustada, CSRF, límites de solicitudes, validaciones Zod, SQL parametrizado, aislamiento multiempresa y controles sobre archivos. MFA administrativo desde producción. Clasificar operaciones: consulta, habitual, sensible (confirmación), crítica (reautenticación y justificación). Doble aprobación solo si reglas funcionales lo exigen. Secretos en archivos protegidos y GitHub Secrets; certs por empresa/entorno, rotación y custodia independiente.

## Auditoría
Registro append-only desde aplicación, con empresa, actor, entidad, acción, fecha, resultado, correlationId, cambios antes/después cuando corresponda y justificación. Escribir junto a transacción crítica; denegaciones y fallos registrados separadamente. No guardar contraseñas, tokens ni datos sensibles innecesarios. Centro de auditoría filtrable y exportación autorizada. DBA podría manipular datos: no afirmar inmutabilidad absoluta; proteger copias externas.

## Observabilidad
Pino JSON y correlationId propagado a jobs; rotación y redacción. Netdata recursos, Sentry Free excepciones (sin PII), Uptime Kuma servicios internos, UptimeRobot Free disponibilidad externa sujeto a términos, prom-client métricas privadas (no almacena histórico por sí mismo). Liveness/readiness, diagnóstico interno, heartbeat scheduler/worker. Medir latencia, 5xx, conexiones/deadlocks, colas, integraciones, disco y edad de backups. Telegram privado y correo de respaldo, deduplicar alertas. Panel técnico esencial antes de producción, avanzado progresivo.

## DevSecOps e incidentes
Gitleaks, Dependabot, Semgrep Community y OWASP ZAP en staging autorizado; triage de npm audit. No auto despliegue de dependencias. Severidad P1 caída/pérdida/filtración; P2 circuito principal bloqueado; P3 secundarios; P4 menores. Runbooks, causa raíz y prueba de regresión. Retención propuesta logs 30 días, errores 90, seguridad 12 meses, métricas según capacidad; auditoría comercial/fiscal según obligaciones. Umbrales y cuotas pendientes de medición. No exponer paneles ni métricas públicas.

## Documentos relacionados
- [[ARQ-01 - Arquitectura general]]
- [[ARQ-09 - Testing y calidad]]
- [[ARQ-10 - Infraestructura y DevOps]]
- [[ARQ-12 - Arquitectura de migración]]
