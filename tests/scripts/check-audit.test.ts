import { spawnSync } from 'node:child_process';
import { chmodSync } from 'node:fs';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

const script = path.resolve(import.meta.dirname, '../../scripts/check-audit.mjs');

const KNOWN = {
  source: 1248071,
  name: 'effect',
  severity: 'high',
  title: 'Effect: ReDoS in Schema.TemplateLiteral compiled regex',
  url: 'https://github.com/advisories/GHSA-7589-6fvf-x4pw',
};

const OTHER = {
  source: 999,
  name: 'left-pad',
  severity: 'critical',
  title: 'Something worse',
  url: 'https://github.com/advisories/GHSA-aaaa-bbbb-cccc',
};

function report(vulnerabilities: Record<string, unknown>) {
  return JSON.stringify({ vulnerabilities });
}

describe('scripts/check-audit.mjs', () => {
  let binDirectory: string;

  beforeAll(async () => {
    binDirectory = await mkdtemp(path.join(tmpdir(), 'erp-ht-audit-'));
    const fakeNpm = path.join(binDirectory, 'npm');
    // Replays whatever JSON the test put in AUDIT_FIXTURE and exits 1 like npm audit does.
    await writeFile(fakeNpm, '#!/bin/sh\nprintf "%s" "$AUDIT_FIXTURE"\nexit 1\n');
    chmodSync(fakeNpm, 0o755);
  });

  afterAll(async () => {
    await rm(binDirectory, { recursive: true, force: true });
  });

  function run(fixture: string) {
    return spawnSync(process.execPath, [script], {
      encoding: 'utf8',
      env: { ...process.env, PATH: `${binDirectory}:${process.env.PATH}`, AUDIT_FIXTURE: fixture },
    });
  }

  it('passes while keeping the accepted advisory visible', () => {
    const result = run(
      report({
        effect: { via: [KNOWN] },
        '@prisma/config': { via: ['effect'] },
        prisma: { via: ['@prisma/config'] },
      }),
    );

    expect(result.status).toBe(0);
    expect(result.stderr).toContain('GHSA-7589-6fvf-x4pw');
    expect(result.stderr).toContain('ACCEPTED');
  });

  it('passes on a clean report', () => {
    expect(run(report({})).status).toBe(0);
  });

  it('fails when another advisory appears next to the accepted one', () => {
    const result = run(report({ effect: { via: [KNOWN] }, 'left-pad': { via: [OTHER] } }));

    expect(result.status).toBe(1);
    expect(result.stderr).toContain('GHSA-aaaa-bbbb-cccc');
  });

  it('fails when the accepted advisory id is reported for a different package', () => {
    const result = run(report({ other: { via: [{ ...KNOWN, name: 'other' }] } }));

    expect(result.status).toBe(1);
  });

  it('fails on a vulnerable package without advisory details', () => {
    expect(run(report({ mystery: { via: [] } })).status).toBe(1);
  });

  it('fails when npm audit returns an error object', () => {
    const result = run(JSON.stringify({ error: { code: 'ENOAUDIT', summary: 'registry down' } }));

    expect(result.status).toBe(1);
    expect(result.stderr).toContain('ENOAUDIT');
  });

  it('fails on output that is not JSON', () => {
    expect(run('<html>Bad gateway</html>').status).toBe(1);
  });
});
