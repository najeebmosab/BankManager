/**
 * Stage 06 gate G2 on the real API, database, and client (synthetic data only): create →
 * profile → edit → suspend → reactivate → deactivate → reactivate; a duplicate national
 * ID; search by name and by the exact national ID only, never in the URL; deactivation
 * blocked by an active and by a frozen account fixture; roles without customer keys see
 * no actions (T-UI-11, T-UI-12, AC-FUN-04).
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
  'customers.create',
  'customers.update',
  'customers.manageStatus',
  'accounts.view',
  'dashboard.view',
];

interface CustomerState {
  status: string;
  activityVersion: number;
  audits: string[];
}

const customerState = (customerId: string) =>
  data({ command: 'customer-state', customerId }) as CustomerState;

function seedCustomers(customers: Record<string, unknown>[]) {
  return data({ command: 'customers', customers }) as { id: string; customerNumber: string }[];
}

async function search(page: Page, term: string) {
  const answered = page.waitForResponse(
    (response) =>
      isApi(response.url(), '/customers') && new URL(response.url()).searchParams.has('search'),
  );
  await page
    .getByLabel('Search customers by number, name, national ID, email, or phone')
    .fill(term);
  await answered;
}

async function statusAction(page: Page, action: string, dialogName: string) {
  await page.getByRole('button', { name: action, exact: true }).click();
  const dialog = page.getByRole('alertdialog', { name: dialogName });
  await expect(dialog).toBeVisible();
  const answered = page.waitForResponse((response) => response.url().endsWith('/status'));
  await dialog.getByRole('button', { name: dialogName }).click();
  return { dialog, answered: await answered };
}

test('a customer is created, found, edited, and moved through every allowed status', async ({
  page,
}) => {
  test.setTimeout(120_000);
  await signIn(page, createPerson({ permissions: MANAGER, firstName: 'Manager' }));
  await page.goto('/customers');
  await heading(page, 'Customers');
  await expect(page.getByText('No customers yet')).toBeVisible();

  // CUS-D1: add.
  await page.getByRole('button', { name: 'Add customer' }).first().click();
  const add = page.getByRole('dialog', { name: 'Add customer' });
  await expect(add.getByLabel('First name')).toBeFocused();
  await add.getByLabel('First name').fill('Salma');
  await add.getByLabel('Last name').fill('Khoury');
  await add.getByLabel('National ID').fill('734512890');
  await add.getByLabel('Date of birth').fill('1988-04-12');
  await add.getByLabel('Email').fill('salma.khoury@e2e.example.test');
  await add.getByLabel('Phone').fill('+972541234567');
  await add.getByLabel('Address').fill('12 Synthetic Road, Haifa');
  await add.getByRole('button', { name: 'Add customer' }).click();

  // CUS-02: the new profile, with the full national ID and the generic crumb (S6-05).
  await heading(page, 'Salma Khoury');
  await expect(page).toHaveURL(/\/customers\/[0-9a-f]{24}$/);
  const customerId = new URL(page.url()).pathname.split('/').at(-1) ?? '';
  await expect(page.getByText('734512890')).toBeVisible();
  await expect(page.getByRole('navigation', { name: 'Breadcrumb' })).toContainText(
    'Customer profile',
  );
  await expect(page.getByRole('navigation', { name: 'Customer sections' })).toBeVisible();
  expect(customerState(customerId)).toMatchObject({
    status: 'active',
    audits: ['customer.created'],
  });

  // CUS-01: the list masks the national ID; search stays out of the URL.
  await page.goto('/customers');
  await heading(page, 'Customers');
  await expect(page.getByText('*****2890').first()).toBeVisible();
  await expect(page.getByText('734512890')).toHaveCount(0);
  await search(page, 'khou');
  await expect(page.getByRole('link', { name: /Salma Khoury/ }).first()).toBeVisible();
  expect(page.url()).not.toContain('khou');
  await search(page, '73451289');
  await expect(page.getByRole('link', { name: /Salma Khoury/ })).toHaveCount(0);
  await search(page, '734512890');
  await expect(page.getByRole('link', { name: /Salma Khoury/ }).first()).toBeVisible();
  expect(page.url()).not.toContain('734512890');

  // A duplicate national ID is shown on its field; nothing is created.
  await page.getByRole('button', { name: 'Add customer' }).first().click();
  const duplicate = page.getByRole('dialog', { name: 'Add customer' });
  await duplicate.getByLabel('First name').fill('Other');
  await duplicate.getByLabel('Last name').fill('Person');
  await duplicate.getByLabel('National ID').fill('734512890');
  await duplicate.getByLabel('Date of birth').fill('1990-01-01');
  await duplicate.getByLabel('Email').fill('other.person@e2e.example.test');
  await duplicate.getByLabel('Phone').fill('+972541234568');
  await duplicate.getByLabel('Address').fill('1 Other Street');
  await duplicate.getByRole('button', { name: 'Add customer' }).click();
  await expect(duplicate.getByLabel('National ID')).toHaveAttribute('aria-invalid', 'true');
  await expect(duplicate.getByLabel('First name')).toHaveValue('Other');
  await page.keyboard.press('Escape');
  const discard = page.getByRole('alertdialog', { name: 'Discard unsaved changes?' });
  await discard.getByRole('button', { name: 'Discard changes' }).click();
  await expect(duplicate).toBeHidden();

  // CUS-D2: edit, then an unchanged save sends nothing.
  await page.goto(`/customers/${customerId}`);
  await heading(page, 'Salma Khoury');
  await page.getByRole('button', { name: 'Edit', exact: true }).click();
  const edit = page.getByRole('dialog', { name: 'Edit customer' });
  await expect(edit.getByLabel('Last name')).toHaveValue('Khoury');
  await edit.getByLabel('Last name').fill('Khoury-Nassar');
  await edit.getByRole('button', { name: 'Save changes' }).click();
  await expect(edit).toBeHidden();
  await heading(page, 'Salma Khoury-Nassar');
  await page.getByRole('button', { name: 'Edit', exact: true }).click();
  const unchanged = page.getByRole('dialog', { name: 'Edit customer' });
  await expect(unchanged.getByLabel('Last name')).toHaveValue('Khoury-Nassar');
  let patched = false;
  page.on('request', (request) => {
    if (request.method() === 'PATCH' && isApi(request.url(), `/customers/${customerId}`)) {
      patched = true;
    }
  });
  await unchanged.getByRole('button', { name: 'Save changes' }).click();
  await expect(unchanged.getByText(/no changes/i)).toBeVisible();
  expect(patched).toBe(false);
  await page.keyboard.press('Escape');
  await expect(unchanged).toBeHidden();

  // CUS-D3, D4, D5: suspend, reactivate, deactivate, reactivate.
  const suspended = await statusAction(page, 'Suspend', 'Suspend customer');
  expect(suspended.answered.status()).toBe(200);
  await expect(page.getByText('This customer is suspended')).toBeVisible();
  // From suspended only Reactivate is offered (BR-CUS-04).
  await expect(page.getByRole('button', { name: 'Deactivate', exact: true })).toHaveCount(0);
  await statusAction(page, 'Reactivate', 'Reactivate customer');
  await expect(page.getByText('This customer is suspended')).toBeHidden();
  await statusAction(page, 'Deactivate', 'Deactivate customer');
  await expect(page.getByText('This customer is inactive')).toBeVisible();
  await statusAction(page, 'Reactivate', 'Reactivate customer');
  await expect(page.getByText('This customer is inactive')).toBeHidden();

  expect(customerState(customerId)).toMatchObject({
    status: 'active',
    activityVersion: 4,
    audits: [
      'customer.created',
      'customer.updated',
      'customer.status_changed',
      'customer.status_changed',
      'customer.status_changed',
      'customer.status_changed',
    ],
  });
});

for (const accountStatus of ['active', 'frozen'] as const) {
  test(`deactivation is blocked by an ${accountStatus} account and nothing changes`, async ({
    page,
  }) => {
    const [customer] = seedCustomers([{ firstName: 'Blocked', lastName: `By${accountStatus}` }]);
    if (customer === undefined) throw new Error('No customer was created.');
    const closed = data({
      command: 'account-fixture',
      customerId: customer.id,
      status: 'closed',
    }) as {
      accountNumber: string;
    };
    const open = data({
      command: 'account-fixture',
      customerId: customer.id,
      status: accountStatus,
    }) as { accountNumber: string };
    await signIn(page, createPerson({ permissions: MANAGER, firstName: 'Blocker' }));
    const accountRequests: string[] = [];
    page.on('request', (request) => {
      if (new URL(request.url()).pathname.startsWith('/api/v1/accounts')) {
        accountRequests.push(request.url());
      }
    });
    await page.goto(`/customers/${customer.id}`);
    await heading(page, `Blocked By${accountStatus}`);
    const { answered } = await statusAction(page, 'Deactivate', 'Deactivate customer');
    expect(answered.status()).toBe(409);
    const blocked = page.getByRole('alertdialog', { name: 'Deactivation is blocked' });
    await expect(blocked).toBeVisible();
    // Stage 07 (S6-01): with accounts.view the open accounts are listed through API-14;
    // the closed account is not, and no other account endpoint is called.
    const list = blocked.getByRole('list', { name: 'Open accounts' });
    await expect(list.getByText(open.accountNumber)).toBeVisible();
    await expect(list.getByText(closed.accountNumber)).toHaveCount(0);
    expect(accountRequests).toStrictEqual([]);
    expect(customerState(customer.id)).toMatchObject({
      status: 'active',
      activityVersion: 0,
      audits: [],
    });
  });
}

test('the blocked deactivation lists no account without accounts.view', async ({ page }) => {
  const [customer] = seedCustomers([{ firstName: 'Blocked', lastName: 'NoAccess' }]);
  if (customer === undefined) throw new Error('No customer was created.');
  data({ command: 'account-fixture', customerId: customer.id, status: 'active' });
  await signIn(
    page,
    createPerson({
      permissions: MANAGER.filter((key) => key !== 'accounts.view'),
      firstName: 'NoAccess',
    }),
  );
  const accountRequests: string[] = [];
  page.on('request', (request) => {
    const { pathname } = new URL(request.url());
    if (pathname.startsWith('/api/v1/') && pathname.includes('/accounts')) {
      accountRequests.push(request.url());
    }
  });
  await page.goto(`/customers/${customer.id}`);
  await heading(page, 'Blocked NoAccess');
  const { answered } = await statusAction(page, 'Deactivate', 'Deactivate customer');
  expect(answered.status()).toBe(409);
  const blocked = page.getByRole('alertdialog', { name: 'Deactivation is blocked' });
  await expect(blocked).toBeVisible();
  await expect(blocked.getByText(/Your role cannot view accounts/)).toBeVisible();
  await expect(blocked.getByRole('list', { name: 'Open accounts' })).toHaveCount(0);
  expect(accountRequests).toStrictEqual([]);
});

test('roles see only the customer actions their permissions allow', async ({ browser }) => {
  const [customer] = seedCustomers([{ firstName: 'Visible', lastName: 'Person' }]);
  if (customer === undefined) throw new Error('No customer was created.');

  // customers.view only (for example the Auditor): no add, no edit, no status action.
  const viewerContext = await browser.newContext();
  const viewer = await viewerContext.newPage();
  await signIn(viewer, createPerson({ permissions: ['customers.view'], firstName: 'Viewer' }));
  await viewer.goto('/customers');
  await heading(viewer, 'Customers');
  await expect(viewer.getByRole('link', { name: /Visible Person/ }).first()).toBeVisible();
  await expect(viewer.getByRole('button', { name: 'Add customer' })).toHaveCount(0);
  await viewer.goto(`/customers/${customer.id}`);
  await heading(viewer, 'Visible Person');
  for (const name of ['Edit', 'Suspend', 'Deactivate', 'Reactivate']) {
    await expect(viewer.getByRole('button', { name, exact: true })).toHaveCount(0);
  }
  await viewerContext.close();

  // The Bank Teller's customer keys: view only, so no add or edit (03 §5.2).
  const tellerContext = await browser.newContext();
  const teller = await tellerContext.newPage();
  await signIn(
    teller,
    createPerson({
      permissions: ['customers.view', 'accounts.view', 'transactions.view', 'dashboard.view'],
      firstName: 'Teller',
    }),
  );
  await teller.goto('/customers');
  await heading(teller, 'Customers');
  await expect(teller.getByRole('button', { name: 'Add customer' })).toHaveCount(0);
  await tellerContext.close();

  // Without customers.view the page itself is refused by the shell.
  const outsiderContext = await browser.newContext();
  const outsider = await outsiderContext.newPage();
  await signIn(outsider, createPerson({ permissions: ['dashboard.view'], firstName: 'Outsider' }));
  await outsider.goto('/customers');
  await expect(
    outsider.getByRole('heading', { name: 'You do not have access to this page' }),
  ).toBeVisible();
  await outsiderContext.close();
});
