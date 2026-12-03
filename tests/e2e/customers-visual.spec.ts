/**
 * Stage 06 gate G2 evidence on the real API and database (synthetic data only): every
 * customer screen and dialog at three widths and the long-content profile at 320
 * pixels, captured for the visual comparison, scanned by axe with every rule enabled
 * (level AAA, experimental, and deprecated results are recorded but do not fail), and
 * checked for page overflow. Automation is not a WCAG claim.
 */
import { appendFileSync, mkdirSync } from 'node:fs';
import path from 'node:path';
import AxeBuilder from '@axe-core/playwright';
import { expect, type Locator, type Page, test } from '@playwright/test';
import axe from 'axe-core';
import { animationsDone, inspectLayout } from '../ui/support.js';
import { createPerson, data, heading, signIn } from './support/app.js';

const OUTPUT = path.resolve(import.meta.dirname, '../../test-results/stage06-captures');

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

const VIEWPORTS = [
  [1440, 900],
  [820, 1180],
  [768, 1024],
  [390, 844],
] as const;

const MANAGER = [
  'customers.view',
  'customers.create',
  'customers.update',
  'customers.manageStatus',
  'dashboard.view',
];

test.use({ contextOptions: { reducedMotion: 'reduce' } });

test.beforeAll(() => {
  data({ command: 'reset' });
  mkdirSync(OUTPUT, { recursive: true });
});
test.afterAll(() => {
  data({ command: 'reset' });
});

function seedCustomers(customers: Record<string, unknown>[]) {
  return data({ command: 'customers', customers }) as { id: string; customerNumber: string }[];
}

async function check(page: Page, label: string, width: number): Promise<void> {
  await animationsDone(page);
  await page.screenshot({ path: path.join(OUTPUT, `${label}-${String(width)}.png`) });
  const result = await new AxeBuilder({ page }).options({ rules }).analyze();
  const blocking = result.violations
    .filter((entry) => !advisory.has(entry.id))
    .map((entry) => ({
      rule: entry.id,
      targets: entry.nodes.slice(0, 5).map((node) => node.target.join(' ')),
    }));
  const layout = await inspectLayout(page);
  appendFileSync(
    path.join(OUTPUT, 'report.jsonl'),
    `${JSON.stringify({
      label,
      width,
      passes: result.passes.length,
      blocking,
      advisory: result.violations.filter((e) => advisory.has(e.id)).map((e) => e.id),
      layout,
    })}\n`,
  );
  expect.soft(blocking, `${label} at ${String(width)}px`).toEqual([]);
  expect.soft(layout.pageOverflow, `${label} overflow at ${String(width)}px`).toBe(0);
}

async function openDialog(trigger: Locator, dialogName: string, page: Page): Promise<Locator> {
  await trigger.click();
  const dialog = page
    .getByRole('dialog', { name: dialogName })
    .or(page.getByRole('alertdialog', { name: dialogName }));
  await expect(dialog).toBeVisible();
  return dialog;
}

async function closeDialog(page: Page, dialog: Locator): Promise<void> {
  await page.keyboard.press('Escape');
  await expect(dialog).toBeHidden();
}

const rowMenu = (page: Page, name: RegExp) =>
  page.getByRole('button', { name }).filter({ visible: true }).first();

