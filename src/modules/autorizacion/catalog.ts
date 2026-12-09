/**
 * Typed Core permission catalog. Application code owns these codes.
 * Global technical privilege is not a catalog permission: it lives in
 * `administradores_tecnicos`.
 */
export const CORE_PERMISSIONS = [
  {
    code: 'empresas.consultar',
    description: 'Consultar datos de la empresa del contexto autorizado.',
  },
  {
    code: 'usuarios.consultar',
    description: 'Consultar usuarios vinculados a la empresa del contexto.',
  },
  {
    code: 'usuarios.administrar',
    description: 'Administrar usuarios vinculados a la empresa del contexto.',
  },
  {
    code: 'membresias.consultar',
    description: 'Consultar membresías de la empresa del contexto.',
  },
  {
    code: 'membresias.administrar',
    description: 'Administrar membresías de la empresa del contexto.',
  },
  {
    code: 'roles.consultar',
    description: 'Consultar roles de la empresa del contexto.',
  },
  {
    code: 'roles.administrar',
    description: 'Administrar roles de la empresa del contexto.',
  },
  {
    code: 'permisos.consultar',
    description: 'Consultar el catálogo de permisos visibles en la empresa.',
  },
  {
    code: 'auditoria.consultar',
    description: 'Consultar eventos de auditoría de la empresa (Fase 0.7.5).',
  },
] as const;

export type CorePermissionCode = (typeof CORE_PERMISSIONS)[number]['code'];

export const CORE_PERMISSION_CODES: readonly CorePermissionCode[] = CORE_PERMISSIONS.map(
  (entry) => entry.code,
);

export const CORE_PERMISSION_CODE_SET: ReadonlySet<string> = new Set(CORE_PERMISSION_CODES);

export function isCorePermissionCode(value: string): value is CorePermissionCode {
  return CORE_PERMISSION_CODE_SET.has(value);
}
