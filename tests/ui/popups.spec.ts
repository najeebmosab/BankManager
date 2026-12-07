/**
 * Where popups live in the document, whether hidden content can be reached while one is
 * open, and where focus goes afterwards. The accessibility tree of each open state is
 * recorded for review. Neither replaces a screen reader test.
 */
import { expect, type Locator, type Page } from '@playwright/test';
import { mountOverlayHarness } from './harness.js';
import { animationsDone, appendReport, collectBrowserErrors, focused, open } from './support.js';
import { test } from './session.js';

let errors: string[] = [];
test.beforeEach(({ page }) => {
  errors = collectBrowserErrors(page);
});
test.afterEach(() => {
  expect.soft(errors, 'console errors and warnings').toEqual([]);
});

interface Placement {
  container: string;
  inViewport: boolean;
  onTop: boolean;
}

const placement = (popup: Locator): Promise<Placement> =>
  popup.evaluate((node) => {
    const owner = node.closest(
      'main, header, aside, nav, footer, [role="dialog"], [role="alertdialog"]',
    );
    const rect = node.getBoundingClientRect();
    const hit = document.elementFromPoint(rect.x + rect.width / 2, rect.y + rect.height / 2);
    const style = getComputedStyle(node);
    return {
      container: owner ? owner.tagName.toLowerCase() : 'none',
      inViewport:
        rect.left >= -0.5 &&
        rect.top >= -0.5 &&
        rect.right <= document.documentElement.clientWidth + 0.5 &&
        rect.bottom <= window.innerHeight + 0.5,
      // A tooltip ignores the pointer, so it cannot be hit-tested.
      onTop: style.pointerEvents === 'none' || node.contains(hit),
    };
  });

/** Focusable elements that assistive technology is told to ignore. */
const hiddenButReachable = (page: Page) =>
  page.evaluate(() =>
    [
      ...document.querySelectorAll<HTMLElement>(
        'a[href], button, input, select, textarea, [tabindex]',
      ),
    ]
      .filter(
        (node) =>
          node.tabIndex >= 0 &&
          !node.matches(':disabled') &&
          node.checkVisibility() &&
          node.closest('[aria-hidden="true"]') !== null &&
          node.closest('[inert]') === null,
      )
      .map((node) => node.outerHTML.slice(0, 120)),
  );

/**
 * For a modal dialog the page behind it stays in the document, hidden from assistive
 * technology. Returns every hidden element that keeps focus when focus is forced on it.
 */
const hiddenThatKeepsFocus = (page: Page) =>
  page.evaluate(async () => {
    const kept: string[] = [];
    const hidden = document.querySelectorAll<HTMLElement>(
      '[aria-hidden="true"] :is(a[href], button, input, select, textarea, [tabindex]), ' +
        ':is(a[href], button, input, select, textarea, [tabindex])[aria-hidden="true"]',
    );
    for (const node of hidden) {
      node.focus();
      await new Promise((resolve) => setTimeout(resolve, 20));
      if (document.activeElement === node) kept.push(node.outerHTML.slice(0, 120));
    }
    return { tried: hidden.length, kept };
  });

/** The open bubble; a tooltip that is closing may still be in the document for a frame. */
async function openBubble(page: Page) {
  const bubbles = page.locator('[data-radix-popper-content-wrapper] > *');
  await expect(bubbles).toHaveCount(1);
  return bubbles;
}

const hiddenCount = (page: Page) => page.locator('[aria-hidden="true"]:not(svg)').count();

async function record(page: Page, label: string, scope: Locator) {
  appendReport('accessibility-tree.jsonl', {
    label,
    viewport: page.viewportSize(),
    focused: await focused(page),
    tree: await scope.ariaSnapshot(),
  });
}

async function checkOpenPopup(page: Page, popup: Locator, label: string, container: string) {
  await expect(popup).toBeVisible();
  await animationsDone(page);
  expect(await placement(popup), label).toEqual({ container, inViewport: true, onTop: true });
  await record(page, label, page.locator('body'));
}

