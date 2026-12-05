/**
 * Stage 08 visual and accessibility evidence on the real API and database (synthetic data
 * only): TXN-01, TXN-02, TXN-03, TXN-D1 to D3 in their states (details, review, success,
 * rejection, unknown outcome, lost registration, blocked, recovery confirmations, result),
 * the shell warning, ACC-03 with movements, and CUS-04, at four widths; captured for the
 * visual comparison (STAGE_08_VISUAL_COMPARISON), scanned by axe with every rule enabled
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

const OUTPUT = path.resolve(import.meta.dirname, '../../test-results/stage08-captures');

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

const TELLER = [
  'customers.view',
  'accounts.view',
  'transactions.view',
  'transactions.deposit',
  'transactions.withdraw',
  'transactions.transfer',
];

test.use({ contextOptions: { reducedMotion: 'reduce' } });

test.beforeAll(() => {
  data({ command: 'reset' });
  mkdirSync(OUTPUT, { recursive: true });
});
test.afterAll(() => {
  data({ command: 'reset' });
});

function seed(lastName: string) {
  const [customer] = data({
    command: 'customers',
    customers: [{ firstName: 'Yara', lastName }],
  }) as { id: string }[];
  if (customer === undefined) throw new Error('No customer was created.');
  const fixture = (balanceMinor: number) =>
    data({
      command: 'account-fixture',
      customerId: customer.id,
      status: 'active',
      balanceMinor,
    }) as { id: string; accountNumber: string };
  return { customer, funded: fixture(1_234_567), empty: fixture(0) };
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

const button = (scope: Page | Locator, name: string) =>
  scope.getByRole('button', { name, exact: true }).filter({ visible: true }).first();

const dialogNamed = (page: Page, name: string) =>
  page.getByRole('dialog', { name }).or(page.getByRole('alertdialog', { name }));

async function fill(dialog: Locator, amount: string, description: string) {
  await dialog.getByRole('textbox', { name: 'Amount' }).fill(amount);
  await dialog.getByRole('textbox', { name: 'Description' }).fill(description);
}

/** The server performs the request; the browser never receives its answer. */
async function loseNextAnswer(page: Page, route: string) {
  await page.route(
    `**/api/v1${route}`,
    async (intercepted) => {
      await intercepted.fetch();
      await intercepted.abort('failed');
    },
    { times: 1 },
  );
}

