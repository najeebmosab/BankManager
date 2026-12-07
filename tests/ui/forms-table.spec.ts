/** Forms (T-UI-04, 07) and the shared DataTable (T-UI-08) in a real browser. */
import { expect, type Page } from '@playwright/test';
import {
  box,
  collectBrowserErrors,
  countTimers,
  focused,
  frames,
  open,
  settle,
} from './support.js';
import { test } from './session.js';

let errors: string[] = [];
test.beforeEach(({ page }) => {
  errors = collectBrowserErrors(page);
});
test.afterEach(() => {
  expect.soft(errors, 'console errors and warnings').toEqual([]);
});

const FORM = '/showcase/form-validation';
const save = (page: Page) => page.getByRole('button', { name: 'Save', exact: true });
const nameField = (page: Page) => page.getByRole('textbox', { name: 'Name', exact: true });
const emailField = (page: Page) => page.getByRole('textbox', { name: 'Email', exact: true });

/** Every invalid control names an error message that exists and has text. */
function brokenDescriptions(page: Page) {
  return page.evaluate(() =>
    [...document.querySelectorAll('[aria-invalid="true"]')]
      .filter((control) => {
        const ids = control.getAttribute('aria-describedby')?.split(' ') ?? [];
        return !ids.some(
          (id) => id.endsWith('error') && (document.getElementById(id)?.textContent ?? '') !== '',
        );
      })
      .map((control) => control.outerHTML.slice(0, 160)),
  );
}

for (const [width, height] of [
  [390, 844],
  [1440, 600],
] as const) {
  test(`error summary links focus their fields at ${width}x${height}`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    await open(page, FORM);
    await save(page).focus();
    await page.keyboard.press('Enter');
    const summary = page.getByRole('alert').filter({ hasText: 'fields need attention' });
    await expect(summary).toContainText('6 fields need attention');
    await expect(nameField(page)).toBeFocused();
    await expect(nameField(page)).toBeInViewport({ ratio: 1 });
    expect(await brokenDescriptions(page)).toEqual([]);
    const links = summary.getByRole('link');
    await expect(links).toHaveCount(6);
    const targets = new Set<string>();
    for (const link of await links.all()) {
      const message = await link.innerText();
      await link.focus();
      await page.keyboard.press('Enter');
      const target = await page.evaluate(() => {
        const control = document.activeElement;
        const field = control?.closest('[data-field]');
        const rect = control?.getBoundingClientRect();
        return {
          field: field?.getAttribute('data-field') ?? '',
          text: field?.textContent ?? '',
          top: rect?.top ?? -1,
          bottom: rect?.bottom ?? Number.MAX_SAFE_INTEGER,
        };
      });
      expect(target.text, message).toContain(message);
      expect.soft(target.top, `${message}: not under the top edge`).toBeGreaterThanOrEqual(0);
      expect.soft(target.bottom, `${message}: in view`).toBeLessThanOrEqual(height);
      targets.add(target.field);
    }
    expect(targets.size, 'each link focuses its own field').toBe(6);
    await expect(page).toHaveURL(/form-validation$/);
    await nameField(page).fill('Sample');
    await expect(summary).toContainText('5 fields need attention');
    await expect(nameField(page)).not.toHaveAttribute('aria-invalid', 'true');
  });
}

async function fillByKeyboard(page: Page, email: string) {
  await nameField(page).focus();
  await page.keyboard.type('Sample Person');
  await page.keyboard.press('Tab');
  await expect(emailField(page)).toBeFocused();
  await page.keyboard.type(email);
  await page.keyboard.press('Tab');
  const role = page.getByRole('combobox', { name: 'Role' });
  await expect(role).toBeFocused();
  // A closed native select takes typed characters as a choice.
  await page.keyboard.type('Auditor');
  await expect(role).toBeFocused();
  await expect(role.locator('option:checked')).toHaveText('Auditor');
  await page.keyboard.press('Tab');
  await expect(page.getByRole('textbox', { name: 'Example amount' })).toBeFocused();
  await page.keyboard.type('12.50');
  await page.keyboard.press('Tab');
  await expect(page.getByRole('radio', { name: 'Email' })).toBeFocused();
  await page.keyboard.press('Space');
  await expect(page.getByRole('radio', { name: 'Email' })).toBeChecked();
  // Held like a real key: the radio group moves focus on a timer and checks the radio only
  // while the arrow is still down, so an instant key-up can leave it unchecked.
  await page.keyboard.press('ArrowDown', { delay: 50 });
  await expect(page.getByRole('radio', { name: 'Phone' })).toBeFocused();
  await expect(page.getByRole('radio', { name: 'Phone' })).toBeChecked();
  await page.keyboard.press('Tab');
  await expect(page.getByRole('textbox', { name: /^Note/ })).toBeFocused();
  await page.keyboard.press('Tab');
  const checkbox = page.getByRole('checkbox', { name: 'The details were checked' });
  await expect(checkbox).toBeFocused();
  await page.keyboard.press('Space');
  await expect(checkbox).toBeChecked();
  await page.keyboard.press('Tab');
  await expect(page.getByRole('button', { name: 'Reset' })).toBeFocused();
  await page.keyboard.press('Tab');
  await expect(save(page)).toBeFocused();
}

