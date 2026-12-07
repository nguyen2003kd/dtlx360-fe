import { defineConfig } from 'vitest/config';
import { sourceAliases } from './vite.config';

export default defineConfig({
  resolve: { alias: sourceAliases },
  test: { environment: 'node', include: ['tests/e2e/auth-api.test.ts'] },
});
