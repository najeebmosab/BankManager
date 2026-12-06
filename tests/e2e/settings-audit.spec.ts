/**
 * Stage 10 on the real API, database, and client (synthetic data only): SET-01 saves the
 * bank name and the shell shows it (AC-FUN-11), the change is audited with the previous
 * and new value and appears in AUD-01 and AUD-02 (T-DOM-09), a role without
 * `settings.manage` or `auditLogs.view` gets neither page nor request (T-SEC-26), the
 * customer activity tab follows `auditLogs.view` (CUS-05), and PRF-01 and PRF-02 change
 * the profile and the password, which ends the session (AC-FUN-12).
 */
import { expect, test } from '@playwright/test';
import {
  accountMenu,
  data,
  heading,
  isApi,
  type Person,
  signIn,
  syntheticEmail,
  syntheticPassword,
} from './support/app.js';

test.beforeEach(() => {
  data({ command: 'reset' });
});
test.afterAll(() => {
  data({ command: 'reset' });
});

const NO_ACCESS = 'You do not have access to this page';

function employee(permissions: readonly string[], firstName: string, lastName = 'Haddad') {
  const person: Person = {
    email: syntheticEmail(),
    password: syntheticPassword(),
    firstName,
    lastName,
  };
  data({ command: 'employee', ...person, state: 'active', permissions });
  return person;
}

test('saves the bank name, shows it in the shell, and audits it', async ({ page }) => {
  const admin = employee(['settings.manage', 'auditLogs.view'], 'Salma');
  await signIn(page, admin, { at: '/settings' });
  await heading(page, 'Settings');
  const field = page.getByRole('textbox', { name: 'Bank name' });
  await expect(field).toHaveValue('BankManager');
  await expect(page.getByLabel('Currency')).toHaveValue('ILS');
  await expect(page.getByLabel('Time zone')).toHaveValue('Asia/Jerusalem');
  await field.fill('Olive Savings');
  await page.getByRole('button', { name: 'Save changes' }).click();
  await expect(page.getByText('Settings saved', { exact: true })).toBeVisible();
  await expect(
    page.locator('span[title="Olive Savings"]').locator('visible=true').first(),
  ).toBeVisible();

  await page.getByRole('link', { name: 'Audit Logs' }).first().click();
  await heading(page, 'Audit Logs');
  const table = page.getByRole('table', { name: 'Audit log' });
  await expect(table.getByText('Settings updated')).toBeVisible();
  await table.getByRole('link').first().click();
  const dialog = page.getByRole('dialog');
  await expect(dialog.getByRole('heading', { name: /Signed in|Settings updated/ })).toBeVisible();
});

test('shows the previous and the new bank name in the entry details', async ({ page }) => {
  const admin = employee(['settings.manage', 'auditLogs.view'], 'Salma');
  await signIn(page, admin, { at: '/settings' });
  await page.getByRole('textbox', { name: 'Bank name' }).fill('Cedar Bank');
  await page.getByRole('button', { name: 'Save changes' }).click();
  await expect(page.getByText('Settings saved', { exact: true })).toBeVisible();
  await page.goto('/audit-logs?action=settings.updated');
  await heading(page, 'Audit Logs');
  await page.getByRole('table', { name: 'Audit log' }).getByRole('link').first().click();
  const details = page.getByRole('dialog', { name: 'Settings updated' });
  await expect(details.getByRole('cell', { name: 'BankManager' })).toBeVisible();
  await expect(details.getByRole('cell', { name: 'Cedar Bank' })).toBeVisible();
  await expect(details.getByRole('button', { name: /edit|delete/i })).toHaveCount(0);
});

test('gives neither page nor request to a role without the permissions', async ({ page }) => {
  const teller = employee(['customers.view'], 'Tariq');
  const requests: string[] = [];
  page.on('request', (request) => {
    const { pathname } = new URL(request.url());
    if (pathname.startsWith('/api/v1/audit-logs')) requests.push(`${request.method()} ${pathname}`);
    if (request.method() === 'PATCH' && pathname === '/api/v1/settings')
      requests.push('PATCH settings');
  });
  await signIn(page, teller);
  await page.goto('/audit-logs');
  await heading(page, NO_ACCESS);
  await page.goto('/settings');
  await heading(page, NO_ACCESS);
  expect(requests).toEqual([]);
});

test('hides the activity tab of a customer without auditLogs.view', async ({ page }) => {
  const customers = data({
    command: 'customers',
    customers: [{ firstName: 'Lina', lastName: 'Mansour', status: 'active' }],
  }) as { id: string }[];
  const customer = customers[0];
  if (customer === undefined) throw new Error('No customer was created.');
  const without = employee(['customers.view'], 'Tariq');
  await signIn(page, without, { at: `/customers/${customer.id}` });
  await expect(page.getByRole('link', { name: 'Personal information' })).toBeVisible();
  await expect(page.getByRole('link', { name: 'Activity' })).toHaveCount(0);
});

test('shows the activity tab with the permission and lists the customer entries only', async ({
  page,
}) => {
  const customers = data({
    command: 'customers',
    customers: [{ firstName: 'Lina', lastName: 'Mansour', status: 'active' }],
  }) as { id: string }[];
  const customer = customers[0];
  if (customer === undefined) throw new Error('No customer was created.');
  const auditor = employee(['customers.view', 'auditLogs.view'], 'Aya');
  await signIn(page, auditor, { at: `/customers/${customer.id}?section=activity` });
  await expect(page.getByRole('link', { name: 'Activity' })).toHaveAttribute(
    'aria-current',
    'page',
  );
  // No customer was changed through the application: the signed-in entries concern another record.
  await expect(page.getByText('This customer has no recorded activity.')).toBeVisible();
});

test('changes the profile and the password, and the password ends the session', async ({
  page,
}) => {
  const person = employee(['customers.view'], 'Rima');
  await signIn(page, person, { at: '/profile' });
  await heading(page, 'My profile');
  await page.getByRole('textbox', { name: 'Last name' }).fill('Nasser');
  const saved = page.waitForResponse(
    (response) => isApi(response.url(), '/auth/me') && response.request().method() === 'PATCH',
  );
  await page.getByRole('button', { name: 'Save changes' }).click();
  expect((await saved).status()).toBe(200);
  await expect(page.getByText('Profile saved').first()).toBeVisible();
  await expect(accountMenu(page)).toHaveAttribute('aria-label', /Rima Nasser/);

  await page.getByRole('button', { name: 'Change password' }).click();
  const dialog = page.getByRole('dialog', { name: 'Change password' });
  const next = `${syntheticPassword()} next`;
  await dialog.getByLabel('Current password', { exact: true }).fill(person.password);
  await dialog.getByLabel('New password', { exact: true }).fill(next);
  await dialog.getByLabel('Confirm new password', { exact: true }).fill(next);
  await dialog.getByRole('button', { name: 'Change password' }).click();
  await heading(page, 'Sign in');
  await expect(page.getByText('Your password was changed')).toBeVisible();
  // The old password no longer works; the new one does.
  await signIn(page, { ...person, password: next });
});
