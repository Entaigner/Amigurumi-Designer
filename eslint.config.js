import js from '@eslint/js';
import globals from 'globals';

export default [
  { ignores: ['dist/', 'dist-local/', 'tmp/'] },
  js.configs.recommended,
  // `const { key, ...rest } = obj` is how a key is left out of a copy.
  { rules: { 'no-unused-vars': ['error', { ignoreRestSiblings: true }] } },
  {
    files: ['src/core/**', 'test/**', 'tools/**', '*.config.js'],
    languageOptions: { globals: globals.node },
  },
  {
    files: ['src/ui/**'],
    languageOptions: { globals: globals.browser },
  },
  {
    files: ['src/ui/pattern-worker.js'],
    languageOptions: { globals: globals.worker },
  },
  {
    files: ['src/sw.js'],
    languageOptions: {
      globals: { ...globals.serviceworker, __PRECACHE__: 'readonly', __VERSION__: 'readonly' },
    },
  },
];