for (const [width, height] of VIEWPORTS) {
  test(`Stage 06 screens at ${String(width)}x${String(height)}`, async ({ page }) => {
    test.setTimeout(180_000);
    await page.setViewportSize({ width, height });
    // Synthetic and unique per width, so the duplicate state is reproducible.
    const blockedNationalId = String(790_000_000 + width);
    const [active, suspended, inactive, blocked] = seedCustomers([
      { firstName: 'Layla', lastName: 'Saleh' },
      { firstName: 'Omar', lastName: 'Nasser', status: 'suspended' },
      { firstName: 'Rana', lastName: 'Haddad', status: 'inactive' },
      { firstName: 'Karim', lastName: 'Aziz', nationalId: blockedNationalId },
    ]);
    if (!active || !suspended || !inactive || !blocked) throw new Error('Seeding failed.');
    data({ command: 'account-fixture', customerId: blocked.id, status: 'active' });
    await signIn(page, createPerson({ permissions: MANAGER, firstName: 'Visual' }));

    // CUS-01 and the add dialog.
    await page.goto('/customers');
    await heading(page, 'Customers');
    await expect(page.getByText('Layla').filter({ visible: true }).first()).toBeVisible();
    await check(page, 'CUS-01', width);
    await expect(
      page.getByRole('navigation', { name: 'Pagination' }).getByText(/^1–\d+ of \d+$/),
    ).toBeVisible();

    const add = await openDialog(
      page.getByRole('button', { name: 'Add customer' }).first(),
      'Add customer',
      page,
    );
    await check(page, 'CUS-D1', width);
    // The validation-errors state: an empty form sent.
    await add.getByRole('button', { name: 'Add customer' }).click();
    await expect(add.getByLabel('First name')).toHaveAttribute('aria-invalid', 'true');
    await check(page, 'CUS-D1-validation', width);
    await closeDialog(page, add);

    // The no-results state of the list.
    await page
      .getByLabel('Search customers by number, name, national ID, email, or phone')
      .fill('Zzzz');
    await expect(page.getByText('No matching results').first()).toBeVisible();
    await check(page, 'CUS-01-no-results', width);
    await page.reload();
    await heading(page, 'Customers');

    // CUS-D2 to D4 from the row menus of the list.
    await rowMenu(page, /^Actions for Layla Saleh/).click();
    const edit = await openDialog(
      page.getByRole('menuitem', { name: 'Edit' }),
      'Edit customer',
      page,
    );
    await expect(edit.getByLabel('First name')).toHaveValue('Layla');
    await check(page, 'CUS-D2', width);
    // The duplicate state: the national ID of another customer.
    await edit.getByLabel('National ID').fill(blockedNationalId);
    await edit.getByRole('button', { name: 'Save changes' }).click();
    await expect(edit.getByLabel('National ID')).toHaveAttribute('aria-invalid', 'true');
    await check(page, 'CUS-D2-duplicate', width);
    // A changed form asks before it is discarded.
    await page.keyboard.press('Escape');
    const discard = page.getByRole('alertdialog', { name: 'Discard unsaved changes?' });
    await discard.getByRole('button', { name: 'Discard changes' }).click();
    await expect(edit).toBeHidden();

    await rowMenu(page, /^Actions for Layla Saleh/).click();
    const suspend = await openDialog(
      page.getByRole('menuitem', { name: 'Suspend' }),
      'Suspend customer',
      page,
    );
    await check(page, 'CUS-D3', width);
    await closeDialog(page, suspend);

    await rowMenu(page, /^Actions for Omar Nasser/).click();
    const reactivate = await openDialog(
      page.getByRole('menuitem', { name: 'Reactivate' }),
      'Reactivate customer',
      page,
    );
    await check(page, 'CUS-D4', width);
    await closeDialog(page, reactivate);

    // CUS-02 in each status.
    await page.goto(`/customers/${active.id}`);
    await heading(page, 'Layla Saleh');
    await check(page, 'CUS-02', width);
    if (width >= 768) {
      await expect(page.getByRole('navigation', { name: 'Breadcrumb' })).toHaveText(
        /Customers.*Customer profile/,
      );
    }
    await page.goto(`/customers/${suspended.id}`);
    await heading(page, 'Omar Nasser');
    await expect(page.getByText('This customer is suspended')).toBeVisible();
    await check(page, 'CUS-02-suspended', width);
    await page.goto(`/customers/${inactive.id}`);
    await heading(page, 'Rana Haddad');
    await expect(page.getByText('This customer is inactive')).toBeVisible();
    await check(page, 'CUS-02-inactive', width);

    // CUS-D5 and its blocked view; this role has no accounts.view, so no account list (Stage 07).
    await page.goto(`/customers/${blocked.id}`);
    await heading(page, 'Karim Aziz');
    const deactivate = await openDialog(
      page.getByRole('button', { name: 'Deactivate', exact: true }),
      'Deactivate customer',
      page,
    );
    await check(page, 'CUS-D5', width);
    await deactivate.getByRole('button', { name: 'Deactivate customer' }).click();
    const blockedView = page.getByRole('alertdialog', { name: 'Deactivation is blocked' });
    await expect(blockedView).toBeVisible();
    await expect(blockedView.getByText(/Your role cannot view accounts/)).toBeVisible();
    await expect(blockedView.getByRole('list', { name: 'Open accounts' })).toHaveCount(0);
    await check(page, 'CUS-D5-blocked', width);
    await closeDialog(page, blockedView);

    // The not-found state.
    await page.goto('/customers/0123456789abcdef01234567');
    await expect(page.getByText('Customer not found').first()).toBeVisible();
    await check(page, 'CUS-02-not-found', width);
  });
}

test('Stage 06 dialogs and row menus work from the keyboard', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  seedCustomers([{ firstName: 'Hala', lastName: 'Keyboard' }]);
  await signIn(page, createPerson({ permissions: MANAGER, firstName: 'Keyboard' }));
  await page.goto('/customers');
  await heading(page, 'Customers');

  const addButton = page.getByRole('button', { name: 'Add customer' }).first();
  await addButton.focus();
  await page.keyboard.press('Enter');
  const add = page.getByRole('dialog', { name: 'Add customer' });
  await expect(add).toBeVisible();
  await expect(add.getByLabel('First name')).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(add).toBeHidden();
  await expect(addButton).toBeFocused();

  const menuButton = rowMenu(page, /^Actions for Hala Keyboard/);
  await menuButton.focus();
  await page.keyboard.press('Enter');
  await expect(page.getByRole('menuitem').first()).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(menuButton).toBeFocused();

  await menuButton.focus();
  await page.keyboard.press('Enter');
  await page.getByRole('menuitem', { name: 'Suspend' }).focus();
  await page.keyboard.press('Enter');
  const suspend = page.getByRole('alertdialog', { name: 'Suspend customer' });
  await expect(suspend).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(suspend).toBeHidden();
  await expect(menuButton).toBeFocused();
});

test('CUS-02 with 50-character names has no page overflow at 320 pixels', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 640 });
  const [long] = seedCustomers([{ firstName: 'A'.repeat(50), lastName: 'B'.repeat(50) }]);
  if (!long) throw new Error('Seeding failed.');
  await signIn(page, createPerson({ permissions: MANAGER, firstName: 'Narrow' }));
  await page.goto(`/customers/${long.id}`);
  await heading(page, `${'A'.repeat(50)} ${'B'.repeat(50)}`);
  await check(page, 'CUS-02-long', 320);
  await page.goto('/customers');
  await heading(page, 'Customers');
  await check(page, 'CUS-01-narrow', 320);
});