for (const [width, height] of [
  [320, 640],
  [390, 844],
  [1440, 900],
  [844, 390],
] as const) {
  test.describe(`popups ${width}x${height}`, () => {
    test.use({ viewport: { width, height } });

    test('user menu: inside the banner, nothing hidden, focus returns', async ({ page }) => {
      await open(page, '/');
      const trigger = page.locator('button[aria-label$="account menu"]');
      await trigger.focus();
      await page.keyboard.press('Enter');
      const menu = page.getByRole('menu');
      await checkOpenPopup(page, menu, 'user menu', 'header');
      expect(await hiddenButReachable(page)).toEqual([]);
      await page.keyboard.press('Escape');
      await expect(menu).toBeHidden();
      await expect(trigger).toBeFocused();
    });

    test('row menu on the last row: inside main, visible, focus returns', async ({ page }) => {
      await open(page, '/showcase/data-table');
      const trigger = page
        .getByRole('button', { name: /Actions for ACC-/ })
        .filter({ visible: true })
        .last();
      await trigger.focus();
      await page.keyboard.press('Enter');
      const menu = page.getByRole('menu');
      await checkOpenPopup(page, menu, 'row menu', 'main');
      expect(await hiddenButReachable(page)).toEqual([]);
      await page.keyboard.press('Escape');
      await expect(menu).toBeHidden();
      await expect(trigger).toBeFocused();
    });

    test('a menu closed by Tab leaves focus on a reachable control', async ({ page }) => {
      await open(page, '/showcase/actions');
      const trigger = page.getByRole('button', { name: 'Actions for Dana Example' });
      await trigger.focus();
      await page.keyboard.press('Enter');
      await checkOpenPopup(page, page.getByRole('menu'), 'action menu', 'main');
      await page.keyboard.press('Tab');
      expect(await focused(page)).not.toBe('body');
      expect(await hiddenButReachable(page)).toEqual([]);
    });

    test('tooltip: inside main, Escape hides it and focus stays', async ({ page }) => {
      await open(page, '/showcase/actions');
      const trigger = page.getByRole('button', { name: 'Button with tooltip' });
      await trigger.focus();
      await page.keyboard.press('Shift+Tab');
      await expect((await openBubble(page)).first()).toContainText('Edit');
      await page.keyboard.press('Tab');
      await expect(page.getByRole('tooltip', { name: 'Edit' })).toHaveCount(0);
      const bubble = await openBubble(page);
      await checkOpenPopup(page, bubble, 'tooltip', 'main');
      await expect(trigger).toHaveAccessibleDescription(/.+/);
      expect(await hiddenButReachable(page)).toEqual([]);
      await page.keyboard.press('Escape');
      await expect(bubble).toHaveCount(0);
      await expect(trigger).toBeFocused();
    });

    test('native select: focus stays and nothing on the page is hidden', async ({ page }) => {
      await open(page, '/showcase/form-fields');
      const select = page.getByRole('combobox', { name: 'Role', exact: true }).first();
      await select.focus();
      const before = await hiddenCount(page);
      await select.click();
      await expect(select).toBeFocused();
      expect(await hiddenCount(page)).toBe(before);
      expect(await hiddenButReachable(page)).toEqual([]);
      await expect(page.getByRole('main')).toBeVisible();
      await record(page, 'native select open', page.getByRole('main'));
      await page.keyboard.press('Escape');
      await expect(select).toBeFocused();
    });

    test('inside a dialog, menus stay in it and focus is trapped', async ({ page }) => {
      await mountOverlayHarness(page);
      const opener = page.getByRole('button', { name: 'Actions for harness row' });
      await opener.focus();
      await page.keyboard.press('Enter');
      await page.keyboard.press('Enter');
      const dialog = page.getByRole('dialog', { name: 'Harness dialog' });
      await expect(dialog).toBeVisible();
      await animationsDone(page);
      const forced = await hiddenThatKeepsFocus(page);
      expect(forced.tried, 'the page behind the dialog was checked').toBeGreaterThan(0);
      expect(forced.kept).toEqual([]);
      for (let step = 0; step < 14; step += 1) {
        await page.keyboard.press(step < 10 ? 'Tab' : 'Shift+Tab');
        expect(
          await dialog.evaluate((node) => node.contains(document.activeElement)),
          `focus inside the dialog at step ${step}`,
        ).toBe(true);
      }
      const inner = dialog.getByRole('button', { name: 'Inner menu' });
      await inner.focus();
      await page.keyboard.press('Enter');
      const menu = page.getByRole('menu');
      await checkOpenPopup(page, menu, 'menu in dialog', 'div');
      expect(await menu.evaluate((node) => node.closest('[role="dialog"]') !== null)).toBe(true);
      await page.keyboard.press('Escape');
      await expect(inner).toBeFocused();
      await expect(dialog).toBeVisible();
      // A press elsewhere in the dialog closes the menu and keeps the new focus.
      await page.keyboard.press('Enter');
      await expect(menu).toBeVisible();
      const name = dialog.getByRole('textbox', { name: 'Harness name' });
      await name.click();
      await expect(menu).toBeHidden();
      await expect(name).toBeFocused();
      // Tab away from a button whose tooltip is open reaches the next control.
      const hinted = dialog.getByRole('button', { name: 'Inner tooltip button' });
      await inner.focus();
      await page.keyboard.press('Tab');
      await expect(hinted).toBeFocused();
      await expect(page.getByRole('tooltip')).toBeAttached();
      await page.keyboard.press('Tab');
      await expect(dialog.getByRole('button', { name: 'Show toast' })).toBeFocused();
      // The closed tooltip must finish fading out first (see overlays.spec.ts).
      await expect(page.getByRole('tooltip')).toHaveCount(0);
      await page.keyboard.press('Shift+Tab');
      await expect(hinted).toBeFocused();
      await expect(page.getByRole('tooltip')).toBeAttached();
      // The first Escape belongs to the tooltip, the next one to the dialog.
      await page.keyboard.press('Escape');
      await expect(page.getByRole('tooltip')).toHaveCount(0);
      await expect(dialog).toBeVisible();
      await page.keyboard.press('Escape');
      await expect(dialog).toBeHidden();
      await expect(opener).toBeFocused();
    });
  });
}

test.describe('collapsed sidebar', () => {
  test.use({ viewport: { width: 1440, height: 900 } });

  test('the rail tooltip is inside the complementary landmark and not clipped', async ({
    page,
  }) => {
    await open(page, '/');
    await page.getByRole('button', { name: 'Collapse sidebar' }).click();
    await animationsDone(page);
    await page.getByRole('complementary').getByRole('link', { name: 'Reports' }).focus();
    await page.keyboard.press('Shift+Tab');
    await expect((await openBubble(page)).first()).toContainText('Roles');
    await page.keyboard.press('Tab');
    await expect(page.getByRole('tooltip', { name: /Roles/ })).toHaveCount(0);
    const bubble = await openBubble(page);
    await checkOpenPopup(page, bubble, 'rail tooltip', 'aside');
  });
});
