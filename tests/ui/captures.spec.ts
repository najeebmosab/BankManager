/** Screenshots for the visual comparison with the approved captures (not assertions). */
import { mkdirSync } from 'node:fs';
import path from 'node:path';
import { STATES } from './states.js';
import { animationsDone, CAPTURES, open, SECTIONS } from './support.js';
import { test } from './session.js';

const PAGES: readonly (readonly [string, string])[] = [
  ['shell-overview', '/'],
  ['shell-customers', '/customers'],
  ['shell-account-detail', '/accounts/example'],
  ['shell-profile', '/profile'],
  ['shell-settings', '/settings'],
  ['shell-audit-logs', '/audit-logs'],
  ['shell-403', '/403'],
  ['shell-404', '/no-such-page'],
  ...SECTIONS.map((section) => [`showcase-${section}`, `/showcase/${section}`] as const),
];

const SIZES = [
  [390, 844],
  [768, 1024],
  [1440, 900],
  [1920, 1080],
  [2560, 1440],
] as const;

test.use({ contextOptions: { reducedMotion: 'reduce' } });

for (const [width, height] of SIZES) {
  const size = `${width}x${height}`;
  test(`pages ${size}`, async ({ page }) => {
    test.setTimeout(240_000);
    const folder = path.join(CAPTURES, size);
    mkdirSync(folder, { recursive: true });
    await page.setViewportSize({ width, height });
    for (const [name, url] of PAGES) {
      await open(page, url);
      await page.screenshot({
        path: path.join(folder, `${name}.jpg`),
        type: 'jpeg',
        quality: 75,
        fullPage: true,
        animations: 'disabled',
      });
    }
  });
}

for (const [width, height] of [
  [390, 844],
  [768, 1024],
  [1440, 900],
  [844, 390],
] as const) {
  const size = `${width}x${height}`;
  test.describe(`states ${size}`, () => {
    test.use({ viewport: { width, height } });
    for (const state of STATES) {
      if (state.maxWidth !== undefined && width > state.maxWidth) continue;
      test(state.name, async ({ page }) => {
        const folder = path.join(CAPTURES, 'states', size);
        mkdirSync(folder, { recursive: true });
        await state.show(page);
        await animationsDone(page);
        await page.screenshot({
          path: path.join(folder, `${state.name}.jpg`),
          type: 'jpeg',
          quality: 75,
        });
      });
    }
  });
}
