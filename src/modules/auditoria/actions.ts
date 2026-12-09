/** Stable audit action codes owned by application code. */
export const AUDIT_ACTIONS = [
  'auth.login.success',
  'auth.login.failure',
  'auth.logout',
  'auth.logout_all',
  'auth.password_change',
  'authz.permission_denied',
  'authz.delegation_denied',
  'empresa.create',
  'empresa.update',
  'empresa.activate',
  'empresa.deactivate',
  'empresa.bootstrap_admin',
  'usuario.create',
  'usuario.update',
  'usuario.activate',
  'usuario.deactivate',
  'usuario.revoke_sessions',
  'membresia.create',
  'membresia.activate',
  'membresia.deactivate',
  'membresia.replace_roles',
  'rol.create',
  'rol.update',
  'rol.activate',
  'rol.deactivate',
  'rol.replace_permissions',
] as const;

export type AuditAction = (typeof AUDIT_ACTIONS)[number];

export const AUDIT_RESOURCE_TYPES = [
  'session',
  'auth',
  'empresa',
  'usuario',
  'membresia',
  'rol',
  'permission',
] as const;

export type AuditResourceType = (typeof AUDIT_RESOURCE_TYPES)[number];
