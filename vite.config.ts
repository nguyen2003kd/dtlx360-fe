import { fileURLToPath, URL } from 'node:url';
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

const aliases = { '@': 'src', '@components': 'src/components', '@api': 'src/api', '@hooks': 'src/hooks', '@lib': 'src/lib', '@stores': 'src/stores', '@configs': 'src/configs', '@constants': 'src/constants', '@utils': 'src/utils' };
export default defineConfig({
  plugins: [react()],
  resolve: { alias: Object.fromEntries(Object.entries(aliases).map(([key, path]) => [key, fileURLToPath(new URL('./' + path, import.meta.url))])) },
  server: { port: 5173 },
});
