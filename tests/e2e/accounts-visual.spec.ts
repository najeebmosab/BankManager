/**
 * Stage 07 visual and accessibility evidence on the real API and database (synthetic data
 * only): ACC-01, ACC-02 (active, frozen, closed), ACC-03, ACC-D1 to ACC-D4, the CUS-03
 * Accounts section, and the CUS-D5 blocked view with its open-account list, at four
 * widths and at 320 pixels; captured for the visual comparison, scanned by axe with
 * every rule enabled (level AAA, experimental, and deprecated results are recorded but
 * do not fail), and checked for page overflow. Automation is not a WCAG claim.
 */
import { appendFileSync, mkdirSync } from 'node:fs';
import path from 'node:path';
import AxeBuilder from '@axe-core/playwright';
import { expect, type Locator, type Page, test } from '@playwright/test';
import axe from 'axe-core';
import { animationsDone, inspectLayout } from '../ui/support.js';
import { createPerson, data, heading, signIn } from './support/app.js';

const OUTPUT = path.resolve(import.meta.dirname, '../../test-results/stage07-captures');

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
  [768, 1024],
  [390, 844],
  [320, 720],
] as const;

const MANAGER = [
  'customers.view',
  'customers.manageStatus',
  'accounts.view',
  'accounts.create',
  'accounts.freeze',
  'accounts.unfreeze',
  'accounts.close',
  'transactions.view',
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

function seedCustomer(fields: Record<string, unknown>) {
  const [customer] = data({ command: 'customers', customers: [fields] }) as { id: string }[];
  if (customer === undefined) throw new Error('No customer was created.');
  return customer;
}

function fixture(customerId: string, status: string, balanceMinor = 0) {
  return data({ command: 'account-fixture', customerId, status, balanceMinor }) as {
    id: string;
    accountNumber: string;
  };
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

async function openDialog(page: Page, trigger: Locator, dialogName: string): Promise<Locator> {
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

const button = (page: Page, name: string) =>
  page.getByRole('button', { name, exact: true }).filter({ visible: true }).first();

for (const [width, height] of VIEWPORTS) {
  test(`Stage 07 screens at ${String(width)}x${String(height)}`, async ({ page }) => {
    test.setTimeout(180_000);
    await page.setViewportSize({ width, height });
    const holder = seedCustomer({ firstName: 'Layla', lastName: 'Saleh' });
    const active = fixture(holder.id, 'active', 1_234_567);
    const empty = fixture(holder.id, 'active');
    const frozen = fixture(holder.id, 'frozen', 50_000);
    const closed = fixture(holder.id, 'closed');
    await signIn(page, createPerson({ permissions: MANAGER, firstName: 'Visual' }));

    // ACC-01 and ACC-D1 (customer picker mode).
    await page.goto('/accounts');
    await heading(page, 'Accounts');
    await expect(
      page.getByText(active.accountNumber).filter({ visible: true }).first(),
    ).toBeVisible();
    await check(page, 'ACC-01', width);
    const open = await openDialog(page, button(page, 'Open account'), 'Open account');
    await check(page, 'ACC-D1', width);
    await closeDialog(page, open);

    // ACC-02 active with a balance, ACC-D2, and the ACC-D4 blocked-balance view.
    await page.goto(`/accounts/${active.id}`);
    await heading(page, active.accountNumber);
    await check(page, 'ACC-02-active', width);
    const freeze = await openDialog(page, button(page, 'Freeze'), 'Freeze account');
    await check(page, 'ACC-D2', width);
    await closeDialog(page, freeze);
    const blocked = await openDialog(
      page,
      button(page, 'Close account'),
      'The account cannot be closed yet',
    );
    await check(page, 'ACC-D4-blocked-balance', width);
    await closeDialog(page, blocked);

    // ACC-03 (no movement exists before Stage 08).
    await page.goto(`/accounts/${active.id}?section=transactions`);
    await expect(page.getByText('No transactions yet').first()).toBeVisible();
    await check(page, 'ACC-03-empty', width);

    // ACC-D4 confirmation on a zero balance.
    await page.goto(`/accounts/${empty.id}`);
    await heading(page, empty.accountNumber);
    const close = await openDialog(page, button(page, 'Close account'), 'Close account');
    await check(page, 'ACC-D4', width);
    await closeDialog(page, close);

    // ACC-02 frozen with ACC-D3, and closed.
    await page.goto(`/accounts/${frozen.id}`);
    await heading(page, frozen.accountNumber);
    await check(page, 'ACC-02-frozen', width);
    const unfreeze = await openDialog(page, button(page, 'Unfreeze'), 'Unfreeze account');
    await check(page, 'ACC-D3', width);
    await closeDialog(page, unfreeze);
    await page.goto(`/accounts/${closed.id}`);
    await heading(page, closed.accountNumber);
    await check(page, 'ACC-02-closed', width);

    // CUS-03 Accounts section, ACC-D1 with the customer fixed, and CUS-D5 blocked.
    await page.goto(`/customers/${holder.id}?section=accounts`);
    await heading(page, 'Layla Saleh');
    await expect(
      page.getByText(frozen.accountNumber).filter({ visible: true }).first(),
    ).toBeVisible();
    await check(page, 'CUS-03-accounts', width);
    const fixed = await openDialog(page, button(page, 'Open account'), 'Open account');
    await check(page, 'ACC-D1-preselected', width);
    await closeDialog(page, fixed);
    const deactivate = await openDialog(page, button(page, 'Deactivate'), 'Deactivate customer');
    await deactivate.getByRole('button', { name: 'Deactivate customer' }).click();
    const blockedView = page.getByRole('alertdialog', { name: 'Deactivation is blocked' });
    await expect(blockedView.getByRole('list', { name: 'Open accounts' })).toBeVisible();
    await check(page, 'CUS-D5-blocked-accounts', width);
    await closeDialog(page, blockedView);
  });
}

test('Stage 07 dialogs work from the keyboard', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  const holder = seedCustomer({ firstName: 'Hala', lastName: 'Keyboard' });
  const account = fixture(holder.id, 'active');
  await signIn(page, createPerson({ permissions: MANAGER, firstName: 'Keyboard' }));
  await page.goto(`/accounts/${account.id}`);
  await heading(page, account.accountNumber);

  const freeze = button(page, 'Freeze');
  await freeze.focus();
  await page.keyboard.press('Enter');
  const dialog = page.getByRole('alertdialog', { name: 'Freeze account' });
  await expect(dialog).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(dialog).toBeHidden();
  await expect(freeze).toBeFocused();

  await page.goto('/accounts');
  await heading(page, 'Accounts');
  const open = button(page, 'Open account');
  await open.focus();
  await page.keyboard.press('Enter');
  const openDialogLocator = page.getByRole('dialog', { name: 'Open account' });
  await expect(openDialogLocator).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(openDialogLocator).toBeHidden();
  await expect(open).toBeFocused();
});