test('the form can be completed by keyboard and is submitted once', async ({ page }) => {
  await countTimers(page, 900);
  await open(page, FORM);
  await fillByKeyboard(page, 'sample@example.test');
  await page.keyboard.press('Enter');
  await page.keyboard.press('Enter');
  const busy = page.locator('button[type="submit"]');
  await expect(busy).toHaveAttribute('aria-busy', 'true');
  await busy.click({ force: true });
  await expect(page.getByRole('status').filter({ hasText: 'Saved (simulated).' })).toBeVisible();
  await expect(page.locator('html')).toHaveAttribute('data-requests', '1');
  await expect(page.getByRole('alert')).toHaveCount(0);
});

test('a double click submits once', async ({ page }) => {
  await countTimers(page, 900);
  await open(page, FORM);
  await fillByKeyboard(page, 'sample@example.test');
  await save(page).dblclick();
  await expect(page.getByRole('status').filter({ hasText: 'Saved (simulated).' })).toBeVisible();
  await expect(page.locator('html')).toHaveAttribute('data-requests', '1');
});

test('a server field error is shown on the field and focused', async ({ page }) => {
  await open(page, FORM);
  await fillByKeyboard(page, 'taken@example.test');
  await page.keyboard.press('Enter');
  await expect(page.getByText('This email address is already used.')).toBeVisible();
  await expect(emailField(page)).toBeFocused();
  await expect(emailField(page)).toHaveAttribute('aria-invalid', 'true');
  await expect(emailField(page)).toHaveValue('taken@example.test');
  await expect(nameField(page)).toHaveValue('Sample Person');
  expect(await brokenDescriptions(page)).toEqual([]);
});

test('leaving a dirty page form asks first', async ({ page }) => {
  await open(page, FORM);
  await nameField(page).fill('Sample');
  const link = page.getByRole('link', { name: 'Dialogs' });
  await link.click();
  const discard = page.getByRole('alertdialog', { name: 'Discard unsaved changes?' });
  await expect(discard.getByRole('button', { name: 'Keep editing' })).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(discard).toBeHidden();
  await expect(page).toHaveURL(/form-validation$/);
  await expect(nameField(page)).toHaveValue('Sample');
  await expect(link).toBeFocused();
  await page.keyboard.press('Enter');
  await discard.getByRole('button', { name: 'Discard changes' }).click();
  await expect(page).toHaveURL(/dialogs$/);
  await expect(page.getByRole('heading', { level: 1, name: 'Dialogs' })).toBeVisible();
  expect(await page.evaluate(() => getComputedStyle(document.body).pointerEvents)).toBe('auto');
});

test('Back and reload of a dirty page form ask first', async ({ page }) => {
  await open(page, '/showcase/buttons');
  await page.getByRole('link', { name: 'Form validation' }).click();
  await nameField(page).fill('Sample');
  await page.goBack();
  const discard = page.getByRole('alertdialog', { name: 'Discard unsaved changes?' });
  await expect(discard).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page).toHaveURL(/form-validation$/);
  await expect(nameField(page)).toHaveValue('Sample');

  const prompts: string[] = [];
  page.once('dialog', (prompt) => {
    prompts.push(prompt.type());
    void prompt.dismiss();
  });
  await page.evaluate(() => {
    window.location.reload();
  });
  await expect.poll(() => prompts).toEqual(['beforeunload']);
  await page.getByRole('button', { name: 'Reset' }).click();
  await page.goBack();
  await expect(page).toHaveURL(/buttons$/);
});

