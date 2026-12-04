---
id: ARQ-03
titulo: Autenticación y autorización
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

# ARQ-03 - Autenticación y autorización

> Decisiones de diseño aprobadas; implementación y validaciones pendientes. Las propuestas de detalle no constituyen requisitos empresariales confirmados.

## Identidad
Usuario global con membresías por empresa; catálogo de permisos definido por desarrollo y roles configurables por empresa. Superadministrador técnico y administradores empresariales separados. No registro público. Acceso consolidado requiere permiso explícito; la administración técnica no implica automáticamente acceso comercial.

## Sesiones
Email y contraseña, Argon2id, identificador opaco aleatorio de alta entropía almacenado como hash en MySQL. Cookie host-only HttpOnly, Secure y SameSite adecuado; sin tokens en localStorage ni JWT como mecanismo principal. Rotar sesión al autenticar o elevar privilegios; revocación por dispositivo, cambio de contraseña y bloqueo. Recuperación por token temporal de un solo uso almacenado como hash. Limitar intentos y evitar enumeración de usuarios. Propuestas: 12 caracteres mínimos, 60 minutos de inactividad y 12 horas máximas; ajustar tras validar jornadas y política de contraseñas.

## MFA
TOTP obligatorio para administradores antes de producción, opcional para otros usuarios. Esta decisión reemplaza la postergación inicial. Secretos TOTP cifrados, códigos de recuperación protegidos mediante hash, enrolamiento y recuperación auditados. Google Workspace SSO futuro, no requisito inicial.

## Autorización
Cada solicitud valida sesión, membresía activa, empresa explícita, permiso y alcance de recurso. El selector de empresa no sustituye controles del servidor; evitar cruces entre pestañas. Aplicar a búsquedas, reportes, descargas, workers y exportaciones. Denegar por defecto. Revalidar permisos en operaciones diferidas según su naturaleza.

## Protección y pruebas
Mismo origen por entorno a través de Caddy; CSRF mediante token y/o validación robusta de origen, no confiar solo en SameSite. Probar revocación, expiración, MFA, escalamiento de privilegios, acceso cruzado y manipulación de identificadores. Matriz definitiva y procedimientos de recuperación sujetos a validación.

## Documentos relacionados
- [[ARQ-01 - Arquitectura general]]
- [[ARQ-02 - Arquitectura del backend]]
- [[ARQ-04 - Persistencia y multiempresa]]
- [[ARQ-05 - Arquitectura del frontend]]
