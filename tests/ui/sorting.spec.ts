/** Sorting of the DataTable record list, which has no column headers (T-UI-08). */
import AxeBuilder from '@axe-core/playwright';
import { expect, type Page } from '@playwright/test';
import axe from 'axe-core';
import {
  animationsDone,
  appendReport,
  box,
  collectBrowserErrors,
  frames,
  inspectLayout,
  open,
} from './support.js';
import { test } from './session.js';

let errors: string[] = [];
test.beforeEach(({ page }) => {
  errors = collectBrowserErrors(page);
});
test.afterEach(() => {
  expect.soft(errors, 'console errors and warnings').toEqual([]);
});

const TABLE = '/showcase/data-table';
const STATES_PAGE = '/showcase/data-table-states';

const control = (page: Page) =>
  page.getByRole('group', { name: 'Accounts sorting', includeHidden: true });
const field = (page: Page) => control(page).getByRole('combobox', { name: 'Sort by', exact: true });
const direction = (page: Page) =>
  control(page).getByRole('combobox', { name: 'Direction', exact: true });
const records = (page: Page) => page.getByRole('list', { name: 'Accounts' });
const firstRecord = (page: Page) => records(page).getByRole('listitem').first();
const updating = (page: Page) => page.getByText('showing previous rows', { exact: false });
const skeleton = (page: Page) => page.locator('[data-skeleton-item]').first();

async function expectNoOverflow(page: Page, label: string) {
  await animationsDone(page);
  const layout = await inspectLayout(page);
  expect.soft(layout.pageOverflow, `${label}: page overflow`).toBeLessThanOrEqual(0);
  expect.soft(layout.problems, label).toEqual([]);
}

for (const [width, height] of [
  [320, 640],
  [390, 844],
] as const) {
  test.describe(`record list sorting at ${width}px`, () => {
    test.use({ viewport: { width, height } });

    test('offers the sortable columns and sorts through the address', async ({ page }) => {
      await open(page, `${TABLE}?page=2`);
      await expect(control(page)).toBeVisible();
      await expect(control(page).getByText('Sort by', { exact: true })).toBeVisible();
      await expect(control(page).getByText('Direction', { exact: true })).toBeVisible();
      await expect(field(page).locator('option')).toHaveText(['Account', 'Opened', 'Balance']);
      await expect(direction(page).locator('option')).toHaveText(['Ascending', 'Descending']);
      await expect(field(page)).toHaveValue('createdAt');
      await expect(direction(page)).toHaveValue('desc');

      await field(page).selectOption({ label: 'Balance' });
      await expect(page).toHaveURL(/\?sort=balanceMinor&order=asc$/);
      // The address changes before the router's transition has rendered the page.
      await expect(field(page)).toHaveValue('balanceMinor');
      await expect(direction(page)).toHaveValue('asc');
      await expect(updating(page)).toBeHidden();
      await direction(page).selectOption({ label: 'Descending' });
      await expect(page).toHaveURL(/\?sort=balanceMinor&order=desc$/);
      await expect(firstRecord(page)).toContainText('10,000,000.00');
      await expectNoOverflow(page, `sorted at ${width}`);

      await page.goBack();
      await expect(direction(page)).toHaveValue('asc');
      await expect(field(page)).toHaveValue('balanceMinor');
      await page.reload();
      await expect(field(page)).toHaveValue('balanceMinor');
      await expect(direction(page)).toHaveValue('asc');
    });

    test('works from the keyboard and keeps focus', async ({ page }) => {
      await open(page, TABLE);
      await field(page).focus();
      await page.keyboard.press('ArrowDown');
      await expect(field(page)).toHaveValue('balanceMinor');
      await expect(page).toHaveURL(/sort=balanceMinor&order=asc/);
      // While the previous rows are shown, and after the new ones arrive.
      await expect(updating(page)).toBeVisible();
      await expect(field(page)).toBeFocused();
      await expect(updating(page)).toBeHidden();
      await expect(field(page)).toBeFocused();

      await page.keyboard.press('Tab');
      await expect(direction(page)).toBeFocused();
      await page.keyboard.press('ArrowDown');
      await expect(direction(page)).toHaveValue('desc');
      await expect(page).toHaveURL(/order=desc/);
      await expect(firstRecord(page)).toContainText('10,000,000.00');
      await expect(direction(page)).toBeFocused();
      await page.keyboard.press('ArrowUp');
      await expect(direction(page)).toHaveValue('asc');
      await expect(page).toHaveURL(/order=asc/);
      await expect(direction(page)).toBeFocused();
    });

    test('stays mounted and focused when rows are replaced', async ({ page }) => {
      await open(page, TABLE);
      await page.getByRole('button', { name: 'Server has no records' }).click();
      const empty = page.getByRole('heading', { name: 'No accounts yet' });
      await expect(empty).toBeVisible();
      await expect(control(page)).toBeVisible();
      await direction(page).focus();
      await direction(page).selectOption('asc');
      await expect(skeleton(page)).toBeVisible();
      await expect(direction(page)).toBeFocused();
      await expect(empty).toBeVisible();
      await expect(direction(page)).toBeFocused();
      await expectNoOverflow(page, `empty at ${width}`);

      await page.getByRole('button', { name: 'Server fails' }).click();
      await expect(skeleton(page)).toBeVisible();
      await expect(control(page)).toBeVisible();
      await expect(page.getByRole('alert')).toContainText('Accounts could not be loaded');
      await field(page).focus();
      await field(page).selectOption('balanceMinor');
      await expect(page).toHaveURL(/sort=balanceMinor/);
      await expect(page.getByRole('alert')).toBeVisible();
      await expect(field(page)).toBeFocused();
      await expect(field(page)).toBeEnabled();
      await expectNoOverflow(page, `error at ${width}`);
    });

    test('stays available when nothing matches', async ({ page }) => {
      await page.goto(`${TABLE}?search=NOTHING`);
      await expect(page.getByRole('heading', { name: 'No matching results' })).toBeVisible();
      await field(page).focus();
      await field(page).selectOption('accountNumber');
      await expect(page).toHaveURL(/\?search=NOTHING&sort=accountNumber&order=asc$/);
      await expect(skeleton(page)).toBeVisible();
      await expect(field(page)).toBeFocused();
      await expect(page.getByRole('heading', { name: 'No matching results' })).toBeVisible();
      await expect(field(page)).toBeFocused();
    });
  });
}

