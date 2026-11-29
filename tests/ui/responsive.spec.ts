/** T-UI-01: no page-level horizontal overflow, clipped control, or console error. */
import { expect, test } from '@playwright/test';
import {
  ALL_ROUTES,
  appendReport,
  collectBrowserErrors,
  frames,
  inspectLayout,
  open,
  VIEWPORTS,
} from './support.js';

test.use({ contextOptions: { reducedMotion: 'reduce' } });

for (const route of ALL_ROUTES) {
  test(`responsive ${route}`, async ({ page }) => {
    const errors = collectBrowserErrors(page);
    const failures: string[] = [];
    const check = async (label: string) => {
      const result = await inspectLayout(page);
      if (result.pageOverflow > 0) {
        failures.push(`${label}: page is ${result.pageOverflow}px wider than the viewport`);
      }
      failures.push(...result.problems.map((problem) => `${label}: ${problem}`));
    };

    // A real load at the narrowest and a wide size, then resizing between all sizes.
    for (const width of [320, 1440]) {
      await page.setViewportSize({ width, height: 800 });
      await open(page, route);
      await check(`load ${width}`);
    }
    for (const [width, height] of VIEWPORTS) {
      await page.setViewportSize({ width, height });
      await frames(page);
      await check(`${width}x${height}`);
    }
    appendReport('responsive.jsonl', { route, sizes: VIEWPORTS.length, failures, errors });
    expect.soft(failures, 'layout problems').toEqual([]);
    expect(errors, 'console errors and warnings').toEqual([]);
  });
}
