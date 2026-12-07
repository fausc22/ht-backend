/**
 * Normalizes an email for storage and uniqueness checks: trim + lowercase.
 * Collation `utf8mb4_0900_ai_ci` still rejects another capitalization at the DB.
 */
export function normalizeEmail(raw: string): string {
  const normalized = raw.trim().toLocaleLowerCase('en-US');
  if (normalized === '') {
    throw new Error('Email must not be empty.');
  }
  if (normalized.length > 254) {
    throw new Error('Email must be at most 254 characters.');
  }
  if (!normalized.includes('@')) {
    throw new Error('Email must contain "@".');
  }
  return normalized;
}
