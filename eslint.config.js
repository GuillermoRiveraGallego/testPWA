import js from '@eslint/js';
import globals from 'globals';
import reactHooks from 'eslint-plugin-react-hooks';
import reactRefresh from 'eslint-plugin-react-refresh';
import tseslint from 'typescript-eslint';
import { defineConfig, globalIgnores } from 'eslint/config';
import { existsSync, readFileSync } from 'node:fs';

// Build publicado en la raíz del repo por scripts/publish-root.mjs: no se analiza.
const published = existsSync('.pages-manifest.json')
  ? JSON.parse(readFileSync('.pages-manifest.json', 'utf8')).map((entry) => `/${entry}`)
  : [];

export default defineConfig([
  globalIgnores(['dist', 'dev-dist', 'node_modules', 'client/public/draco', ...published]),
  {
    files: ['**/*.{ts,tsx}'],
    extends: [
      js.configs.recommended,
      tseslint.configs.recommended,
      reactHooks.configs.flat['recommended-latest'],
      reactRefresh.configs.vite,
    ],
    languageOptions: {
      ecmaVersion: 2023,
      globals: globals.browser,
    },
  },
  {
    files: ['vite.config.ts', 'scripts/**/*.{js,mjs}', 'eslint.config.js'],
    extends: [js.configs.recommended],
    languageOptions: { globals: globals.node },
  },
]);