test('the control is shown exactly when the record list is', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await open(page, TABLE);
  await expect(control(page)).toBeAttached();
  await expect(control(page)).toBeHidden();
  const seen = new Set<boolean>();
  for (const width of [320, 390, 640, 660, 672, 673, 674, 675, 690, 700, 768, 1024, 1440, 2560]) {
    await page.setViewportSize({ width, height: 900 });
    await frames(page);
    const narrow = await records(page).isVisible();
    seen.add(narrow);
    await expect(control(page), `at ${width}px`).toBeVisible({ visible: narrow });
  }
  expect(seen.size).toBe(2);
});

test('a narrow container on a wide screen has the control', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await open(page, STATES_PAGE);
  const narrow = page.getByRole('group', { name: 'Narrow entries sorting' });
  await expect(narrow).toBeVisible();
  const list = page.getByRole('list', { name: 'Narrow entries' });
  await expect(list.getByRole('listitem').first()).toContainText('Another sample action');
  await narrow.getByRole('combobox', { name: 'Direction' }).selectOption('desc');
  await expect(list.getByRole('listitem').first()).not.toContainText('Another');
});

test.describe('record list sorting on a coarse pointer', () => {
  test.use({ viewport: { width: 320, height: 640 }, hasTouch: true, isMobile: true });

  test('has 44px targets with 16px text and no overflow', async ({ page }) => {
    await open(page, TABLE);
    expect(await page.evaluate(() => matchMedia('(pointer: coarse)').matches)).toBe(true);
    for (const select of [field(page), direction(page)]) {
      await select.scrollIntoViewIfNeeded();
      const bounds = await box(select);
      expect(bounds.height).toBeGreaterThanOrEqual(43.5);
      expect(bounds.width).toBeGreaterThanOrEqual(43.5);
      expect(bounds.x).toBeGreaterThanOrEqual(0);
      expect(bounds.x + bounds.width).toBeLessThanOrEqual(320);
      const size = await select.evaluate((node) =>
        Number.parseFloat(getComputedStyle(node).fontSize),
      );
      expect(size).toBeGreaterThanOrEqual(16);
    }
    await expectNoOverflow(page, 'touch at 320');
  });
});

// The rule policy of a11y.spec.ts: every rule runs; AAA, experimental, and deprecated
// results are recorded but do not fail a test.
const rules = Object.fromEntries(
  axe.getRules().map((rule) => [rule.ruleId, { enabled: true }] as const),
);
const advisory = new Set(
  axe
    .getRules()
    .filter((rule) =>
      rule.tags.some((tag) => ['wcag2aaa', 'experimental', 'deprecated'].includes(tag)),
    )
    .map((rule) => rule.ruleId),
);

async function scan(page: Page, label: string, width: number) {
  await animationsDone(page);
  const result = await new AxeBuilder({ page }).options({ rules }).analyze();
  const summary = result.violations.map((entry) => ({
    rule: entry.id,
    advisory: advisory.has(entry.id),
    targets: entry.nodes.slice(0, 5).map((node) => node.target.join(' ')),
  }));
  appendReport('axe.jsonl', { label, width, passes: result.passes.length, violations: summary });
  expect
    .soft(
      summary.filter((entry) => !entry.advisory),
      `${label} at ${width}px`,
    )
    .toEqual([]);
}

for (const width of [320, 390]) {
  test.describe(`axe record list sorting at ${width}px`, () => {
    test.use({
      viewport: { width, height: 844 },
      contextOptions: { reducedMotion: 'reduce' },
    });

    test('with rows, with a focused control, and with an error', async ({ page }) => {
      await open(page, TABLE);
      await scan(page, 'sorting:rows', width);
      await field(page).focus();
      await field(page).selectOption('balanceMinor');
      await expect(updating(page)).toBeHidden();
      await scan(page, 'sorting:focused', width);
      await page.getByRole('button', { name: 'Server fails' }).click();
      await expect(page.getByRole('alert')).toBeVisible();
      await scan(page, 'sorting:error', width);
    });
  });
}
