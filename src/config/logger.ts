import { pino, type Logger } from 'pino';
import type { AppConfig } from './env.js';

export function createLogger(config: AppConfig): Logger {
  return pino({
    level: config.LOG_LEVEL,
    redact: {
      paths: [
        'req.headers.authorization',
        'req.headers.cookie',
        'req.headers["x-csrf-token"]',
        'res.headers["set-cookie"]',
        'DATABASE_URL',
        'TEST_DATABASE_URL',
        'SHADOW_DATABASE_URL',
        'AUTH_CSRF_SECRET',
        'AUTH_CSRF_SECRET_PREVIOUS',
        'password',
        'currentPassword',
        'newPassword',
        'csrfToken',
        '*.password',
        '*.currentPassword',
        '*.newPassword',
        '*.csrfToken',
        '*.DATABASE_URL',
        '*.AUTH_CSRF_SECRET',
      ],
      remove: true,
    },
    ...(config.NODE_ENV === 'development'
      ? {
          transport: {
            target: 'pino-pretty',
            options: {
              colorize: true,
              translateTime: 'SYS:standard',
            },
          },
        }
      : {}),
  });
}
