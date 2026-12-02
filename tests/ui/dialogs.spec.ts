/** T-UI-02, T-UI-03: dialog sizes, scrolling, focus, discard, and busy behaviour. */
import { expect, type Locator, type Page } from '@playwright/test';
import path from 'node:path';
import {
  animationsDone,
  box,
  CAPTURES,
  collectBrowserErrors,
  countTimers,
  focused,
  frames,
  open,
} from './support.js';
import { test } from './session.js';

const SECTION = '/showcase/dialogs';
const WIDTHS = { sm: 400, md: 560, lg: 800 } as const;
const SIZES = ['sm', 'md', 'lg'] as const;

test.use({ viewport: { width: 1440, height: 900 } });

let errors: string[] = [];
test.beforeEach(({ page }) => {
  errors = collectBrowserErrors(page);
});
test.afterEach(() => {
  expect.soft(errors, 'console errors and warnings').toEqual([]);
});

async function openSize(page: Page, size: string) {
  await page.getByRole('button', { name: `Open ${size}`, exact: true }).click();
  const dialog = page.getByRole('dialog', { name: 'Long content' });
  await expect(dialog).toBeVisible();
  await animationsDone(page);
  return dialog;
}

for (const size of SIZES) {
  test(`${size} dialog is ${WIDTHS[size]}px from 640px, with a fixed header and footer`, async ({
    page,
  }) => {
    await open(page, SECTION);
    for (const [width, height] of [
      [640, 700],
      [1024, 600],
      [1440, 700],
      [2560, 1440],
    ] as const) {
      await page.setViewportSize({ width, height });
      const dialog = await openSize(page, size);
      const rect = await box(dialog);
      const scale = width >= 2560 ? 1.125 : 1;
      expect(rect.width, `width at ${width}`).toBeCloseTo(
        Math.min(WIDTHS[size] * scale, width - 48 * scale),
        0,
      );
      expect(rect.height).toBeLessThanOrEqual(height - 48 * scale + 0.5);
      expect(Math.abs(rect.x - (width - rect.width) / 2)).toBeLessThan(1.5);
      expect(Math.abs(rect.y - (height - rect.height) / 2)).toBeLessThan(1.5);
      await expect(dialog.getByRole('heading', { name: 'Long content' })).toBeFocused();

      const body = dialog.locator('[data-dialog-body]');
      const title = dialog.getByRole('heading', { name: 'Long content' });
      const close = dialog.getByRole('button', { name: 'Close', exact: true });
      if (height <= 700) {
        expect(await body.evaluate((node) => node.scrollHeight > node.clientHeight)).toBe(true);
        await expect(body).toHaveAttribute('tabindex', '0');
        const before = [await box(title), await box(close)];
        await body.hover();
        await page.mouse.wheel(0, 3000);
        await expect(dialog.getByText('Synthetic line 24 of')).toBeInViewport();
        expect([await box(title), await box(close)], 'header and footer stay').toEqual(before);
      }
      await expect(close).toBeInViewport({ ratio: 1 });
      await expect(title).toBeInViewport({ ratio: 1 });
      await page.keyboard.press('Escape');
      await expect(dialog).toBeHidden();
      await expect(page.getByRole('button', { name: `Open ${size}`, exact: true })).toBeFocused();
    }
  });

  test(`${size} dialog below 640px is a ${size === 'lg' ? 'full screen' : 'bottom sheet'}`, async ({
    page,
  }) => {
    await open(page, SECTION);
    for (const [width, height] of [
      [320, 640],
      [390, 844],
      [639, 900],
    ] as const) {
      await page.setViewportSize({ width, height });
      const dialog = await openSize(page, size);
      const rect = await box(dialog);
      expect(rect.x).toBe(0);
      expect(rect.width).toBe(width);
      expect(rect.y + rect.height, 'attached to the bottom').toBeCloseTo(height, 0);
      if (size === 'lg') expect(rect.y).toBe(0);
      else expect(rect.y).toBeGreaterThanOrEqual(15.5);
      await expect(dialog.getByRole('button', { name: 'Close', exact: true })).toBeInViewport({
        ratio: 1,
      });
      await expect(dialog.getByRole('button', { name: 'Close dialog' })).toBeInViewport({
        ratio: 1,
      });
      await page.keyboard.press('Escape');
      await expect(dialog).toBeHidden();
    }
  });

  test(`${size} dialog scrolls as a whole at a short height`, async ({ page }) => {
    await open(page, SECTION);
    for (const [width, height] of [
      [844, 390],
      [1280, 420],
      [568, 320],
      [320, 400],
    ] as const) {
      await page.setViewportSize({ width, height });
      const dialog = await openSize(page, size);
      const rect = await box(dialog);
      expect(rect.y).toBeGreaterThanOrEqual(-0.5);
      expect(rect.y + rect.height).toBeLessThanOrEqual(height + 0.5);
      expect(await dialog.evaluate((node) => node.scrollHeight > node.clientHeight)).toBe(true);
      expect(await dialog.evaluate((node) => getComputedStyle(node).overflowY)).toBe('auto');
      for (const name of ['Close', 'Close dialog']) {
        const control = dialog.getByRole('button', { name, exact: true });
        await control.focus();
        await expect(control).toBeInViewport({ ratio: 1 });
      }
      await dialog.hover();
      await page.mouse.wheel(0, -4000);
      await expect(dialog.getByRole('heading', { name: 'Long content' })).toBeInViewport();
      await page.mouse.wheel(0, 4000);
      await expect(dialog.getByRole('button', { name: 'Close', exact: true })).toBeInViewport({
        ratio: 1,
      });
      await page.keyboard.press('Escape');
      await expect(dialog).toBeHidden();
    }
  });
}

