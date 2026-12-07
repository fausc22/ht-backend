export interface ParsedDatabaseUrl {
  host: string;
  port: number;
  user: string;
  password: string;
  database: string;
}

/**
 * Parses a `mysql://` connection URL. Error messages name the variable and never
 * include the password, user, host, port or database.
 */
export function parseDatabaseUrl(raw: string, variableName = 'DATABASE_URL'): ParsedDatabaseUrl {
  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    throw new Error(
      `Invalid environment configuration: ${variableName}: must be a valid mysql:// URL`,
    );
  }

  if (url.protocol !== 'mysql:') {
    throw new Error(`Invalid environment configuration: ${variableName}: protocol must be mysql:`);
  }

  if (!url.hostname) {
    throw new Error(`Invalid environment configuration: ${variableName}: host is required`);
  }

  const database = decodeURIComponent(url.pathname.replace(/^\//, ''));
  if (!database || database.includes('/')) {
    throw new Error(
      `Invalid environment configuration: ${variableName}: database name is required`,
    );
  }

  if (!url.username) {
    throw new Error(`Invalid environment configuration: ${variableName}: user is required`);
  }

  const port = url.port === '' ? 3306 : Number(url.port);
  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    throw new Error(`Invalid environment configuration: ${variableName}: port is invalid`);
  }

  return {
    host: url.hostname,
    port,
    user: decodeURIComponent(url.username),
    password: decodeURIComponent(url.password),
    database,
  };
}
