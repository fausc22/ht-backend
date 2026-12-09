import type { Request } from 'express';

/** Internal authenticated identity. Never serialized as JSON. */
export interface AuthenticatedIdentity {
  readonly userId: bigint;
  readonly publicId: string;
  readonly email: string;
  readonly firstName: string;
  readonly lastName: string;
  readonly technicalAdmin: boolean;
  readonly mustChangePassword: boolean;
  readonly sessionId: bigint;
  /** Opaque session token from the cookie; used only to derive CSRF. */
  readonly sessionToken: string;
}

export interface PublicUser {
  id: string;
  email: string;
  firstName: string;
  lastName: string;
  technicalAdmin: boolean;
  mustChangePassword: boolean;
}

export const SESSION_REVOCATION_REASONS = [
  'logout',
  'logout_all',
  'password_change',
  'admin_revoke',
  'user_deactivated',
] as const;

export type SessionRevocationReason = (typeof SESSION_REVOCATION_REASONS)[number];

export const AUTH_CACHE_CONTROL = 'no-store';
export const CSRF_HEADER = 'x-csrf-token';
export const CSRF_PURPOSE_PREFIX = 'erp-ht.csrf.v1.';

declare module 'express-serve-static-core' {
  interface Request {
    auth?: AuthenticatedIdentity;
  }
}

export type AuthenticatedRequest = Request & { auth: AuthenticatedIdentity };
