/** Layering and focus of menus, selects, tooltips, and toasts around a dialog. */
import { expect, type Locator, type Page } from '@playwright/test';
import { mountOverlayHarness } from './harness.js';
import { animationsDone, box, collectBrowserErrors, focused, open } from './support.js';
import { test } from './session.js';

let errors: string[] = [];
test.beforeEach(({ page }) => {
  errors = collectBrowserErrors(page);
});
test.afterEach(() => {
  expect.soft(errors, 'console errors and warnings').toEqual([]);
});

/** The element is the one a pointer would hit at its own centre. */
const onTop = (locator: Locator) =>
  locator.evaluate((node) => {
    const rect = node.getBoundingClientRect();
    const hit = document.elementFromPoint(rect.x + rect.width / 2, rect.y + rect.height / 2);
    return node.contains(hit);
  });

async function openFromRowMenu(page: Page) {
  await mountOverlayHarness(page);
  const trigger = page.getByRole('button', { name: 'Actions for harness row' });
  await trigger.focus();
  await page.keyboard.press('Enter');
  await expect(page.getByRole('menuitem', { name: 'Edit row' })).toBeFocused();
  await page.keyboard.press('Enter');
  const dialog = page.getByRole('dialog', { name: 'Harness dialog' });
  await expect(dialog).toBeVisible();
  await animationsDone(page);
  return { dialog, trigger };
}

for (const [width, height] of [
  [390, 844],
  [1440, 900],
] as const) {
  test.describe(`${width}x${height}`, () => {
    test.use({ viewport: { width, height } });

    test('a dialog from a row menu returns focus to the menu button', async ({ page }) => {
      const { dialog, trigger } = await openFromRowMenu(page);
      await expect(page.getByRole('textbox', { name: 'Harness name' })).toBeFocused();
      await page.keyboard.press('Escape');
      await expect(dialog).toBeHidden();
      await expect(trigger).toBeFocused();
      expect(await page.evaluate(() => getComputedStyle(document.body).pointerEvents)).toBe('auto');
    });

    test('focus goes to the heading when the opener is gone', async ({ page }) => {
      const { dialog } = await openFromRowMenu(page);
      await dialog.getByRole('button', { name: 'Remove the row' }).click();
      await page.keyboard.press('Escape');
      await expect(dialog).toBeHidden();
      await expect(page.getByRole('heading', { name: 'Overlay harness' })).toBeFocused();
    });

    test('a select inside a dialog is operated by keyboard and keeps focus', async ({ page }) => {
      const { dialog } = await openFromRowMenu(page);
      const select = dialog.getByRole('combobox', { name: 'Harness choice' });
      await select.focus();
      // A closed native select takes typed characters as a choice.
      await page.keyboard.type('Choice 30');
      await expect(select.locator('option:checked')).toHaveText('Choice 30');
      await expect(select).toBeFocused();
      await expect(dialog).toBeVisible();
      await page.keyboard.press('Tab');
      await expect(dialog.getByRole('button', { name: 'Inner menu' })).toBeFocused();
    });

    test('a select list can be used with the pointer inside a dialog', async ({ page }) => {
      const { dialog } = await openFromRowMenu(page);
      const select = dialog.getByRole('combobox', { name: 'Harness choice' });
      expect(await onTop(select)).toBe(true);
      await select.selectOption({ label: 'Choice 2' });
      await expect(select.locator('option:checked')).toHaveText('Choice 2');
      await expect(dialog).toBeVisible();
    });

    test('a menu opens above the dialog and Escape closes only it', async ({ page }) => {
      const { dialog } = await openFromRowMenu(page);
      const trigger = page.getByRole('button', { name: 'Inner menu' });
      await trigger.focus();
      await page.keyboard.press('Enter');
      const item = page.getByRole('menuitem', { name: 'Inner item' });
      await expect(item).toBeFocused();
      await animationsDone(page);
      expect(await onTop(item)).toBe(true);
      await page.keyboard.press('Escape');
      await expect(item).toBeHidden();
      await expect(dialog).toBeVisible();
      await expect(trigger).toBeFocused();
    });

    test('a tooltip is drawn above the dialog', async ({ page }) => {
      const { dialog } = await openFromRowMenu(page);
      const trigger = page.getByRole('button', { name: 'Inner tooltip button' });
      // TEMPORARY CI diagnostic: remove with the next commit.
      await page.evaluate(() => {
        const log: string[] = [];
        Object.assign(window, { diag: log });
        const name = (node: unknown) =>
          node instanceof Element
            ? `${node.tagName}:${node.getAttribute('aria-label') ?? node.getAttribute('role') ?? ''}`
            : 'document';
        const add = (text: string) => log.push(`${Math.round(performance.now())} ${text}`);
        for (const type of ['focusin', 'focusout', 'scroll', 'keydown', 'keyup', 'pointermove', 'pointerdown', 'tooltip.open']) {
          document.addEventListener(type, (event) => add(`${type} ${name(event.target)}`), true);
        }
        new MutationObserver((records) => {
          for (const record of records) {
            if (record.type === 'attributes') add(`state ${name(record.target)}=${(record.target as Element).getAttribute('data-state')}`);
            else for (const node of record.addedNodes) add(`added ${name(node)}`);
          }
        }).observe(document.body, { subtree: true, childList: true, attributeFilter: ['data-state'] });
      });
      await trigger.focus();
      await expect(trigger).toBeFocused();
      await page.keyboard.press('Shift+Tab');
      await expect(page.getByRole('button', { name: 'Inner menu' })).toBeFocused();
      await page.keyboard.press('Tab');
      await expect(trigger).toBeFocused();
      await page.waitForTimeout(1000);
      const diag = await page.evaluate(() => ({
        log: (window as unknown as { diag: string[] }).diag.slice(-60),
        tooltips: [...document.querySelectorAll('[role="tooltip"]')].map(
          (node) => `hidden=${node.closest('[aria-hidden="true"]') !== null}`,
        ),
        active: document.activeElement?.outerHTML.slice(0, 300),
        visible: document.visibilityState,
        focus: document.hasFocus(),
      }));
      process.stdout.write(`
::warning title=diag::${JSON.stringify(diag)}
`);
      await expect(page.getByRole('tooltip', { name: 'Inner tooltip button' })).toBeAttached();
      const levels = await page.evaluate(() => {
        const level = (node: Element | null | undefined) =>
          node ? Number(getComputedStyle(node).zIndex) : Number.NaN;
        return {
          tooltip: level(document.querySelector('[data-radix-popper-content-wrapper]')),
          overlay: level(document.querySelector('[role="dialog"]')?.parentElement),
        };
      });
      expect(levels.tooltip).toBeGreaterThan(levels.overlay);
      await page.keyboard.press('Escape');
      await expect(page.getByRole('tooltip')).toHaveCount(0);
      await expect(dialog).toBeVisible();
    });

    test('a toast shows above the dialog and can be dismissed without closing it', async ({
      page,
    }) => {
      const { dialog } = await openFromRowMenu(page);
      await dialog.getByRole('button', { name: 'Show toast' }).click();
      const toast = page.locator('li').filter({ hasText: 'Harness warning' });
      await expect(toast).toBeVisible();
      await animationsDone(page);
      expect(await onTop(toast), 'the toast is above the scrim and dialog').toBe(true);
      const dismiss = toast.locator('button');
      await dismiss.click();
      await expect(toast).toHaveCount(0);
      await expect
        .soft(dialog, `dismissing a toast keeps the dialog open (${await focused(page)})`)
        .toBeVisible();
    });
  });
}

