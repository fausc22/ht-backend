#!/usr/bin/env node
/**
 * `npm audit` gate for CI.
 *
 * The single advisory below is a documented, accepted risk (see
 * docs/dependencies.md): `effect@3.20.0` is pinned by `@prisma/config@7.10.1`,
 * which only runs in the Prisma CLI (development and CI), never in the API
 * runtime. It stays visible in every run. Any other advisory, a malformed
 * report or a failure of the audit itself makes this script exit with 1.
 *
 * Remove the entry as soon as a Prisma release ships a patched `effect`.
 */
import { spawnSync } from 'node:child_process';

const ACCEPTED_ADVISORIES = new Map([['GHSA-7589-6fvf-x4pw', 'effect']]);

const result = spawnSync('npm', ['audit', '--json'], { encoding: 'utf8', shell: false });

if (result.error) {
  console.error(`Could not run npm audit: ${result.error.message}`);
  process.exit(1);
}

let report;
try {
  report = JSON.parse(result.stdout);
} catch {
  console.error('npm audit did not return valid JSON.');
  console.error(result.stderr || result.stdout);
  process.exit(1);
}

if (report.error || typeof report.vulnerabilities !== 'object' || report.vulnerabilities === null) {
  console.error('npm audit reported an error:');
  console.error(JSON.stringify(report.error ?? report, null, 2));
  process.exit(1);
}

const accepted = new Map();
const rejected = new Map();

for (const [packageName, vulnerability] of Object.entries(report.vulnerabilities)) {
  const advisories = vulnerability.via.filter((entry) => typeof entry === 'object');

  for (const advisory of advisories) {
    const id = String(advisory.url ?? '')
      .split('/')
      .pop();
    const entry = { id, name: advisory.name, severity: advisory.severity, title: advisory.title };

    if (ACCEPTED_ADVISORIES.get(id) === advisory.name) {
      accepted.set(id, entry);
    } else {
      rejected.set(`${id}:${advisory.name}`, entry);
    }
  }

  // A vulnerable package with no advisory object cannot be classified: fail closed.
  if (advisories.length === 0 && vulnerability.via.length === 0) {
    rejected.set(`unknown:${packageName}`, { id: 'unknown', name: packageName });
  }
}

for (const entry of accepted.values()) {
  console.warn(
    `ACCEPTED (documented in docs/dependencies.md): ${entry.id} ${entry.name} [${entry.severity}] ${entry.title}`,
  );
}

if (rejected.size > 0) {
  console.error('Advisories without an accepted exception:');
  for (const entry of rejected.values()) {
    console.error(`  - ${entry.id} ${entry.name} [${entry.severity ?? '?'}] ${entry.title ?? ''}`);
  }
  process.exit(1);
}

console.log(
  `npm audit: no unaccepted advisories (${accepted.size} accepted exception${accepted.size === 1 ? '' : 's'}).`,
);