test('a form dialog with errors keeps every control reachable at a short height', async ({
  page,
}) => {
  await page.setViewportSize({ width: 844, height: 320 });
  await open(page, SECTION);
  await page.getByRole('button', { name: 'Add person', exact: true }).click();
  const dialog = page.getByRole('dialog', { name: 'Add person' });
  await dialog.getByRole('button', { name: 'Add person' }).click();
  await expect(dialog.getByRole('alert')).toContainText('2 fields need attention');
  const first = dialog.getByRole('textbox', { name: 'First name' });
  await expect(first).toBeFocused();
  await expect(first).toBeInViewport({ ratio: 1 });
  for (let step = 0; step < 8; step += 1) {
    await page.keyboard.press('Tab');
    await expect(page.locator(':focus'), await focused(page)).toBeInViewport({ ratio: 0.9 });
    expect(await dialog.evaluate((node) => node.contains(document.activeElement))).toBe(true);
  }
});

test('the background is inert and does not scroll', async ({ page }) => {
  await page.setViewportSize({ width: 1024, height: 500 });
  await open(page, SECTION);
  await page.evaluate(() => {
    document.querySelector('main')?.style.setProperty('min-height', '2000px');
  });
  const dialog = await openSize(page, 'sm');
  const before = await page.evaluate(() => window.scrollY);
  await page.mouse.move(20, 250);
  await page.mouse.wheel(0, 800);
  await frames(page);
  await page.waitForTimeout(300);
  expect(await page.evaluate(() => window.scrollY), 'wheel over the scrim').toBe(before);
  await expect(page.locator('#root')).toHaveAttribute('aria-hidden', 'true');
  await expect(page.getByRole('button', { name: 'Open md' })).toHaveCount(0);
  expect(
    await page.evaluate(() => {
      document.querySelector<HTMLElement>('#root button')?.focus();
      return document.querySelector('[role="dialog"]')?.contains(document.activeElement);
    }),
    'programmatic focus cannot leave the dialog',
  ).toBe(true);
  for (const key of ['Tab', 'Shift+Tab']) {
    for (let step = 0; step < 6; step += 1) {
      await page.keyboard.press(key);
      expect(await dialog.evaluate((node) => node.contains(document.activeElement))).toBe(true);
    }
  }
  // A click outside closes an ordinary dialog and does not activate what is below it.
  await page.mouse.click(5, 5);
  await expect(dialog).toBeHidden();
  await expect(page).toHaveURL(/showcase\/dialogs$/);
});

