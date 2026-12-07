/**
 * Browser verification of the client only (Stage 03B): no API server and no database.
 * It uses the installed Microsoft Edge, so no browser is ever downloaded.
 */
import './runtime-guard.mjs';
import { defineConfig, devices } from '@playwright/test';

// Dedicated ports so a run never attaches to a server somebody else started.
const DEV_PORT = 5175;
const PREVIEW_PORT = 4175;
const devUrl = `http://localhost:${DEV_PORT}`;
const previewUrl = `http://localhost:${PREVIEW_PORT}`;

export default defineConfig({
  // Top level on purpose: the smoke test derives the repository root from it.
  testDir: './tests/e2e',
  // Captures and reports are written beside this folder, which Playwright clears.
  outputDir: './test-results/ui-output',
  // One browser at a time: the development computer has 8 GB of memory.
  workers: 1,
  fullyParallel: false,
  retries: 0,
  timeout: 120_000,
  captureGitInfo: { commit: false, diff: false },
  reporter: [
    ['list'],
    ['json', { outputFile: 'test-results/ui-reports/results.json' }],
    ['./tests/ci-failure-reporter.mjs'],
  ],
  use: {
    ...devices['Desktop Chrome'],
    // Installed Microsoft Edge locally; CI (no PLAYWRIGHT_CHANNEL) uses Chromium.
    channel: process.env['PLAYWRIGHT_CHANNEL'] ?? 'msedge',
    baseURL: devUrl,
    trace: 'retain-on-failure',
  },
  projects: [
    // Lets Vite finish discovering dependencies, which otherwise reloads a page mid-test.
    { name: 'warmup', testDir: './tests/ui', testMatch: 'warmup.setup.ts' },
    {
      name: 'ui',
      testDir: './tests/ui',
      testMatch: '*.spec.ts',
      testIgnore: 'production.spec.ts',
      dependencies: ['warmup'],
    },
    {
      name: 'production',
      testDir: './tests/ui',
      testMatch: 'production.spec.ts',
      use: { baseURL: previewUrl },
    },
    {
      // The existing smoke tests that need no API server.
      name: 'smoke',
      testDir: './tests/e2e',
      testMatch: 'smoke.spec.ts',
      grepInvert: /T-DOM-13|Swagger UI/,
      dependencies: ['warmup'],
    },
  ],
  webServer: [
    {
      command: `npm run dev --workspace client -- --port ${DEV_PORT}`,
      url: devUrl,
      reuseExistingServer: false,
      timeout: 120_000,
    },
    {
      command: `npm run build --workspace client && npm run preview --workspace client -- --port ${PREVIEW_PORT} --strictPort`,
      url: previewUrl,
      reuseExistingServer: false,
      timeout: 180_000,
    },
  ],
});
