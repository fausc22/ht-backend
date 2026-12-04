import { execFile } from 'node:child_process';
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { promisify } from 'node:util';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

const run = promisify(execFile);

const repoRoot = path.resolve(import.meta.dirname, '../..');
const cruiserBin = path.join(
  repoRoot,
  'node_modules/dependency-cruiser/bin/dependency-cruiser.mjs',
);
const rulesFile = path.join(repoRoot, 'dependency-cruiser.config.js');

type Files = Readonly<Record<string, string>>;

interface Violation {
  readonly rule: { readonly name: string };
  readonly from: string;
  readonly to: string;
}

const baseFiles: Files = {
  'package.json': JSON.stringify({
    name: 'fixture',
    type: 'module',
    dependencies: {},
    devDependencies: { 'fake-dev-tool': '1.0.0' },
  }),
  'tsconfig.json': JSON.stringify({
    compilerOptions: { module: 'NodeNext', moduleResolution: 'NodeNext', strict: true },
    include: ['src/**/*.ts'],
  }),
  'node_modules/fake-dev-tool/package.json': JSON.stringify({
    name: 'fake-dev-tool',
    version: '1.0.0',
    main: 'index.js',
  }),
  'node_modules/fake-dev-tool/index.js': 'module.exports = {};\n',
};

/** Compliant layout: foundations, two modules talking through their public entry. */
const validFiles: Files = {
  'src/config/env.ts': 'export const env = 1;\n',
  'src/core/http.ts': "import { env } from '../config/env.js';\nexport const http = env;\n",
  'src/modules/ventas/index.ts':
    "import { vender } from './service.js';\nimport { stock } from '../inventario/index.js';\nexport const publico = [vender, stock];\n",
  'src/modules/ventas/service.ts': 'export const vender = 1;\n',
  'src/modules/inventario/index.ts': 'export const stock = 1;\n',
  'src/app.ts': "import { http } from './core/http.js';\nexport const app = http;\n",
  'src/server.ts': "import { app } from './app.js';\nexport const server = app;\n",
  'src/scripts/tool.ts': "import 'fake-dev-tool';\nexport const tool = 1;\n",
};

/** Each entry breaks exactly one rule. */
const violatingFiles: Files = {
  'src/config/env.ts': 'export const env = 1;\n',
  'src/core/cycle-a.ts': "import { b } from './cycle-b.js';\nexport const a = b;\n",
  'src/core/cycle-b.ts': "import { a } from './cycle-a.js';\nexport const b = a;\n",
  'src/core/uses-module.ts':
    "import { publico } from '../modules/ventas/index.js';\nexport const x = publico;\n",
  'src/core/imports-app.ts': "import { app } from '../app.js';\nexport const y = app;\n",
  'src/core/imports-tests.ts':
    "import { helper } from '../../tests/helper.js';\nexport const z = helper;\n",
  'src/core/uses-dev-tool.ts': "import 'fake-dev-tool';\nexport const w = 1;\n",
  'src/modules/ventas/index.ts': 'export const publico = 1;\n',
  'src/modules/ventas/service.ts':
    "import { repo } from '../inventario/repository.js';\nexport const vender = repo;\n",
  'src/modules/inventario/index.ts': 'export const stock = 1;\n',
  'src/modules/inventario/repository.ts': 'export const repo = 1;\n',
  'src/app.ts': 'export const app = 1;\n',
  'tests/helper.ts': 'export const helper = 1;\n',
};

async function writeTree(root: string, files: Files): Promise<void> {
  for (const [relative, contents] of Object.entries({ ...baseFiles, ...files })) {
    const target = path.join(root, relative);
    await mkdir(path.dirname(target), { recursive: true });
    await writeFile(target, contents);
  }
}

async function cruise(root: string): Promise<{ errors: number; violations: Violation[] }> {
  const args = [cruiserBin, 'src', '--config', rulesFile, '--output-type', 'json'];

  try {
    const { stdout } = await run(process.execPath, args, { cwd: root });
    const { summary } = JSON.parse(stdout);
    return { errors: summary.error, violations: summary.violations };
  } catch (error) {
    // The CLI exits non-zero when it finds violations but still prints the report.
    const { summary } = JSON.parse((error as { stdout: string }).stdout);
    return { errors: summary.error, violations: summary.violations };
  }
}

describe('dependency-cruiser rules', () => {
  let validRoot: string;
  let violatingRoot: string;

  beforeAll(async () => {
    validRoot = await mkdtemp(path.join(tmpdir(), 'erp-ht-arch-valid-'));
    violatingRoot = await mkdtemp(path.join(tmpdir(), 'erp-ht-arch-bad-'));
    await writeTree(validRoot, validFiles);
    await writeTree(violatingRoot, violatingFiles);
  });

  afterAll(async () => {
    await Promise.all([
      rm(validRoot, { recursive: true, force: true }),
      rm(violatingRoot, { recursive: true, force: true }),
    ]);
  });

  it('accepts a layout that respects the boundaries', async () => {
    const result = await cruise(validRoot);

    expect(result.violations).toEqual([]);
    expect(result.errors).toBe(0);
  }, 30_000);

  it('reports every forbidden dependency', async () => {
    const result = await cruise(violatingRoot);
    const byRule = new Map<string, Violation[]>();

    for (const violation of result.violations) {
      byRule.set(violation.rule.name, [...(byRule.get(violation.rule.name) ?? []), violation]);
    }

    expect(result.errors).toBeGreaterThanOrEqual(6);
    expect([...byRule.keys()].sort()).toEqual([
      'foundation-must-not-import-modules',
      'modules-use-public-entry-of-other-modules',
      'no-circular',
      'no-import-of-entrypoints',
      'src-must-not-import-tests',
      'src-must-not-use-dev-dependencies',
    ]);
    expect(byRule.get('modules-use-public-entry-of-other-modules')?.[0]).toMatchObject({
      from: 'src/modules/ventas/service.ts',
      to: 'src/modules/inventario/repository.ts',
    });
    expect(byRule.get('foundation-must-not-import-modules')?.[0]).toMatchObject({
      from: 'src/core/uses-module.ts',
      to: 'src/modules/ventas/index.ts',
    });
  }, 30_000);
});
