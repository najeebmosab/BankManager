import { test } from '@playwright/test';
import { ALL_ROUTES } from './support.js';

test('warm up the development server', async ({ page }) => {
  for (const route of ALL_ROUTES) {
    await page.goto(route);
    await page.locator('h1').first().waitFor();
  }
});