for (const [width, height] of VIEWPORTS) {
  test(`Stage 08 screens at ${String(width)}x${String(height)}`, async ({ page }) => {
    test.setTimeout(300_000);
    await page.setViewportSize({ width, height });
    const { customer, funded, empty } = seed(`Visual${String(width)}`);
    await signIn(page, createPerson({ permissions: TELLER, firstName: 'Visual' }));

    // TXN-01 before any movement, then TXN-D1 details, review, and receipt.
    await page.goto('/transactions');
    await heading(page, 'Transactions');
    await check(page, 'TXN-01', width);
    await button(page, 'Deposit').click();
    let dialog = dialogNamed(page, 'New deposit');
    await expect(dialog.getByRole('textbox', { name: 'Description' })).toBeVisible();
    // The picker lists the first 5 matches by account number, and every width adds two
    // accounts with random numbers: search first, as an employee would (G3 Stage 09).
    await dialog.getByPlaceholder('Find by account number').first().fill(funded.accountNumber);
    await dialog.getByRole('radio', { name: new RegExp(funded.accountNumber) }).check();
    await fill(dialog, '250.75', 'Synthetic cash deposit');
    await check(page, 'TXN-D1-details', width);
    await button(dialog, 'Review').click();
    dialog = dialogNamed(page, 'Review deposit');
    await expect(dialog).toBeVisible();
    await check(page, 'TXN-D1-review', width);
    await button(dialog, 'Deposit ₪250.75').click();
    dialog = dialogNamed(page, 'Deposit completed');
    await expect(dialog).toBeVisible();
    await check(page, 'TXN-D1-success', width);
    await button(dialog, 'Done').click();

    // TXN-01 with a movement, and TXN-02 over it.
    await expect(page.getByText('TRX-').filter({ visible: true }).first()).toBeVisible();
    await check(page, 'TXN-01-rows', width);
    await page.getByRole('link', { name: /TRX-/ }).filter({ visible: true }).first().click();
    dialog = page.getByRole('dialog', { name: /^Deposit TRX-/ });
    await expect(dialog.getByText('Synthetic cash deposit')).toBeVisible();
    await check(page, 'TXN-02', width);
    await page.keyboard.press('Escape');
    await expect(dialog).toBeHidden();

    // TXN-D3 details with both pickers, then a definitive rejection (TXN-D2).
    await button(page, 'Transfer').click();
    dialog = dialogNamed(page, 'New transfer');
    await expect(dialog.getByRole('textbox', { name: 'Description' })).toBeVisible();
    await expect(dialog.getByRole('radio').first()).toBeVisible();
    await check(page, 'TXN-D3-details', width);
    await page.keyboard.press('Escape');
    await expect(dialog).toBeHidden();

    await page.goto(`/accounts/${empty.id}`);
    await heading(page, empty.accountNumber);
    await check(page, 'ACC-02-money-actions', width);
    await button(page, 'Withdraw').click();
    dialog = dialogNamed(page, 'New withdrawal');
    await fill(dialog, '10', 'Synthetic refused withdrawal');
    await button(dialog, 'Review').click();
    await button(dialogNamed(page, 'Review withdrawal'), 'Withdraw ₪10.00').click();
    dialog = dialogNamed(page, 'Withdrawal not performed');
    await expect(dialog).toBeVisible();
    await check(page, 'TXN-D2-rejected', width);
    await button(dialog, 'Close').click();

    // A lost execution answer, then the replayed result of the confirmed retry.
    await loseNextAnswer(page, '/transactions/withdraw');
    await page.goto(`/accounts/${funded.id}`);
    await heading(page, funded.accountNumber);
    await button(page, 'Withdraw').click();
    dialog = dialogNamed(page, 'New withdrawal');
    await fill(dialog, '1250', 'Synthetic counter withdrawal');
    await button(dialog, 'Review').click();
    await button(dialogNamed(page, 'Review withdrawal'), 'Withdraw ₪1,250.00').click();
    dialog = dialogNamed(page, 'Outcome not confirmed');
    await expect(dialog).toBeVisible();
    await check(page, 'TXN-D2-unknown', width);
    await button(dialog, 'Retry withdrawal ₪1,250.00').click();
    dialog = dialogNamed(page, 'Withdrawal completed');
    await expect(dialog.getByText('This is the original result')).toBeVisible();
    await check(page, 'TXN-D2-replayed', width);
    await button(dialog, 'Done').click();

    // A lost registration: the state, the shell warning, the blocked step, and TXN-03.
    await loseNextAnswer(page, '/transactions/operations');
    await button(page, 'Withdraw').click();
    dialog = dialogNamed(page, 'New withdrawal');
    await fill(dialog, '75', 'Synthetic lost registration');
    await button(dialog, 'Review').click();
    await button(dialogNamed(page, 'Review withdrawal'), 'Withdraw ₪75.00').click();
    dialog = dialogNamed(page, 'Registration not confirmed');
    await expect(dialog).toBeVisible();
    await check(page, 'TXN-D2-registration-unknown', width);
    await button(dialog, 'Close without resolving').click();
    await expect(page.getByText('An operation has no confirmed outcome')).toBeVisible();
    await check(page, 'SHELL-warning', width);
    await button(page, 'Deposit').click();
    dialog = dialogNamed(page, 'Resolve the earlier operation first');
    await expect(dialog).toBeVisible();
    await check(page, 'TXN-D-blocked', width);
    await page.keyboard.press('Escape');

    await page.goto('/transactions/unresolved');
    await heading(page, 'Unresolved withdrawal');
    await check(page, 'TXN-03', width);
    await button(page, 'Retry safely').click();
    dialog = dialogNamed(page, 'Retry the withdrawal of ₪75.00 now?');
    await expect(dialog).toBeVisible();
    await check(page, 'TXN-03-confirm-retry', width);
    await button(dialog, 'Not now').click();
    await button(page, 'Cancel operation').click();
    dialog = dialogNamed(page, 'Cancel the withdrawal of ₪75.00?');
    await expect(dialog).toBeVisible();
    await check(page, 'TXN-03-confirm-cancel', width);
    await button(dialog, 'Cancel withdrawal ₪75.00').click();
    await expect(page.getByRole('heading', { name: 'Withdrawal cancelled' })).toBeVisible();
    await check(page, 'TXN-03-cancelled', width);

    // ACC-03 with movements, and CUS-04.
    await page.goto(`/accounts/${funded.id}?section=transactions`);
    await expect(
      page.getByRole('link', { name: /TRX-/ }).filter({ visible: true }).first(),
    ).toBeVisible();
    await check(page, 'ACC-03-rows', width);
    await page.goto(`/customers/${customer.id}?section=transactions`);
    await expect(
      page.getByRole('link', { name: /TRX-/ }).filter({ visible: true }).first(),
    ).toBeVisible();
    await check(page, 'CUS-04', width);
  });
}

test('Stage 08 dialogs work from the keyboard', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  const { funded } = seed('Keyboard');
  await signIn(page, createPerson({ permissions: TELLER, firstName: 'Keyboard' }));
  await page.goto(`/accounts/${funded.id}`);
  await heading(page, funded.accountNumber);

  // The details step opens with focus in its first field; Escape returns to the opener.
  const deposit = button(page, 'Deposit');
  await deposit.focus();
  await page.keyboard.press('Enter');
  const dialog = page.getByRole('dialog', { name: 'New deposit' });
  await expect(dialog).toBeVisible();
  await expect(dialog.locator(':focus')).toHaveCount(1);
  await page.keyboard.press('Escape');
  await expect(dialog).toBeHidden();
  await expect(deposit).toBeFocused();

  // Entered from the keyboard: the review's confirm button never has initial focus.
  await page.keyboard.press('Enter');
  await expect(dialog.getByRole('textbox', { name: 'Amount' })).toBeVisible();
  await dialog.getByRole('textbox', { name: 'Amount' }).focus();
  await page.keyboard.type('12.50');
  await page.keyboard.press('Tab');
  await page.keyboard.type('Synthetic keyboard deposit');
  // The description is a text area: Tab past Cancel to Review.
  await page.keyboard.press('Tab');
  await page.keyboard.press('Tab');
  await expect(dialog.getByRole('button', { name: 'Review' })).toBeFocused();
  await page.keyboard.press('Enter');
  const review = page.getByRole('dialog', { name: 'Review deposit' });
  await expect(review).toBeVisible();
  await expect(review.getByRole('button', { name: 'Deposit ₪12.50' })).not.toBeFocused();
});
