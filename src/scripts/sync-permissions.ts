import 'dotenv/config';
import { createInterface } from 'node:readline/promises';
import { stdin as input, stdout as output, stderr } from 'node:process';
import { parseEnv } from '../config/env.js';
import { createLogger } from '../config/logger.js';
import { createDatabase } from '../infrastructure/database/client.js';
import {
  assertPermissionSyncCliTarget,
  PermissionSyncError,
  syncPermissionCatalog,
} from '../modules/autorizacion/index.js';

async function main(): Promise<void> {
  let config;
  try {
    config = parseEnv();
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Invalid environment configuration';
    stderr.write(`${message}\n`);
    process.exit(1);
  }

  const logger = createLogger({ ...config, LOG_LEVEL: 'info' });

  let target;
  try {
    target = assertPermissionSyncCliTarget({
      nodeEnv: config.NODE_ENV,
      databaseUrl: config.DATABASE_URL,
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Unauthorized sync target';
    stderr.write(`${message}\n`);
    process.exit(1);
  }

  output.write(
    `Permission sync will write to ${target.host}:${target.port}/${target.database}.\n` +
      'Type the database name to confirm: ',
  );

  const rl = createInterface({ input, output });
  const confirmation = (await rl.question('')).trim();
  rl.close();
  if (confirmation !== target.database) {
    stderr.write('Confirmation did not match. Aborting.\n');
    process.exit(1);
  }

  const database = createDatabase(config.DATABASE_URL);
  try {
    await database.probe();
    const result = await syncPermissionCatalog(database.prisma);
    logger.info(
      {
        event: 'authz.permission_sync',
        inserted: result.inserted.length,
        updated: result.updated.length,
        unchanged: result.unchanged.length,
        unknownInDatabase: result.unknownInDatabase.length,
      },
      'Permission catalog synchronized',
    );
    output.write(
      `Inserted ${result.inserted.length}, updated ${result.updated.length}, ` +
        `unchanged ${result.unchanged.length}, unknown in database ${result.unknownInDatabase.length}.\n`,
    );
    if (result.unknownInDatabase.length > 0) {
      output.write(`Unknown codes kept: ${result.unknownInDatabase.join(', ')}\n`);
    }
  } catch (error) {
    if (error instanceof PermissionSyncError) {
      stderr.write(`${error.message}\n`);
      process.exit(1);
    }
    throw error;
  } finally {
    await database.disconnect();
  }
}

main().catch((error: unknown) => {
  const message = error instanceof Error ? error.message : 'Permission sync failed';
  stderr.write(`${message}\n`);
  process.exit(1);
});
