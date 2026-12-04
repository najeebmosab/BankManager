/**
 * Stage 08 on the real API, database, and client (synthetic data only), under ADR-014
 * B+: a deposit, a withdrawal, a transfer, and a definitive rejection change the stored
 * balances and the ledger exactly (AC-FUN-07, T-FIN); a lost execution answer is shown
 * as unknown and a confirmed retry replays the original result without a second
 * movement (T-UI-09, T-OPS-05); a lost registration is never executed: it blocks new
 * operations (FD-02), the shell warns on every page, and the owner cancels it on TXN-03
 * (T-OPS-08, T-OPS-11). Nothing financial is kept in browser storage.
 */
import { expect, type Locator, type Page, test } from '@playwright/test';
import { createPerson, data, heading, type Person, signIn } from './support/app.js';

test.beforeAll(() => {
  data({ command: 'reset' });
});
test.afterAll(() => {
  data({ command: 'reset' });
});

const TELLER = [
  'customers.view',
  'accounts.view',
  'transactions.view',
  'transactions.deposit',
  'transactions.withdraw',
  'transactions.transfer',
];

interface MoneyState {
  balances: Record<string, string>;
  transactions: { type: string; amountMinor: string }[];
  operations: { status: string; operation: string | null }[];
}

function seedAccounts() {
  const [customer] = data({
    command: 'customers',
    customers: [{ firstName: 'Lina', lastName: 'Mansour' }],
  }) as { id: string }[];
  if (customer === undefined) throw new Error('No customer was created.');
  const fixture = (balanceMinor: number) =>
    data({
      command: 'account-fixture',
      customerId: customer.id,
      status: 'active',
      balanceMinor,
    }) as {
      id: string;
      accountNumber: string;
    };
  return { first: fixture(500_000), second: fixture(0) };
}

/** Fills the details step, reviews, and returns the review dialog. */
async function enter(
  page: Page,
  dialog: Locator,
  { amount, description }: { amount: string; description: string },
) {
  await dialog.getByRole('textbox', { name: 'Amount' }).fill(amount);
  await dialog.getByRole('textbox', { name: 'Description' }).fill(description);
  await dialog.getByRole('button', { name: 'Review' }).click();
  const review = page.getByRole('dialog', { name: /^Review / });
  await expect(review).toBeVisible();
  await expect(review.getByText('Nothing has been sent yet. Check every value.')).toBeVisible();
  return review;
}

async function openFromAccount(page: Page, accountId: string, action: string, title: string) {
  await page.goto(`/accounts/${accountId}`);
  await page.getByRole('button', { name: action, exact: true }).first().click();
  const dialog = page.getByRole('dialog', { name: title });
  await expect(dialog.getByRole('textbox', { name: 'Description' })).toBeVisible();
  return dialog;
}

