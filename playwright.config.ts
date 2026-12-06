import './runtime-guard.mjs';
import { randomBytes } from 'node:crypto';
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
  // One browser at a time: the tests share one database and the development computer
  // has 8 GB of memory.
  workers: 1,
  fullyParallel: false,
  // Keeps author names, email addresses, and diffs out of the uploaded report.
  captureGitInfo: { commit: false, diff: false },
  // In CI also annotate failures and keep an HTML report to upload.
  reporter: isCI ? [['list'], ['github'], ['html', { open: 'never' }]] : 'list',
  globalTimeout: isCI ? 30 * 60_000 : 0,
  // No trace: it would keep the passwords, tokens, and cookies of a run.
  use: { baseURL: clientUrl, trace: 'off' },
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
        APP_BASE_URL: clientUrl,
        // Synthetic secrets for this run only; they take precedence over any file.
        JWT_ACCESS_SECRET: randomBytes(32).toString('base64url'),
        REFRESH_TOKEN_HMAC_SECRET: randomBytes(32).toString('base64url'),
        PASSWORD_BLOCKLIST_MODE: 'rules-only',
        MAIL_TRANSPORT: 'file',
        MAIL_OUTBOX_DIR: '.local/mail-outbox/e2e',
      },
    },
    {
      // Called on the workspace directly: nested npm scripts do not forward the flag.
      command: `npm run dev --workspace client -- --port ${CLIENT_PORT}`,
      url: clientUrl,
      reuseExistingServer: false,
      timeout: 60_000,
      // The proxy of this run points at the server above (S4-1).
      env: { API_PROXY_TARGET: serverUrl },
    },
  ],
});
