import type { AuditResourceType } from './actions.js';

/** Soft cap for serialized before/after JSON (characters). */
export const AUDIT_JSON_MAX_CHARS = 8_000;

const COMPANY_KEYS = ['id', 'code', 'name', 'legalName', 'taxId', 'active'] as const;
const USER_KEYS = [
  'id',
  'email',
  'firstName',
  'lastName',
  'active',
  'mustChangePassword',
  'technicalAdmin',
] as const;
const MEMBERSHIP_KEYS = ['id', 'userId', 'companyId', 'active', 'roleIds'] as const;
const ROLE_KEYS = ['id', 'code', 'name', 'active', 'permissionCodes'] as const;

type JsonObject = Record<string, unknown>;

function pick(source: JsonObject, keys: readonly string[]): JsonObject {
  const out: JsonObject = {};
  for (const key of keys) {
    if (Object.prototype.hasOwnProperty.call(source, key) && source[key] !== undefined) {
      out[key] = source[key];
    }
  }
  return out;
}

/**
 * Restricts audit payloads to an allowlist per resource type.
 * Never includes passwords, hashes, tokens or cookies.
 */
export function sanitizeAuditPayload(
  resourceType: AuditResourceType,
  payload: unknown,
): JsonObject | null {
  if (payload === null || payload === undefined) {
    return null;
  }
  if (typeof payload !== 'object' || Array.isArray(payload)) {
    return null;
  }

  const source = payload as JsonObject;
  switch (resourceType) {
    case 'empresa':
      return pick(source, COMPANY_KEYS);
    case 'usuario':
      return pick(source, USER_KEYS);
    case 'membresia':
      return pick(source, MEMBERSHIP_KEYS);
    case 'rol':
      return pick(source, ROLE_KEYS);
    case 'session':
    case 'auth':
      return pick(source, ['email', 'reason', 'outcome']);
    case 'permission':
      return pick(source, ['codes']);
    default:
      return null;
  }
}

export function enforceAuditJsonSize(value: JsonObject | null): JsonObject | null {
  if (value === null) {
    return null;
  }
  const serialized = JSON.stringify(value);
  if (serialized.length <= AUDIT_JSON_MAX_CHARS) {
    return value;
  }
  return {
    truncated: true,
    originalSize: serialized.length,
    preview: serialized.slice(0, 200),
  };
}

/** True when a candidate set is a subset of the actor ceiling. */
export function isPermissionSubset(
  candidate: ReadonlySet<string> | readonly string[],
  ceiling: ReadonlySet<string>,
): boolean {
  for (const code of candidate) {
    if (!ceiling.has(code)) {
      return false;
    }
  }
  return true;
}
