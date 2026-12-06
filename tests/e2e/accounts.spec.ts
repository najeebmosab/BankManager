/**
 * Stage 07 on the real API, database, and client (synthetic data only): an account is
 * opened from the customer profile, found in the list, frozen, unfrozen, and closed
 * (T-DOM-03, T-DOM-04, AC-FUN-06); a non-zero balance blocks closure (T-FIN-20, the
 * balance comes from a test fixture); a suspended customer is offered no opening; the
 * customer column and actions follow the permissions (T-SEC-22).
 */
import { expect, type Page, test } from '@playwright/test';
import { createPerson, data, heading, isApi, signIn } from './support/app.js';

test.beforeAll(() => {
  data({ command: 'reset' });
});
test.afterAll(() => {
  data({ command: 'reset' });
});

const MANAGER = [
  'customers.view',
  'accounts.view',
  'accounts.create',
  'accounts.freeze',
  'accounts.unfreeze',
  'accounts.close',
  'transactions.view',
  'dashboard.view',
];

interface AccountState {
  accounts: { accountNumber: string; accountType: string; status: string; balanceMinor: string }[];
  audits: string[];
}

const accountState = (customerId: string) =>
  data({ command: 'account-state', customerId }) as AccountState;

function seedCustomer(fields: Record<string, unknown>) {
  const [customer] = data({ command: 'customers', customers: [fields] }) as {
    id: string;
    customerNumber: string;
  }[];
  if (customer === undefined) throw new Error('No customer was created.');
  return customer;
}

async function lifecycle(
  page: Page,
  action: string,
  dialogName: string,
  confirm: string,
  path: string,
) {
  await page.getByRole('button', { name: action, exact: true }).click();
  const dialog = page.getByRole('alertdialog', { name: dialogName });
  await expect(dialog).toBeVisible();
  const answered = page.waitForResponse(
    (response) =>
      response.request().method() === 'POST' && new URL(response.url()).pathname.endsWith(path),
  );
  await dialog.getByRole('button', { name: confirm }).click();
  return answered;
}

test('an account is opened, found, frozen, unfrozen, and closed', async ({ page }) => {
  test.setTimeout(120_000);
  const customer = seedCustomer({ firstName: 'Rana', lastName: 'Haddad' });
  await signIn(page, createPerson({ permissions: MANAGER, firstName: 'Manager' }));

  // CUS-03: the Accounts section of the profile, then ACC-D1 with the customer fixed.
  await page.goto(`/customers/${customer.id}`);
  await heading(page, 'Rana Haddad');
  await page.getByLabel('Customer sections').getByRole('link', { name: 'Accounts' }).click();
  await expect(page.getByText('No accounts yet')).toBeVisible();
  await page.getByRole('button', { name: 'Open account' }).first().click();
  const dialog = page.getByRole('dialog', { name: 'Open account' });
  await expect(dialog).toBeVisible();
  await dialog.getByLabel('Account type').selectOption({ label: 'Savings' });
  const opened = page.waitForResponse(
    (response) => isApi(response.url(), '/accounts') && response.request().method() === 'POST',
  );
  await dialog.getByRole('button', { name: 'Open account' }).click();
  const response = await opened;
  expect(response.status()).toBe(201);
  // The request sends the customer and the type only (BR-ACC-02).
  expect(Object.keys(response.request().postDataJSON() as object).sort()).toStrictEqual([
    'accountType',
    'customerId',
  ]);
  await expect(page.getByText('Account opened with a balance of ₪0.00').first()).toBeVisible();

  const [account] = accountState(customer.id).accounts;
  if (account === undefined) throw new Error('No account was opened.');
  expect(account).toMatchObject({ accountType: 'savings', status: 'active', balanceMinor: '0' });
  await heading(page, account.accountNumber);

  // ACC-01: the account is found by a prefix of its number; the search is in the URL.
  await page.goto('/accounts');
  await heading(page, 'Accounts');
  const searched = page.waitForResponse(
    (candidate) =>
      isApi(candidate.url(), '/accounts') && new URL(candidate.url()).searchParams.has('search'),
  );
  await page.getByLabel('Search by account number').fill(account.accountNumber.slice(0, 9));
  await searched;
  await expect(
    page.getByRole('link', { name: new RegExp(account.accountNumber) }).first(),
  ).toBeVisible();
  await expect(page.getByText('Rana Haddad').first()).toBeVisible();
  await page
    .getByRole('link', { name: new RegExp(account.accountNumber) })
    .first()
    .click();
  await heading(page, account.accountNumber);

  // ACC-D2, ACC-D3, ACC-D4.
  expect(
    (await lifecycle(page, 'Freeze', 'Freeze account', 'Freeze account', '/freeze')).status(),
  ).toBe(200);
  await expect(page.getByText('Account frozen').first()).toBeVisible();
  // A frozen account offers no closure (ACC-04).
  await expect(page.getByRole('button', { name: 'Close account', exact: true })).toHaveCount(0);
  expect(
    (
      await lifecycle(page, 'Unfreeze', 'Unfreeze account', 'Unfreeze account', '/unfreeze')
    ).status(),
  ).toBe(200);
  expect(
    (
      await lifecycle(page, 'Close account', 'Close account', 'Close account permanently', '/close')
    ).status(),
  ).toBe(200);
  await expect(page.getByText('Account closed').first()).toBeVisible();
  // A closed account offers no action at all.
  for (const name of ['Freeze', 'Unfreeze', 'Close account']) {
    await expect(page.getByRole('button', { name, exact: true })).toHaveCount(0);
  }

  expect(accountState(customer.id)).toStrictEqual({
    accounts: [{ ...account, status: 'closed' }],
    audits: ['account.opened', 'account.frozen', 'account.unfrozen', 'account.closed'],
  });
});

