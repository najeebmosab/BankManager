import '../runtime-guard.mjs';
import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    environment: 'node',
    include: ['src/**/*.test.ts'],
    // Database integration tests need a running replica set: see vitest.db.config.ts.
    exclude: ['**/node_modules/**', 'src/**/*.db.test.ts'],
    restoreMocks: true,
    // Several files start server processes; more workers made them exceed their timeouts.
    maxWorkers: 4,
  },
});
