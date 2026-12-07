import { defineConfig } from 'orval';
import { loadEnv } from 'vite';

// The checked-in snapshot keeps generation reproducible without a running API.
const spec =
  process.env.OPENAPI_SPEC?.trim() ||
  loadEnv('development', process.cwd(), '').OPENAPI_SPEC?.trim() ||
  './docs/openapi.yaml';

export default defineConfig({
  dtlx360: {
    input: { target: spec },
    output: {
      target: './src/api/endpoints/index.ts',
      schemas: './src/api/models',
      mode: 'tags-split',
      client: 'react-query',
      httpClient: 'axios',
      prettier: true,
      override: {
        mutator: { path: './src/api/mutator/custom-instance.ts', name: 'customInstance' },
      },
    },
  },
});