test('money moves exactly once, and an uncertain outcome is never guessed', async ({ page }) => {
  test.setTimeout(240_000);
  const { first, second } = seedAccounts();
  const state = () =>
    data({ command: 'money-state', accountIds: [first.id, second.id] }) as MoneyState;
  await signIn(page, createPerson({ permissions: TELLER, firstName: 'Teller' }));

  await test.step('a withdrawal from the account page (TXN-D2)', async () => {
    const dialog = await openFromAccount(page, first.id, 'Withdraw', 'New withdrawal');
    await expect(
      dialog.getByRole('radio', { name: new RegExp(first.accountNumber) }),
    ).toBeChecked();
    const review = await enter(page, dialog, {
      amount: '1250',
      description: 'Synthetic counter withdrawal',
    });
    await review.getByRole('button', { name: 'Withdraw ₪1,250.00' }).click();
    const receipt = page.getByRole('dialog', { name: 'Withdrawal completed' });
    await expect(receipt.getByText('Withdrawal of ₪1,250.00 was recorded.')).toBeVisible();
    await receipt.getByRole('button', { name: 'Done' }).click();
    expect(state().balances[first.id]).toBe('375000');
  });

  await test.step('a definitive rejection moves nothing', async () => {
    const dialog = await openFromAccount(page, first.id, 'Withdraw', 'New withdrawal');
    const review = await enter(page, dialog, {
      amount: '10000',
      description: 'Synthetic large withdrawal',
    });
    await review.getByRole('button', { name: 'Withdraw ₪10,000.00' }).click();
    const result = page.getByRole('dialog', { name: 'Withdrawal not performed' });
    await expect(result.getByRole('alert')).toContainText('No money moved.');
    await result.getByRole('button', { name: 'Close', exact: true }).click();
    const after = state();
    expect(after.balances[first.id]).toBe('375000');
    expect(after.transactions).toHaveLength(1);
  });

  await test.step('a transfer from TXN-01 (TXN-D3)', async () => {
    await page.goto('/transactions');
    await heading(page, 'Transactions');
    await page.getByRole('button', { name: 'Transfer', exact: true }).first().click();
    const dialog = page.getByRole('dialog', { name: 'New transfer' });
    await dialog
      .getByRole('radiogroup', { name: 'Source account' })
      .getByRole('radio', { name: new RegExp(first.accountNumber) })
      .check();
    await dialog
      .getByRole('radiogroup', { name: 'Destination account' })
      .getByRole('radio', { name: new RegExp(second.accountNumber) })
      .check();
    const review = await enter(page, dialog, { amount: '250', description: 'Synthetic transfer' });
    // A double activation sends one request (T-UI-10).
    await review.getByRole('button', { name: 'Transfer ₪250.00' }).dblclick();
    await expect(page.getByRole('dialog', { name: 'Transfer completed' })).toBeVisible();
    await page.getByRole('button', { name: 'Done' }).click();
    const after = state();
    expect(after.balances[first.id]).toBe('350000');
    expect(after.balances[second.id]).toBe('25000');
  });

  await test.step('a lost execution answer is unknown; the retry replays it (T-UI-09)', async () => {
    // The server performs the deposit; the browser never receives the answer.
    await page.route(
      '**/api/v1/transactions/deposit',
      async (route) => {
        await route.fetch();
        await route.abort('failed');
      },
      { times: 1 },
    );
    const dialog = await openFromAccount(page, second.id, 'Deposit', 'New deposit');
    const review = await enter(page, dialog, { amount: '100', description: 'Synthetic deposit' });
    await review.getByRole('button', { name: 'Deposit ₪100.00' }).click();
    const unknown = page.getByRole('alertdialog', { name: 'Outcome not confirmed' });
    await expect(unknown).toBeVisible();
    await expect(unknown).not.toContainText(/failed/i);
    expect(state().balances[second.id]).toBe('35000');

    await unknown.getByRole('button', { name: 'Retry deposit ₪100.00' }).click();
    const receipt = page.getByRole('dialog', { name: 'Deposit completed' });
    await expect(receipt.getByText('This is the original result')).toBeVisible();
    await receipt.getByRole('button', { name: 'Done' }).click();
    const after = state();
    expect(after.balances[second.id]).toBe('35000');
    expect(after.transactions.filter(({ type }) => type === 'deposit')).toHaveLength(1);
  });

  await test.step('a lost registration is never executed; it is cancelled on TXN-03', async () => {
    await page.route(
      '**/api/v1/transactions/operations',
      async (route) => {
        await route.fetch();
        await route.abort('failed');
      },
      { times: 1 },
    );
    const dialog = await openFromAccount(page, first.id, 'Withdraw', 'New withdrawal');
    const review = await enter(page, dialog, { amount: '50', description: 'Synthetic lost' });
    await review.getByRole('button', { name: 'Withdraw ₪50.00' }).click();
    const lost = page.getByRole('alertdialog', { name: 'Registration not confirmed' });
    await expect(lost).toBeVisible();
    expect(state().operations.at(-1)).toStrictEqual({ status: 'pending', operation: 'withdrawal' });
    await lost.getByRole('button', { name: 'Close without resolving' }).click();

    // The shell warns on every page, and a new operation is blocked (FD-02).
    const warning = page.getByText('An operation has no confirmed outcome');
    await expect(warning).toBeVisible();
    await page.goto('/customers');
    await expect(warning).toBeVisible();
    await page.goto('/transactions');
    await page.getByRole('button', { name: 'Deposit', exact: true }).first().click();
    const blocked = page.getByRole('dialog', { name: 'Resolve the earlier operation first' });
    await expect(blocked).toBeVisible();
    await blocked.getByRole('button', { name: 'Resolve it' }).click();

    await heading(page, 'Unresolved withdrawal');
    await page.getByRole('button', { name: 'Cancel operation' }).click();
    await page
      .getByRole('alertdialog', { name: 'Cancel the withdrawal of ₪50.00?' })
      .getByRole('button', { name: 'Cancel withdrawal ₪50.00' })
      .click();
    await expect(page.getByRole('heading', { name: 'Withdrawal cancelled' })).toBeVisible();
    await expect(warning).toBeHidden();

    const after = state();
    expect(after.balances[first.id]).toBe('350000');
    expect(after.operations.at(-1)).toStrictEqual({ status: 'cancelled', operation: 'withdrawal' });
  });

  await test.step('a retried registration performs nothing until confirmed (T-OPS-11)', async () => {
    await page.route(
      '**/api/v1/transactions/operations',
      async (route) => {
        await route.fetch();
        await route.abort('failed');
      },
      { times: 1 },
    );
    const dialog = await openFromAccount(page, first.id, 'Withdraw', 'New withdrawal');
    const review = await enter(page, dialog, { amount: '20', description: 'Synthetic retried' });
    await review.getByRole('button', { name: 'Withdraw ₪20.00' }).click();
    const lost = page.getByRole('alertdialog', { name: 'Registration not confirmed' });
    await lost.getByRole('button', { name: 'Retry registration' }).click();
    const registered = page.getByRole('dialog', { name: 'Confirm the withdrawal' });
    await expect(registered).toBeVisible();
    const waiting = state();
    expect(waiting.balances[first.id]).toBe('350000');
    expect(waiting.transactions).toHaveLength(3);
    expect(waiting.operations.at(-1)).toStrictEqual({ status: 'pending', operation: 'withdrawal' });

    await registered.getByRole('button', { name: 'Withdraw ₪20.00' }).click();
    const receipt = page.getByRole('dialog', { name: 'Withdrawal completed' });
    await expect(receipt).toBeVisible();
    await receipt.getByRole('button', { name: 'Done' }).click();
    expect(state().balances[first.id]).toBe('348000');
  });

  await test.step('the ledger and the operation records are exact', () => {
    const after = state();
    expect(after.transactions).toStrictEqual([
      { type: 'withdrawal', amountMinor: '125000' },
      { type: 'transfer', amountMinor: '25000' },
      { type: 'deposit', amountMinor: '10000' },
      { type: 'withdrawal', amountMinor: '2000' },
    ]);
    expect(after.operations.map(({ status }) => status)).toStrictEqual([
      'executed',
      'rejected',
      'executed',
      'executed',
      'cancelled',
      'executed',
    ]);
  });

  await test.step('nothing financial is kept in browser storage', async () => {
    const stored = await page.evaluate(() =>
      [window.localStorage, window.sessionStorage].flatMap((storage) =>
        Object.keys(storage).map((key) => [key, storage.getItem(key) ?? ''] as const),
      ),
    );
    // Only the router's scroll positions (location keys and pixel offsets) are kept.
    expect(stored.map(([key]) => key)).toStrictEqual(
      stored.length === 0 ? [] : ['react-router-scroll-positions'],
    );
    const values = stored.map(([, value]) => value).join(' ');
    for (const secret of [first.accountNumber, second.accountNumber, 'Synthetic', '₪']) {
      expect(values).not.toContain(secret);
    }
    // No idempotency key (a UUID) and no token.
    expect(values).not.toMatch(/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/);
    expect(values).not.toMatch(/eyJ/);
  });
});

