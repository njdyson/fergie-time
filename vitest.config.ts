import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    globals: true,
    environment: 'node',
    // tests get a database of their own (server/testdb.ts) and any free port
    env: { DATA_DIR: join(tmpdir(), 'fergie-time-test'), PORT: '0' },
    setupFiles: ['./server/testdb.ts'],
    testTimeout: 180000,
    hookTimeout: 120000,
    coverage: {
      provider: 'v8',
      reporter: ['text', 'json', 'html'],
    },
  },
});
