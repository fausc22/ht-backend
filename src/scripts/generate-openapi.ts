import { mkdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { serializeOpenApiDocument } from '../core/openapi/document.js';
import { createApplicationOpenApiDocument } from '../openapi/application-document.js';

// Same distance from the project root for `src/scripts` and `dist/scripts`.
const OUTPUT_PATH = path.resolve(import.meta.dirname, '../../openapi/openapi.json');

/**
 * Builds the OpenAPI contract in memory. It does not start the HTTP server and
 * does not read the environment, so it never needs MySQL.
 *
 * `--check` compares the versioned file with a fresh build and exits with 1 if
 * they differ.
 */
async function main(): Promise<void> {
  const generated = serializeOpenApiDocument(createApplicationOpenApiDocument());

  if (process.argv.includes('--check')) {
    const current = await readFile(OUTPUT_PATH, 'utf8').catch(() => undefined);
    if (current !== generated) {
      process.stderr.write(
        'openapi/openapi.json is missing or out of date. Run `npm run openapi:generate`.\n',
      );
      process.exitCode = 1;
      return;
    }

    process.stdout.write('openapi/openapi.json is up to date.\n');
    return;
  }

  await mkdir(path.dirname(OUTPUT_PATH), { recursive: true });
  await writeFile(OUTPUT_PATH, generated, 'utf8');
  process.stdout.write(`Wrote ${path.relative(process.cwd(), OUTPUT_PATH)}\n`);
}

await main();