test('a non-zero balance blocks closure and nothing changes (T-FIN-20)', async ({ page }) => {
  const customer = seedCustomer({ firstName: 'Balance', lastName: 'Holder' });
  // The non-zero balance is inserted by a test fixture; no endpoint can set one.
  data({
    command: 'account-fixture',
    customerId: customer.id,
    status: 'active',
    balanceMinor: 12_500,
  });
  const [account] = accountState(customer.id).accounts;
  if (account === undefined) throw new Error('No account fixture was created.');
  await signIn(page, createPerson({ permissions: MANAGER, firstName: 'Closer' }));
  await page.goto('/accounts');
  await page
    .getByRole('link', { name: new RegExp(account.accountNumber) })
    .first()
    .click();
  await heading(page, account.accountNumber);
  await expect(page.getByText('₪125.00').first()).toBeVisible();

  await page.getByRole('button', { name: 'Close account', exact: true }).click();
  const dialog = page.getByRole('alertdialog', { name: 'The account cannot be closed yet' });
  await expect(dialog.getByText('The balance must be exactly ₪0.00')).toBeVisible();
  await expect(dialog.getByRole('button', { name: 'Close account permanently' })).toHaveCount(0);
  expect(accountState(customer.id)).toStrictEqual({
    accounts: [{ ...account, status: 'active', balanceMinor: '12500' }],
    audits: [],
  });
});

test('a suspended customer is offered no account opening', async ({ page }) => {
  const customer = seedCustomer({ firstName: 'Paused', lastName: 'Customer', status: 'suspended' });
  await signIn(page, createPerson({ permissions: MANAGER, firstName: 'Opener' }));
  await page.goto(`/customers/${customer.id}?section=accounts`);
  await heading(page, 'Paused Customer');
  // The section renders, and gives the reason in text (CUS-03).
  await expect(
    page.getByText(/An account can be opened only for an active customer\. This customer is/),
  ).toBeVisible();
  await expect(page.getByRole('button', { name: 'Open account' })).toHaveCount(0);
  expect(accountState(customer.id).accounts).toStrictEqual([]);
});

test('the customer column, sections, and actions follow the permissions', async ({ browser }) => {
  const customer = seedCustomer({ firstName: 'Hidden', lastName: 'Holder' });
  data({ command: 'account-fixture', customerId: customer.id, status: 'active' });

  // accounts.view alone: no customer data, no history section, no action, no customer request.
  const context = await browser.newContext();
  const page = await context.newPage();
  const customerRequests: string[] = [];
  page.on('request', (request) => {
    if (new URL(request.url()).pathname.startsWith('/api/v1/customers')) {
      customerRequests.push(request.url());
    }
  });
  await signIn(page, createPerson({ permissions: ['accounts.view'], firstName: 'Reader' }));
  await page.goto('/accounts');
  await heading(page, 'Accounts');
  const [account] = accountState(customer.id).accounts;
  if (account === undefined) throw new Error('No account fixture was created.');
  // The rows are loaded before the absence is checked.
  await expect(
    page.getByRole('link', { name: new RegExp(account.accountNumber) }).first(),
  ).toBeVisible();
  await expect(page.getByText('Hidden Holder')).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Open account' })).toHaveCount(0);
  await page
    .getByRole('link', { name: new RegExp(account.accountNumber) })
    .first()
    .click();
  await heading(page, account.accountNumber);
  for (const name of ['Freeze', 'Unfreeze', 'Close account']) {
    await expect(page.getByRole('button', { name, exact: true })).toHaveCount(0);
  }
  await expect(page.getByText('Hidden Holder')).toHaveCount(0);
  expect(customerRequests).toStrictEqual([]);
  await context.close();
});
