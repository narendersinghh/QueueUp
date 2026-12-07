import { defineConfig } from 'vitest/config';
import { resolve } from 'path';

// Unit tests (*.spec.ts) of the backend, orchestrator and shared libraries,
// run from the root with: pnpm test:unit
const src = (path: string) => resolve(import.meta.dirname, path);
export default defineConfig({
  resolve: {
    alias: [
      { find: /^@gitroom\/backend\/(.*)$/, replacement: src('apps/backend/src/$1') },
      { find: /^@gitroom\/helpers\/(.*)$/, replacement: src('libraries/helpers/src/$1') },
      { find: /^@gitroom\/nestjs-libraries\/(.*)$/, replacement: src('libraries/nestjs-libraries/src/$1') },
      { find: /^@gitroom\/react\/(.*)$/, replacement: src('libraries/react-shared-libraries/src/$1') },
      { find: /^@gitroom\/plugins\/(.*)$/, replacement: src('libraries/plugins/src/$1') },
      { find: /^@gitroom\/orchestrator\/(.*)$/, replacement: src('apps/orchestrator/src/$1') },
    ],
  },
  test: {
    environment: 'node',
    include: ['libraries/**/*.spec.ts', 'apps/backend/**/*.spec.ts', 'apps/orchestrator/**/*.spec.ts'],
    exclude: ['**/node_modules/**'],
    setupFiles: ['reflect-metadata'],
    testTimeout: 30000,
  },
});
