import js from '@eslint/js';
import globals from 'globals';
import reactHooks from 'eslint-plugin-react-hooks';
import reactRefresh from 'eslint-plugin-react-refresh';
import tseslint from 'typescript-eslint';
import prettier from 'eslint-config-prettier';

export default tseslint.config(
  { ignores: ['dist', 'coverage', 'src/api/endpoints', 'src/api/models'] },
  { ...js.configs.recommended, files: ['**/*.{js,ts,tsx}'] },
  ...tseslint.configs.recommended,
  {
    files: ['**/*.{ts,tsx}'],
    languageOptions: { globals: globals.browser },
    plugins: { 'react-hooks': reactHooks, 'react-refresh': reactRefresh },
    rules: {
      ...reactHooks.configs.recommended.rules,
      'react-refresh/only-export-components': ['warn', { allowConstantExport: true }],
    },
  },
  { files: ['public/practice/**/*.js'], languageOptions: { globals: globals.browser } },
  { files: ['*.config.{js,ts}', 'eslint.config.js'], languageOptions: { globals: globals.node } },
  {
    files: ['src/**/*.{test,spec}.{ts,tsx,js,jsx}'],
    rules: {
      'no-restricted-syntax': [
        'error',
        { selector: 'Program', message: 'Place tests under tests/unit or tests/integration, not src.' },
      ],
    },
  },
  { files: ['tests/**/*.{ts,tsx}'], languageOptions: { globals: globals.node } },
  prettier,
);