test('an employee without money permissions is offered no money action (T-UI-11)', async ({
  page,
}) => {
  const { first } = seedAccounts();
  await signIn(
    page,
    createPerson({
      permissions: ['customers.view', 'accounts.view', 'transactions.view'],
      firstName: 'Reader',
    }),
  );
  await page.goto('/transactions');
  await heading(page, 'Transactions');
  for (const action of ['Deposit', 'Withdraw', 'Transfer']) {
    await expect(page.getByRole('button', { name: action, exact: true })).toHaveCount(0);
  }
  await page.goto(`/accounts/${first.id}`);
  await heading(page, first.accountNumber);
  for (const action of ['Deposit', 'Withdraw', 'Transfer']) {
    await expect(page.getByRole('button', { name: action, exact: true })).toHaveCount(0);
  }
});

test('a pending operation is recovered from the server, by its owner only (T-FIN-27, T-OPS-05, T-OPS-08)', async ({
  page,
  browser,
}) => {
  test.setTimeout(180_000);
  const { first } = seedAccounts();
  const state = () => data({ command: 'money-state', accountIds: [first.id] }) as MoneyState;
  const owner: Person = createPerson({ permissions: TELLER, firstName: 'Owner' });
  await signIn(page, owner);

  // A registration whose answer is lost leaves a pending record on the server.
  await page.route(
    '**/api/v1/transactions/operations',
    async (route) => {
      await route.fetch();
      await route.abort('failed');
    },
    { times: 1 },
  );
  const dialog = await openFromAccount(page, first.id, 'Withdraw', 'New withdrawal');
  const review = await enter(page, dialog, { amount: '40', description: 'Synthetic recovery' });
  await review.getByRole('button', { name: 'Withdraw ₪40.00' }).click();
  await expect(page.getByRole('alertdialog', { name: 'Registration not confirmed' })).toBeVisible();

  // Leaving drops the in-memory key: the leave guard asks first (G2-07), and the
  // employee confirms. The server still lists the operation (B+).
  const prompts: string[] = [];
  page.once('dialog', (prompt) => {
    prompts.push(prompt.type());
    void prompt.accept();
  });
  await page.goto('/customers');
  expect(prompts, 'the leave guard asked before leaving').toEqual(['beforeunload']);
  await page.reload();
  const warning = page.getByText('An operation has no confirmed outcome');
  await expect(warning).toBeVisible();

  // Another browser context of the same employee sees it after signing in (T-OPS-05).
  const second = await browser.newContext();
  const other = await second.newPage();
  await signIn(other, owner);
  await expect(other.getByText('An operation has no confirmed outcome')).toBeVisible();

  // Another employee sees nothing (FD-03).
  const third = await browser.newContext();
  const colleague = await third.newPage();
  await signIn(colleague, createPerson({ permissions: TELLER, firstName: 'Colleague' }));
  await colleague.goto('/transactions/unresolved');
  await expect(colleague.getByRole('heading', { name: 'Nothing to resolve' })).toBeVisible();
  await third.close();

  // The money permission is revoked: retry is no longer offered, cancel still is (T-OPS-08).
  data({ command: 'set-permissions', email: owner.email, permissions: ['customers.view'] });
  await other.goto('/transactions/unresolved');
  await other.reload();
  await heading(other, 'Unresolved withdrawal');
  await expect(other.getByRole('button', { name: 'Retry safely' })).toHaveCount(0);
  await other.getByRole('button', { name: 'Cancel operation' }).click();
  await other
    .getByRole('alertdialog', { name: 'Cancel the withdrawal of ₪40.00?' })
    .getByRole('button', { name: 'Cancel withdrawal ₪40.00' })
    .click();
  await expect(other.getByRole('heading', { name: 'Withdrawal cancelled' })).toBeVisible();
  await second.close();

  const after = state();
  expect(after.balances[first.id]).toBe('500000');
  expect(after.transactions).toStrictEqual([]);
  expect(after.operations).toStrictEqual([{ status: 'cancelled', operation: 'withdrawal' }]);
  // The first tab learns it on its next check.
  await page.reload();
  await expect(warning).toBeHidden();
});
