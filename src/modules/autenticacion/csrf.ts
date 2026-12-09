import { createHmac } from 'node:crypto';
import { CSRF_PURPOSE_PREFIX } from './types.js';
import { timingSafeEqualText } from './tokens.js';

export interface CsrfSecrets {
  readonly current: string;
  readonly previous?: string | undefined;
}

export function deriveCsrfToken(sessionToken: string, secret: string): string {
  return createHmac('sha256', secret)
    .update(CSRF_PURPOSE_PREFIX)
    .update(sessionToken)
    .digest('base64url');
}

export function verifyCsrfToken(
  sessionToken: string,
  presented: string,
  secrets: CsrfSecrets,
): boolean {
  const current = deriveCsrfToken(sessionToken, secrets.current);
  if (timingSafeEqualText(current, presented)) {
    return true;
  }

  if (secrets.previous !== undefined) {
    const previous = deriveCsrfToken(sessionToken, secrets.previous);
    return timingSafeEqualText(previous, presented);
  }

  return false;
}
