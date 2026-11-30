import '../runtime-guard.mjs';
import { defineConfig } from 'vitest/config';

/** Integration tests against the isolated test replica set (npm run test:db). */
export default defineConfig({
  test: {
    environment: 'node',
    include: ['src/**/*.db.test.ts'],
    // One shared test database: files run one after another.
    fileParallelism: false,
    restoreMocks: true,
    testTimeout: 30_000,
    hookTimeout: 60_000,
  },
});
