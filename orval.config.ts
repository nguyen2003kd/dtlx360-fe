import { defineConfig } from 'orval';
import { loadEnv } from 'vite';
const spec = process.env.OPENAPI_SPEC || loadEnv('development', process.cwd(), '').OPENAPI_SPEC;
if (!spec)
  throw new Error('Set OPENAPI_SPEC in .env or the environment before generating API clients.');
export default defineConfig({
  dtlx360: {
    input: { target: spec },
    output: {
      target: './src/api/endpoints/index.ts',
      schemas: './src/api/models',
      mode: 'tags-split',
      client: 'react-query',
      override: {
        mutator: { path: './src/api/mutator/custom-instance.ts', name: 'customInstance' },
      },
    },
  },
});
