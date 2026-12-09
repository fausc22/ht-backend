import 'dotenv/config';
import { createInterface } from 'node:readline/promises';
import { stdin as input, stdout as output, stderr } from 'node:process';
import { parseEnv } from '../config/env.js';
import { createLogger } from '../config/logger.js';
import { createDatabase } from '../infrastructure/database/client.js';
import {
  assertBootstrapCliTarget,
  BootstrapError,
  createFirstTechnicalAdmin,
} from '../modules/autenticacion/index.js';

async function readHidden(prompt: string): Promise<string> {
  if (!input.isTTY || !output.isTTY) {
    throw new Error('Bootstrap requires an interactive TTY.');
  }

  output.write(prompt);
  const wasRaw = input.isRaw;
  input.setRawMode(true);
  let value = '';

  return new Promise((resolve, reject) => {
    const onData = (chunk: Buffer) => {
      const text = chunk.toString('utf8');
      for (const char of text) {
        if (char === '\n' || char === '\r' || char === '\u0004') {
          input.setRawMode(wasRaw);
          input.off('data', onData);
          output.write('\n');
          resolve(value);
          return;
        }
        if (char === '\u0003') {
          input.setRawMode(wasRaw);
          input.off('data', onData);
          reject(new Error('Interrupted'));
          return;
        }
        if (char === '\u007f') {
          value = value.slice(0, -1);
          continue;
        }
        value += char;
      }
    };
    input.on('data', onData);
  });
}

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
    target = assertBootstrapCliTarget({
      nodeEnv: config.NODE_ENV,
      databaseUrl: config.DATABASE_URL,
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Unauthorized bootstrap target';
    stderr.write(`${message}\n`);
    process.exit(1);
  }

  output.write(
    `Bootstrap will write to ${target.host}:${target.port}/${target.database}.\n` +
      'Type the database name to confirm: ',
  );

  const rl = createInterface({ input, output });
  const confirmation = (await rl.question('')).trim();
  if (confirmation !== target.database) {
    rl.close();
    stderr.write('Confirmation did not match. Aborting.\n');
    process.exit(1);
  }

  const email = (await rl.question('Email: ')).trim();
  rl.close();

  const password = await readHidden('Password: ');
  const passwordConfirmation = await readHidden('Confirm password: ');

  const database = createDatabase(config.DATABASE_URL);
  try {
    await database.probe();
    const created = await createFirstTechnicalAdmin(
      database.prisma,
      {
        email,
        password,
        passwordConfirmation,
      },
      { databaseUrl: config.DATABASE_URL },
    );
    logger.info(
      { event: 'auth.bootstrap.success', userPublicId: created.publicId, email: created.email },
      'Technical administrator created',
    );
    output.write(`Created technical administrator ${created.email}\n`);
  } catch (error) {
    if (error instanceof BootstrapError) {
      stderr.write(`${error.message}\n`);
      process.exit(1);
    }
    throw error;
  } finally {
    await database.disconnect();
  }
}

main().catch((error: unknown) => {
  const message = error instanceof Error ? error.message : 'Bootstrap failed';
  stderr.write(`${message}\n`);
  process.exit(1);
});