test.describe('toasts on the page', () => {
  for (const width of [320, 1440]) {
    test(`appear at the bottom right, persist errors, and are dismissible at ${width}px`, async ({
      page,
    }) => {
      await page.setViewportSize({ width, height: 800 });
      await page.clock.install();
      await open(page, '/showcase/feedback');
      await page.getByRole('button', { name: 'Show success message' }).click();
      await page.getByRole('button', { name: 'Show error message' }).click();
      await page.mouse.move(0, 0);
      const success = page.locator('li').filter({ hasText: 'Customer saved' });
      const failure = page.locator('li').filter({ hasText: 'could not be confirmed' });
      await expect(success).toBeVisible();
      await page.clock.runFor(500);
      // The entrance moves the message, and the fake clock does not drive CSS animations.
      await animationsDone(page);
      const rect = await box(failure);
      expect(width - (rect.x + rect.width)).toBeCloseTo(16, 0);
      expect(800 - (rect.y + rect.height)).toBeCloseTo(16, 0);
      if (width === 320) expect(rect.width).toBeCloseTo(288, 0);
      else expect(rect.width).toBeLessThanOrEqual(384.5);
      // Focus left the toast area, otherwise the timers stay paused.
      await page.locator('h1').click();
      await page.clock.runFor(7000);
      await expect(success).toHaveCount(0);
      await expect(failure).toBeVisible();
      await page.keyboard.press('F8');
      await page.keyboard.press('Tab');
      await page.keyboard.press('Tab');
      await failure.getByRole('button', { name: 'Dismiss message' }).click();
      await expect(failure).toHaveCount(0);
    });
  }
});
