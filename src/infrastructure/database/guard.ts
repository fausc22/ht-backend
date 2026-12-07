import { parseDatabaseUrl, type ParsedDatabaseUrl } from './url.js';

export const TEST_DATABASE_NAME = 'erp_ht_test';

const ALLOWED_TEST_HOSTS = new Set(['127.0.0.1', 'localhost', 'mysql']);

const FORBIDDEN_DATABASE_NAMES = new Set([
  'erp_ht_dev',
  'erp_ht_staging',
  'erp_ht_prod',
  'erp_ht_shadow',
  'mysql',
  'sys',
  'information_schema',
  'performance_schema',
]);

function sameDestination(a: ParsedDatabaseUrl, b: ParsedDatabaseUrl): boolean {
  return a.host === b.host && a.port === b.port && a.database === b.database;
}

/**
 * Confirms that a URL is the isolated test database before any destructive work.
 * Does not trust `NODE_ENV` alone. When `DATABASE_URL` is present, rejects the
 * same host/port/database so `test:db` cannot fall through to the app database.
 */
export function assertTestDatabaseTarget(
  rawUrl: string,
  variableName = 'TEST_DATABASE_URL',
  databaseUrl: string | undefined = process.env.DATABASE_URL,
): ParsedDatabaseUrl {
  const parsed = parseDatabaseUrl(rawUrl, variableName);

  if (parsed.database !== TEST_DATABASE_NAME) {
    throw new Error(
      `Refusing database operation: ${variableName} must target the database ${TEST_DATABASE_NAME}.`,
    );
  }

  if (FORBIDDEN_DATABASE_NAMES.has(parsed.database)) {
    throw new Error(`Refusing database operation: ${variableName} points to a forbidden database.`);
  }

  if (!ALLOWED_TEST_HOSTS.has(parsed.host)) {
    throw new Error(
      `Refusing database operation: ${variableName} host is not an approved local or CI target.`,
    );
  }

  if (parsed.user === 'root') {
    throw new Error(`Refusing database operation: ${variableName} must not use the root user.`);
  }

  if (databaseUrl !== undefined && databaseUrl !== '') {
    const appTarget = parseDatabaseUrl(databaseUrl, 'DATABASE_URL');
    if (sameDestination(parsed, appTarget)) {
      throw new Error(
        `Refusing database operation: ${variableName} must not target the same host, port and database as DATABASE_URL.`,
      );
    }
  }

  return parsed;
}
