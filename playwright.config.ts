import './runtime-guard.mjs';
import { defineConfig, devices } from '@playwright/test';

// Dedicated ports so the smoke test never attaches to a running development server.
const CLIENT_PORT = 5174;
const SERVER_PORT = 3100;
const clientUrl = `http://localhost:${CLIENT_PORT}`;
const serverUrl = `http://127.0.0.1:${SERVER_PORT}`;

// Set PLAYWRIGHT_CHANNEL=msedge or chrome to use an installed browser. Leave it
// unset (as CI does) for the Playwright-managed Chromium build.
const channel = process.env['PLAYWRIGHT_CHANNEL'];
const isCI = Boolean(process.env['CI']);

export default defineConfig({
  testDir: './tests/e2e',
  forbidOnly: isCI,
  retries: 0,
  // Keeps author names, email addresses, and diffs out of the uploaded report.
  captureGitInfo: { commit: false, diff: false },
  // In CI also annotate failures and keep an HTML report to upload.
  reporter: isCI ? [['list'], ['github'], ['html', { open: 'never' }]] : 'list',
  globalTimeout: isCI ? 5 * 60_000 : 0,
  use: { baseURL: clientUrl, trace: 'retain-on-failure' },
  metadata: { serverUrl },
  projects: [
    {
      name: 'chromium',
      use: { ...devices['Desktop Chrome'], ...(channel ? { channel } : {}) },
    },
  ],
  webServer: [
    {
      // No file watcher: a startup failure ends the process, and edits cannot
      // restart the server during a run.
      command: 'node --import tsx src/server.ts',
      cwd: 'server',
      url: `${serverUrl}/health`,
      reuseExistingServer: false,
      timeout: 60_000,
      // The logger writes errors to stdout; show them in the test output.
      stdout: 'pipe',
      env: {
        NODE_ENV: 'test',
        HOST: '127.0.0.1',
        PORT: String(SERVER_PORT),
        CLIENT_ORIGIN: clientUrl,
        LOG_LEVEL: 'warn',
      },
    },
    {
      // Called on the workspace directly: nested npm scripts do not forward the flag.
      command: `npm run dev --workspace client -- --port ${CLIENT_PORT}`,
      url: clientUrl,
      reuseExistingServer: false,
      timeout: 60_000,
    },
  ],
});