test('form dialog: first field focus, discard flow, and focus return', async ({ page }) => {
  await open(page, SECTION);
  const trigger = page.getByRole('button', { name: 'Add person', exact: true });
  await trigger.focus();
  await page.keyboard.press('Enter');
  const dialog = page.getByRole('dialog', { name: 'Add person' });
  const first = page.getByRole('textbox', { name: 'First name' });
  await expect(first).toBeFocused();
  // Clean: Escape closes without a question.
  await page.keyboard.press('Escape');
  await expect(dialog).toBeHidden();
  await expect(trigger).toBeFocused();

  await trigger.click();
  await first.fill('Sample');
  const discard = page.getByRole('alertdialog', { name: 'Discard unsaved changes?' });
  const ways = {
    Escape: () => page.keyboard.press('Escape'),
    Cancel: () => dialog.getByRole('button', { name: 'Cancel' }).click(),
    'close button': () => dialog.getByRole('button', { name: 'Close dialog' }).click(),
    'outside click': () => page.mouse.click(5, 5),
  };
  for (const [way, close] of Object.entries(ways)) {
    await first.focus();
    await close();
    await expect(discard, way).toBeVisible();
    await expect(discard.getByRole('button', { name: 'Keep editing' })).toBeFocused();
    await animationsDone(page);
    expect((await box(discard)).width).toBe(400);
    await discard.getByRole('button', { name: 'Keep editing' }).click();
    await expect(discard).toBeHidden();
    await expect(first).toHaveValue('Sample');
    await frames(page);
    expect
      .soft(
        await dialog.evaluate((node) => node.contains(document.activeElement)),
        `after ${way}, focus returns into the form: ${await focused(page)}`,
      )
      .toBe(true);
  }
  // Escape on the question keeps editing.
  await first.focus();
  await page.keyboard.press('Escape');
  await expect(discard).toBeVisible();
  // The question must be ready for keys, as above: visible is not yet enough.
  await expect(discard.getByRole('button', { name: 'Keep editing' })).toBeFocused();
  await animationsDone(page);
  await page.keyboard.press('Escape');
  await expect(discard).toBeHidden();
  await expect(dialog).toBeVisible();
  await first.focus();
  await page.keyboard.press('Escape');
  await discard.getByRole('button', { name: 'Discard changes' }).click();
  await expect(dialog).toBeHidden();
  await expect(discard).toBeHidden();
  await expect(trigger).toBeFocused();
  expect(await page.evaluate(() => getComputedStyle(document.body).pointerEvents)).toBe('auto');
  await trigger.click();
  await expect(first).toHaveValue('');
});

test('a busy dialog ignores every way out and a second submit', async ({ page }) => {
  await countTimers(page, 1200);
  await open(page, SECTION);
  const trigger = page.getByRole('button', { name: 'Add person', exact: true });
  await trigger.click();
  const dialog = page.getByRole('dialog', { name: 'Add person' });
  await dialog.getByRole('textbox', { name: 'First name' }).fill('Sample');
  await dialog.getByRole('textbox', { name: 'Last name' }).fill('Person');
  await page.keyboard.press('Enter');
  await page.keyboard.press('Enter');
  await expect(dialog).toHaveAttribute('aria-busy', 'true');
  await expect(dialog.getByRole('button', { name: 'Close dialog' })).toHaveCount(0);
  await expect(dialog.getByRole('button', { name: 'Cancel' })).toBeDisabled();
  const submit = dialog.locator('button[type="submit"]');
  await expect(submit).toHaveAttribute('aria-busy', 'true');
  await expect(submit).toContainText('Saving…');
  await expect(dialog.getByRole('status').filter({ hasText: 'Saving…' })).not.toHaveCount(0);
  await submit.click({ force: true });
  await page.keyboard.press('Escape');
  await page.keyboard.press('Escape');
  await expect(dialog).toBeVisible();
  expect(
    await dialog.evaluate((node) => node.contains(document.activeElement)),
    `focus stays in the busy dialog after keys: ${await focused(page)}`,
  ).toBe(true);
  await page.mouse.click(5, 5);
  await expect(dialog).toBeVisible();
  await expect(page.getByRole('alertdialog')).toHaveCount(0);
  expect
    .soft(
      await dialog.evaluate((node) => node.contains(document.activeElement)),
      `focus stays in the busy dialog after a click on the scrim: ${await focused(page)}`,
    )
    .toBe(true);
  await expect(dialog).toBeHidden();
  await expect(page.getByRole('status').filter({ hasText: 'Person added' })).toBeVisible();
  await expect(trigger).toBeFocused();
  await expect(page.locator('html')).toHaveAttribute('data-requests', '1');
});

test('a refused form keeps its values and shows the request ID', async ({ page }) => {
  await open(page, SECTION);
  await page.getByRole('button', { name: 'Add person (server error)' }).click();
  const dialog = page.getByRole('dialog', { name: 'Add person' });
  await dialog.getByRole('textbox', { name: 'First name' }).fill('Sample');
  await dialog.getByRole('textbox', { name: 'Last name' }).fill('Person');
  await dialog.getByRole('button', { name: 'Add person' }).click();
  await expect(dialog.getByRole('alert')).toContainText('Nothing was saved');
  await expect(dialog.getByRole('alert')).toContainText('req_demo0001');
  await expect(dialog.getByRole('alert')).toBeInViewport();
  await expect(dialog.getByRole('textbox', { name: 'First name' })).toHaveValue('Sample');
  await expect(dialog).not.toHaveAttribute('aria-busy', 'true');
  expect
    .soft(
      await dialog.evaluate((node) => node.contains(document.activeElement)),
      `focus after the refusal: ${await focused(page)}`,
    )
    .toBe(true);
});

