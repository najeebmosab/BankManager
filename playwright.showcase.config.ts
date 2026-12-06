/**
 * Portfolio screenshots (not part of the test suites): the end-to-end configuration with
 * its isolated test database, servers, and synthetic data, pointed at tests/showcase.
 * Run: npm run test:e2e -- -c playwright.showcase.config.ts
 */
import { defineConfig } from '@playwright/test';
import base from './playwright.config.js';

export default defineConfig({
  ...base,
  testDir: './tests/showcase',
});
