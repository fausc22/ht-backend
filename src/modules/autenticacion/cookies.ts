import type { Request, Response } from 'express';

export const SESSION_COOKIE_NAME_INSECURE = 'erp_session';
export const SESSION_COOKIE_NAME_SECURE = '__Host-erp_session';

export interface SessionCookiePolicy {
  readonly secure: boolean;
  readonly name: string;
}

export function sessionCookiePolicy(secure: boolean): SessionCookiePolicy {
  return {
    secure,
    name: secure ? SESSION_COOKIE_NAME_SECURE : SESSION_COOKIE_NAME_INSECURE,
  };
}

export function readSessionCookie(
  request: Request,
  policy: SessionCookiePolicy,
): string | undefined {
  const header = request.headers.cookie;
  if (header === undefined || header.length === 0) {
    return undefined;
  }

  for (const part of header.split(';')) {
    const trimmed = part.trim();
    const separator = trimmed.indexOf('=');
    if (separator <= 0) {
      continue;
    }
    const name = trimmed.slice(0, separator);
    if (name !== policy.name) {
      continue;
    }
    return decodeURIComponent(trimmed.slice(separator + 1));
  }

  return undefined;
}

export function setSessionCookie(
  response: Response,
  policy: SessionCookiePolicy,
  token: string,
  maxAgeSeconds: number,
): void {
  const attributes = [
    `${policy.name}=${encodeURIComponent(token)}`,
    'Path=/',
    'HttpOnly',
    'SameSite=Lax',
    `Max-Age=${Math.max(0, Math.floor(maxAgeSeconds))}`,
  ];
  if (policy.secure) {
    attributes.push('Secure');
  }
  response.appendHeader('Set-Cookie', attributes.join('; '));
}

export function clearSessionCookie(response: Response, policy: SessionCookiePolicy): void {
  const attributes = [`${policy.name}=`, 'Path=/', 'HttpOnly', 'SameSite=Lax', 'Max-Age=0'];
  if (policy.secure) {
    attributes.push('Secure');
  }
  response.appendHeader('Set-Cookie', attributes.join('; '));
}
