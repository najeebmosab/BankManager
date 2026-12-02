/** Coarse pointer: 44px buttons and inputs, 24px minimum, 16px input text. */
import { expect, type Page } from '@playwright/test';
import {
  ALL_ROUTES,
  animationsDone,
  appendReport,
  box,
  collectBrowserErrors,
  open,
} from './support.js';
import { test } from './session.js';

function undersized(page: Page, scope = 'body') {
  return page.evaluate((root) => {
    const selector = [
      'a[href]',
      'button',
      'input:not([type="hidden"])',
      'select',
      'textarea',
      '[role="button"]',
      '[role="combobox"]',
      '[role="checkbox"]',
      '[role="radio"]',
      '[role="tab"]',
      '[role="menuitem"]',
      '[role="option"]',
    ].join(',');
    const problems: string[] = [];
    let measured = 0;
    for (const element of document.querySelectorAll<HTMLElement>(`${root} :is(${selector})`)) {
      if (!element.checkVisibility({ opacityProperty: true, visibilityProperty: true })) continue;
      if (element.closest('[aria-hidden="true"], .sr-only')) continue;
      const bounds = element.getBoundingClientRect();
      let { width, height } = bounds;
      const { bottom } = bounds;
      if (width <= 1 || height <= 1 || bottom <= 0) continue;
      measured += 1;
      const name = (
        element.getAttribute('aria-label') ??
        element.getAttribute('name') ??
        element.textContent
      )
        .trim()
        .slice(0, 50);
      const description = `<${element.tagName.toLowerCase()}> "${name}"`;
      const style = getComputedStyle(element);
      const role = element.getAttribute('role');
      const toggle = role === 'checkbox' || role === 'radio';
      const link = element.tagName === 'A' && role === null;
      // A label is part of the target of its checkbox or radio button.
      if (toggle) {
        for (const label of (element as HTMLButtonElement).labels) {
          const rect = label.getBoundingClientRect();
          width += rect.width;
          height = Math.max(height, rect.height);
        }
      }
      // WCAG 2.5.8 exempts a link inside a line of text.
      const inText =
        link &&
        element.parentElement !== null &&
        [...element.parentElement.childNodes].some(
          (node) => node.nodeType === Node.TEXT_NODE && (node.textContent ?? '').trim() !== '',
        );
      const size = `${Math.round(width * 10) / 10}x${Math.round(height * 10) / 10}`;
      if (!inText && (width < 23.5 || height < 23.5)) {
        problems.push(`under 24px: ${description} ${size}`);
      }
      const needs44 =
        !toggle &&
        (element.matches('button, input, textarea, select') ||
          role === 'combobox' ||
          role === 'menuitem' ||
          role === 'option');
      if (needs44 && height < 43.5) problems.push(`under 44px high: ${description} ${size}`);
      if (needs44 && element.matches('button[aria-label]') && width < 43.5) {
        problems.push(`under 44px wide: ${description} ${size}`);
      }
      if (
        (element.matches('input, textarea, select') || role === 'combobox') &&
        Number.parseFloat(style.fontSize) < 16
      ) {
        problems.push(`input text ${style.fontSize}: ${description}`);
      }
    }
    return { measured, problems: [...new Set(problems)] };
  }, scope);
}

for (const viewport of [
  { width: 390, height: 844 },
  { width: 820, height: 1180 },
]) {
  test.describe(`touch ${viewport.width}px`, () => {
    test.use({ viewport, hasTouch: true, isMobile: true });

    for (const route of ALL_ROUTES) {
      test(`targets on ${route}`, async ({ page }) => {
        const errors = collectBrowserErrors(page);
        await open(page, route);
        expect(await page.evaluate(() => matchMedia('(pointer: coarse)').matches)).toBe(true);
        const { measured, problems } = await undersized(page);
        appendReport('touch.jsonl', { width: viewport.width, route, measured, problems });
        expect(problems).toEqual([]);
        expect(errors).toEqual([]);
      });
    }

    test('targets in open states', async ({ page }) => {
      const found: Record<string, string[]> = {};
      const record = async (state: string, scope: string) => {
        await animationsDone(page);
        const { measured, problems } = await undersized(page, scope);
        appendReport('touch.jsonl', { width: viewport.width, state, measured, problems });
        expect(measured, `${state} has targets`).toBeGreaterThan(0);
        if (problems.length > 0) found[state] = problems;
      };

      await open(page, '/');
      await page.getByRole('button', { name: 'Open navigation' }).tap();
      await record('drawer', '[role="dialog"]');
      await page.keyboard.press('Escape');
      await page.locator('button[aria-label$="account menu"]').tap();
      await record('user menu', '[role="menu"]');

      await open(page, '/showcase/dialogs');
      for (const size of ['sm', 'lg']) {
        await page.getByRole('button', { name: `Open ${size}`, exact: true }).tap();
        await record(`dialog ${size}`, '[role="dialog"]');
        await page.keyboard.press('Escape');
        await expect(page.getByRole('dialog')).toHaveCount(0);
      }
      await page.getByRole('button', { name: 'Add person', exact: true }).tap();
      await record('form dialog', '[role="dialog"]');
      await page.getByRole('textbox', { name: 'First name' }).fill('x');
      await page.getByRole('button', { name: 'Cancel' }).tap();
      await record('discard dialog', '[role="alertdialog"]');

      await open(page, '/showcase/form-validation');
      await page.getByRole('button', { name: 'Save', exact: true }).tap();
      await record('form errors', 'main');
      // The option list is drawn by the platform, so only the control can be measured.
      const role = page.getByRole('combobox', { name: 'Role' });
      expect((await box(role)).height).toBeGreaterThanOrEqual(43.5);
      await expect(role).toHaveCSS('font-size', '16px');

      await open(page, '/showcase/feedback');
      await page.getByRole('button', { name: 'Show error message' }).tap();
      await record('toast', 'ol');

      await open(page, '/showcase/data-table');
      const filters = page.getByRole('button', { name: /^Filters/ });
      if (await filters.isVisible()) await filters.tap();
      await record('filters', 'main');
      await page
        .getByRole('button', { name: /Actions for ACC-/ })
        .filter({ visible: true })
        .first()
        .tap();
      await record('row menu', '[role="menu"]');

      expect(found).toEqual({});
    });
  });
}
