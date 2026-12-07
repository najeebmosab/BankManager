/**
 * Browser verification of the hosted demo's entry page (docs/demo/DEMO_TEST_REPORT.md).
 * The client is built in demo mode (`VITE_DEMO_MODE=true`); the API is answered in the
 * browser, so no server or database runs. The real demo routes are proven by `test:db`.
 */
import './runtime-guard.mjs';
import { defineConfig, devices } from '@playwright/test';

const PORT = 5176;

export default defineConfig({
  testDir: './tests/demo',
  outputDir: './test-results/demo-output',
  workers: 1,
  fullyParallel: false,
  retries: 0,
  timeout: 60_000,
  captureGitInfo: { commit: false, diff: false },
  reporter: [['list'], ['./tests/ci-failure-reporter.mjs']],
  use: {
    ...devices['Desktop Chrome'],
    // PLAYWRIGHT_CHANNEL=msedge uses an installed browser; CI leaves it unset (Chromium).
    ...(process.env['PLAYWRIGHT_CHANNEL'] ? { channel: process.env['PLAYWRIGHT_CHANNEL'] } : {}),
    baseURL: `http://localhost:${PORT}`,
    trace: 'off',
  },
  webServer: {
    command: `npm run dev --workspace client -- --port ${PORT}`,
    url: `http://localhost:${PORT}`,
    reuseExistingServer: false,
    timeout: 120_000,
    env: { VITE_DEMO_MODE: 'true' },
  },
});
