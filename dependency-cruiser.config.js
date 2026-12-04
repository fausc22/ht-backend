/**
 * Architectural boundaries from ARQ-02 (domain modules, explicit public services,
 * no circular dependencies). Paths are relative to the repository root.
 *
 * `tests/architecture` runs this very rule set against throwaway fixtures, so a
 * rule that stops detecting its violation fails the test suite.
 *
 * @type {import('dependency-cruiser').IConfiguration}
 */
export default {
  forbidden: [
    {
      name: 'no-circular',
      severity: 'error',
      comment: 'Circular dependencies make modules impossible to reason about and to test.',
      from: {},
      to: { circular: true },
    },
    {
      name: 'foundation-must-not-import-modules',
      severity: 'error',
      comment:
        'config, core, shared and infrastructure are foundations. They must never depend on a domain module.',
      from: { path: '^src/(config|core|shared|infrastructure)/' },
      to: { path: '^src/modules/' },
    },
    {
      name: 'modules-use-public-entry-of-other-modules',
      severity: 'error',
      comment:
        'A module may reach another module only through its public entry (`src/modules/<name>/index.ts`). Repositories and internals of other modules are off limits.',
      from: { path: '^src/modules/([^/]+)/' },
      to: {
        path: '^src/modules/[^/]+/',
        pathNot: ['^src/modules/$1/', '^src/modules/[^/]+/index\\.ts$'],
      },
    },
    {
      name: 'no-import-of-entrypoints',
      severity: 'error',
      comment: '`app.ts` and `server.ts` compose the process; nothing else may import them.',
      from: { pathNot: '^src/(app|server)\\.ts$' },
      to: { path: '^src/(app|server)\\.ts$' },
    },
    {
      name: 'src-must-not-import-tests',
      severity: 'error',
      comment: 'Production code never depends on test code.',
      from: { path: '^src/' },
      to: { path: '^tests/' },
    },
    {
      name: 'src-must-not-use-dev-dependencies',
      severity: 'error',
      comment: 'Runtime code may only import packages listed in `dependencies`.',
      from: { path: '^src/', pathNot: '^src/scripts/' },
      to: { dependencyTypes: ['npm-dev'], dependencyTypesNot: ['type-only'] },
    },
  ],
  options: {
    doNotFollow: { path: 'node_modules' },
    // `node_modules` is not excluded (only not followed) so dependency types can be checked.
    exclude: { path: ['^src/generated/', '^dist/', '^coverage/'] },
    tsPreCompilationDeps: true,
    tsConfig: { fileName: 'tsconfig.json' },
    enhancedResolveOptions: {
      exportsFields: ['exports'],
      conditionNames: ['import', 'require', 'node', 'default', 'types'],
      extensions: ['.ts', '.js', '.json'],
    },
    skipAnalysisNotInRules: true,
  },
};
