/** Inter is bundled and used; nothing is requested from another host. */
import { expect, test } from '@playwright/test';
import { verifyFontsAndNetwork } from './fonts.js';
import { ALL_ROUTES } from './support.js';

test('development: local Inter and no external request', async ({ page, baseURL }) => {
  expect(baseURL).toBeDefined();
  await verifyFontsAndNetwork(page, baseURL ?? '', ALL_ROUTES);
});
