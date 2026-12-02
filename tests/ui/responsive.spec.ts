/** T-UI-01: no page-level horizontal overflow, clipped control, or console error. */
import { expect } from '@playwright/test';
import { AUTH_STATES } from './auth-states.js';
import {
  ALL_ROUTES,
  animationsDone,
  appendReport,
  collectBrowserErrors,
  frames,
  inspectLayout,
  open,
  VIEWPORTS,
} from './support.js';
import { test } from './session.js';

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

/**
 * The public pages and restore screens need their own answers, so they are reached as
 * states. A refused or unanswered request is part of many of them: the browser notes it
 * and the application reports it, so only script errors fail here.
 */
for (const state of AUTH_STATES) {
  test(`responsive state ${state.name}`, async ({ page }) => {
    const errors: string[] = [];
    page.on('pageerror', (error) => errors.push(error.message));
    const failures: string[] = [];

    await page.setViewportSize({ width: 320, height: 640 });
    await state.show(page);
    for (const [width, height] of VIEWPORTS) {
      await page.setViewportSize({ width, height });
      await animationsDone(page);
      const result = await inspectLayout(page);
      if (result.pageOverflow > 0) {
        failures.push(`${width}x${height}: page is ${result.pageOverflow}px wider`);
      }
      failures.push(...result.problems.map((problem) => `${width}x${height}: ${problem}`));
    }
    appendReport('responsive.jsonl', {
      route: `state:${state.name}`,
      sizes: VIEWPORTS.length,
      failures,
      errors,
    });
    expect.soft(failures, 'layout problems').toEqual([]);
    expect(errors, 'script errors').toEqual([]);
  });
}

/** SYS-LOAD and SYS-503 against the approved geometry (docs/design/screenshots). */
const authState = (name: string) => {
  const state = AUTH_STATES.find((candidate) => candidate.name === name);
  if (!state) throw new Error(`There is no state ${name}.`);
  return state;
};

for (const [width, cardWidth] of [
  [390, 358],
  [1440, 400],
] as const) {
  test(`restore placeholder and spinner at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 844 });
    await authState('session-restoring').show(page);
    const card = page.locator('main > div[aria-hidden="true"]');
    await animationsDone(page);

    expect((await card.boundingBox())?.width).toBe(cardWidth);
    await expect(card.locator('[data-skeleton-item]')).toHaveCount(3);
    const text = await page.evaluate(() => getComputedStyle(document.body).color);
    await expect(page.locator('main [role="status"] svg')).toHaveCSS('color', text);
  });
}

for (const width of [320, 360, 390, 430, 1440]) {
  test(`the copy button stays with the request ID at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 844 });
    await authState('session-unavailable').show(page);
    await animationsDone(page);

    const gap = await page.getByRole('button', { name: 'Copy request ID' }).evaluate((button) => {
      // The last character of the value, wherever the value wrapped.
      const value = button.parentElement?.firstElementChild?.firstChild;
      if (!(value instanceof Text)) throw new Error('The value has no text beside its button.');
      const range = document.createRange();
      range.setStart(value, value.length - 1);
      range.setEnd(value, value.length);
      const text = range.getBoundingClientRect();
      const control = button.getBoundingClientRect();
      return {
        horizontal: control.left - text.right,
        vertical: Math.abs(control.top + control.height / 2 - (text.top + text.height / 2)),
      };
    });

    expect(gap.horizontal).toBeGreaterThanOrEqual(0);
    expect(gap.horizontal).toBeLessThanOrEqual(8);
    expect(gap.vertical).toBeLessThanOrEqual(8);
    expect((await inspectLayout(page)).pageOverflow).toBeLessThanOrEqual(0);
  });
}