test('search applies on Enter and after a pause; the date range validates', async ({ page }) => {
  await open(page, '/showcase/filter-controls');
  const search = page.getByRole('searchbox', { name: 'Search records', exact: true });
  await search.fill('abc');
  await search.press('Enter');
  await expect(page.getByText('Applied search: abc')).toBeVisible({ timeout: 250 });
  await search.fill('abcd');
  await expect(page.getByText('Applied search: abcd')).toBeVisible();
  expect(page.url()).not.toContain('abc');
  await page.getByRole('button', { name: 'Clear', exact: true }).click();
  await expect(search).toHaveValue('');
  const from = page.getByLabel('From').first();
  const to = page.getByLabel('To').first();
  await from.fill('2026-11-10');
  await to.fill('2026-11-01');
  await expect(to).toHaveAttribute('aria-invalid', 'true');
  expect(await brokenDescriptions(page)).toEqual([]);
  await to.fill('2026-11-20');
  await expect(page.getByText('Applied: 2026-11-10 to 2026-11-20')).toBeVisible();
});

const TABLE = '/showcase/data-table';
const region = (page: Page) => page.getByRole('region', { name: 'Accounts' });
const records = (page: Page) => page.getByRole('list', { name: 'Accounts' });
const columnHeader = (page: Page, name: string) =>
  region(page).locator('th[scope="col"]').filter({ hasText: name });

test('records under a 40rem container, priority columns above it', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await open(page, TABLE);
  const container = page.locator('[class*="@container/table"]').first();
  const seen = new Set<string>();
  for (const width of [320, 390, 640, 700, 768, 820, 1024, 1280, 1440, 1920, 2560]) {
    await page.setViewportSize({ width, height: 900 });
    await frames(page);
    const { size, rem } = await container.evaluate((node) => ({
      size: node.clientWidth,
      rem: Number.parseFloat(getComputedStyle(document.documentElement).fontSize),
    }));
    // Container queries use the content box of the container.
    if (size < 40 * rem) {
      seen.add('records');
      await expect(records(page), `${width}: ${size}px`).toBeVisible();
      await expect(region(page)).toBeHidden();
      const first = records(page).getByRole('listitem').first();
      for (const label of ['Customer', 'Type', 'Opened']) {
        await expect(first.locator('dt', { hasText: label })).toBeVisible();
      }
      await expect(first).toContainText('Status:');
      await expect(first).toContainText('Balance');
    } else {
      await expect(region(page), `${width}: ${size}px`).toBeVisible();
      await expect(records(page)).toBeHidden();
      const narrow = size < 62 * rem;
      seen.add(narrow ? 'priority' : 'all');
      for (const name of ['Type', 'Opened']) {
        await expect(columnHeader(page, name), `${name} at ${size}px`).toBeVisible({
          visible: !narrow,
        });
      }
      for (const name of ['Account', 'Customer', 'Status', 'Balance']) {
        await expect(columnHeader(page, name)).toBeVisible();
      }
    }
  }
  expect([...seen].sort()).toEqual(['all', 'priority', 'records']);
});

test('sorting by keyboard sets aria-sort and the address', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await open(page, TABLE);
  await expect(columnHeader(page, 'Opened')).toHaveAttribute('aria-sort', 'descending');
  const balance = columnHeader(page, 'Balance');
  await expect(balance).not.toHaveAttribute('aria-sort', /.+/);
  const button = balance.getByRole('button');
  await button.focus();
  await page.keyboard.press('Enter');
  await expect(balance).toHaveAttribute('aria-sort', 'ascending');
  await expect(columnHeader(page, 'Opened')).not.toHaveAttribute('aria-sort', /.+/);
  await expect(page).toHaveURL(/sort/i);
  await expect(page.getByText('Updating', { exact: false }).first()).toBeHidden();
  expect.soft(await focused(page), 'focus stays on the sort button').toContain('Balance');
  await page.keyboard.press('Space');
  await expect(balance).toHaveAttribute('aria-sort', 'descending');
  await expect(region(page).locator('tbody tr').first()).toContainText('10,000,000.00');
  await expect(columnHeader(page, 'Status').getByRole('button')).toHaveCount(0);
});

