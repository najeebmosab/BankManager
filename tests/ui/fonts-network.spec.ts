/** Inter is bundled and used; nothing is requested from another host. */
import { expect } from '@playwright/test';
import { verifyFontsAndNetwork } from './fonts.js';
import { ALL_ROUTES } from './support.js';
import { test } from './session.js';

test('development: local Inter and no external request', async ({ page, baseURL }) => {
  expect(baseURL).toBeDefined();
  await verifyFontsAndNetwork(page, baseURL ?? '', ALL_ROUTES);
});
