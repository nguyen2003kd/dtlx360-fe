import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';
import { sourceAliases } from './vite.config';

export default defineConfig({
  plugins: [react()],
  resolve: { alias: sourceAliases },
  test: {
    environment: 'node',
    include: ['tests/{unit,integration}/**/*.{test,spec}.{ts,tsx,js,jsx}'],
  },
});