test('pagination: edges, page size, address, and Back', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await open(page, TABLE);
  const nav = page.getByRole('navigation', { name: 'Pagination' });
  await expect(nav).toContainText('1–20 of 63');
  const previous = nav.getByRole('button', { name: 'Previous page' });
  const next = nav.getByRole('button', { name: 'Next page' });
  await expect(previous).toHaveAttribute('aria-disabled', 'true');
  await next.focus();
  for (const range of ['21–40', '41–60', '61–63']) {
    await page.keyboard.press('Enter');
    await expect(nav).toContainText(`${range} of 63`);
    await expect.soft(next, `focus stays on Next at ${range}`).toBeFocused();
    await next.focus();
  }
  await expect(next).toHaveAttribute('aria-disabled', 'true');
  await expect(page).toHaveURL(/page=4/);
  await page.goBack();
  await expect(nav).toContainText('41–60 of 63');
  const size = nav.getByRole('combobox', { name: 'Rows per page' });
  await size.selectOption('50');
  await expect(nav).toContainText('1–50 of 63');
});

test('row link, row menu, and simulated server states', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await open(page, TABLE);
  const row = region(page).locator('tbody tr').first();
  const menu = row.getByRole('button', { name: /Actions for ACC-/ });
  await menu.focus();
  await page.keyboard.press('Enter');
  await expect(page.getByRole('menuitem', { name: 'Deposit' })).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(menu).toBeFocused();
  await menu.click();
  await page.getByRole('menuitem', { name: 'Deposit' }).click();
  await expect(page.getByText(/Deposit to ACC-.*simulated/)).toBeVisible();
  await expect(menu).toBeFocused();
  expect(page.url()).not.toContain('open=');
  await row.locator('td').nth(2).click();
  await expect(page).toHaveURL(/open=sample-account/);

  await page.getByRole('button', { name: 'Show as view-only' }).click();
  await expect(region(page).getByRole('button', { name: /Actions for/ })).toHaveCount(0);
  await expect(columnHeader(page, 'Customer')).toHaveCount(0);

  await page.getByRole('button', { name: 'Server fails' }).click();
  await expect(page.getByRole('alert')).toContainText('Accounts could not be loaded');
  await expect(page.getByRole('alert')).toBeVisible();
  await expect(page.getByText('req_sample_accounts')).toBeVisible();
  await page.getByRole('button', { name: 'Try again' }).click();
  await expect(page.getByRole('alert')).toContainText('Accounts could not be loaded');
  await page.getByRole('button', { name: 'Server has no records' }).click();
  await expect(page.getByRole('heading', { name: 'No accounts yet' })).toBeVisible();
});

test('filters are inline from 768px', async ({ page }) => {
  await page.setViewportSize({ width: 768, height: 1024 });
  await open(page, TABLE);
  await expect(page.getByRole('button', { name: /^Filters/ })).toBeHidden();
  await expect(page.getByRole('combobox', { name: 'Status' })).toBeVisible();
});

test('filters sit behind a disclosure below 768px', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await open(page, TABLE);
  const toggle = page.getByRole('button', { name: /^Filters/ });
  const status = page.getByRole('combobox', { name: 'Status' });
  await expect(page.getByRole('searchbox')).toBeVisible();
  await expect(toggle).toHaveAttribute('aria-expanded', 'false');
  await expect(status).toBeHidden();
  await toggle.focus();
  await page.keyboard.press('Enter');
  await expect(toggle).toHaveAttribute('aria-expanded', 'true');
  await expect(status).toBeVisible();
  await status.selectOption({ label: 'Frozen' });
  await expect(toggle).toHaveText('Filters (1)');
  await settle(page);
  const chip = page.getByRole('button', { name: 'Remove filter Status: Frozen' });
  await expect(chip).toBeVisible();
  expect((await box(chip)).width).toBeLessThanOrEqual(390);
  await toggle.click();
  await expect(status).toBeHidden();
  await expect(chip).toBeVisible();
  await chip.focus();
  await page.keyboard.press('Enter');
  await expect(chip).toHaveCount(0);
  expect(await focused(page), 'focus after removing the last chip').not.toBe('body');
  await page.getByRole('searchbox').fill('ZZZ');
  await expect(page.getByRole('heading', { name: 'No matching results' })).toBeVisible();
  await page.getByRole('button', { name: /Clear/ }).first().click();
  await expect(records(page)).toBeVisible();
});
