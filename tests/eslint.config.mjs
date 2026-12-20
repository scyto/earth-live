// Catches a name used in one module but defined in another and not imported, and assignments to imports.
// Run: npm install --no-save eslint globals && npx eslint -c tests/eslint.config.mjs web
import globals from 'globals';
export default [
  { ignores: ['web/lib/**'] },
  { files: ['web/**/*.js'], ignores: ['web/sat-worker.js'], languageOptions: { ecmaVersion: 2024, sourceType: 'module', globals: { ...globals.browser } },
    rules: { 'no-undef': 'error', 'no-import-assign': 'error', 'no-const-assign': 'error' } },
];
