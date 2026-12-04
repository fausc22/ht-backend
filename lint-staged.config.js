/**
 * Fast, file-scoped checks for the pre-commit hook. The full suite (types,
 * tests, architecture, build) runs in CI and with the npm scripts, never here.
 *
 * @type {import('lint-staged').Configuration}
 */
export default {
  '*.{ts,js,mjs,cjs}': ['eslint --fix --max-warnings=0 --no-warn-ignored', 'prettier --write'],
  '*.{json,md,yml,yaml}': 'prettier --write',
};