for (const [trigger, title] of [
  ['Suspend record', 'Suspend record'],
  ['Deactivate record', 'Deactivate record'],
] as const) {
  test(`confirmation: ${title}`, async ({ page }) => {
    await countTimers(page, 1200);
    await open(page, SECTION);
    const opener = page.getByRole('button', { name: trigger, exact: true });
    await opener.click();
    const dialog = page.getByRole('alertdialog', { name: title });
    const confirm = dialog.getByRole('button', { name: title, exact: true });
    await expect(dialog).toBeVisible();
    await animationsDone(page);
    expect((await box(dialog)).width).toBe(400);
    await expect(dialog).toHaveAccessibleDescription(/.+/);
    await expect(confirm, 'the confirm button never has initial focus').not.toBeFocused();
    await expect(dialog.getByRole('heading', { name: title })).toBeFocused();
    await page.keyboard.press('Escape');
    await expect(dialog).toBeHidden();
    await expect(opener).toBeFocused();
    await opener.click();
    await confirm.focus();
    await page.keyboard.press('Enter');
    await page.keyboard.press('Enter');
    await page.keyboard.press('Escape');
    await expect(dialog).toHaveAttribute('aria-busy', 'true');
    await expect(dialog.getByRole('button', { name: 'Cancel' })).toBeDisabled();
    expect
      .soft(
        await dialog.evaluate((node) => node.contains(document.activeElement)),
        `focus stays in the busy dialog: ${await focused(page)}`,
      )
      .toBe(true);
    await expect(dialog).toBeHidden();
    await expect(opener).toBeFocused();
    await expect(page.locator('html')).toHaveAttribute('data-requests', '1');
  });
}

test('a refused confirmation stays open with the reason', async ({ page }) => {
  await open(page, SECTION);
  await page.getByRole('button', { name: 'Refused confirmation' }).click();
  const dialog = page.getByRole('alertdialog');
  await dialog.getByRole('button', { name: 'Suspend record' }).click();
  await expect(dialog.getByRole('alert')).toContainText('req_demo0001');
  expect
    .soft(
      await dialog.evaluate((node) => node.contains(document.activeElement)),
      `focus after the refusal: ${await focused(page)}`,
    )
    .toBe(true);
});

test('the side panel traps and returns focus', async ({ page }) => {
  await open(page, SECTION);
  const opener = page.getByRole('button', { name: 'Open side panel' });
  await opener.click();
  const dialog = page.getByRole('dialog', { name: 'Side panel' });
  await expect(dialog).toBeVisible();
  await page.keyboard.press('Tab');
  await page.keyboard.press('Tab');
  expect(await dialog.evaluate((node) => node.contains(document.activeElement))).toBe(true);
  await page.keyboard.press('Escape');
  await expect(opener).toBeFocused();
});

/** Contrast of an element's text against its own solid background. */
const textContrast = (locator: Locator) =>
  locator.evaluate((node) => {
    const context = document.createElement('canvas').getContext('2d', { willReadFrequently: true });
    const luminance = (color: string) => {
      if (!context) return 0;
      context.fillStyle = color;
      context.fillRect(0, 0, 1, 1);
      const [r = 0, g = 0, b = 0] = [...context.getImageData(0, 0, 1, 1).data].map((value) => {
        const c = value / 255;
        return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
      });
      return 0.2126 * r + 0.7152 * g + 0.0722 * b;
    };
    const style = getComputedStyle(node);
    const a = luminance(style.color);
    const b = luminance(style.backgroundColor);
    return {
      ratio: (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05),
      colors: `${style.color} on ${style.backgroundColor}`,
    };
  });

// The pointer rests on the button that was just clicked.
for (const [opener, confirm] of [
  ['Suspend record', 'Suspend record'],
  ['Deactivate record', 'Deactivate record'],
] as const) {
  test(`busy progress text stays readable under the pointer: ${opener}`, async ({ page }) => {
    await page.clock.install();
    await open(page, SECTION);
    await page.getByRole('button', { name: opener, exact: true }).click();
    const dialog = page.getByRole('alertdialog');
    await dialog.getByRole('button', { name: confirm, exact: true }).click();
    const busy = dialog.locator('button[aria-busy="true"]');
    await expect(busy).toContainText('Working…');
    await page.mouse.move(0, 0);
    // The background colour is transitioned, so measure only after it has settled.
    await animationsDone(page);
    const resting = await textContrast(busy);
    expect(resting.ratio, `without hover: ${resting.colors}`).toBeGreaterThanOrEqual(4.5);
    await busy.hover();
    await animationsDone(page);
    await page.screenshot({
      path: path.join(CAPTURES, `busy-hover-${opener.split(' ')[0] ?? ''}.jpg`),
      type: 'jpeg',
      quality: 75,
    });
    const hovered = await textContrast(busy);
    expect(hovered.ratio, `hovered: ${hovered.colors}`).toBeGreaterThanOrEqual(4.5);
  });
}
