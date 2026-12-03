/**
 * Stage 05 gate G2 on the real API, database, and client: a System Administrator creates
 * a role and an employee, the employee activates through the mailed link and signs in
 * with the assigned role (T-SEC-19, AC-FUN-02), a role change applies on the next
 * request (OI-20), and deactivation ends the live session (T-SEC-02).
 */
import { expect, type Page, test } from '@playwright/test';
import {
  createPerson,
  data,
  fillSecret,
  heading,
  isApi,
  nextMail,
  openLink,
  type Person,
  removeOwnMail,
  signIn,
  syntheticPassword,
  unknownEmail,
} from './support/app.js';

test.beforeAll(() => {
  data({ command: 'reset' });
});
test.afterAll(() => {
  removeOwnMail();
  data({ command: 'reset' });
});

const navigationLinks = (page: Page) =>
  page.getByRole('complementary', { name: 'Primary' }).getByRole('link');

async function saveNewPassword(page: Page, password: string) {
  await fillSecret(page.getByLabel('New password', { exact: true }), password);
  await fillSecret(page.getByLabel('Confirm new password', { exact: true }), password);
  const answered = page.waitForResponse((response) =>
    isApi(response.url(), '/auth/reset-password'),
  );
  await page.getByRole('button', { name: 'Save new password' }).click();
  return answered;
}

test('an administrator creates a role and an employee who activates, then loses access', async ({
  browser,
}) => {
  test.setTimeout(120_000);
  const administrator = createPerson({ protectedRole: true, firstName: 'Admin' });
  const roleName = `E2E Branch Viewer ${String(Date.now() % 100_000)}`;
  const hire: Person = {
    email: unknownEmail(),
    password: syntheticPassword(),
    firstName: 'Rana',
    lastName: 'Saleh',
  };

  const adminContext = await browser.newContext();
  const admin = await adminContext.newPage();
  await signIn(admin, administrator);

  // ROL-D1: a custom role with two permissions.
  await admin.goto('/roles');
  await heading(admin, 'Roles & Permissions');
  await admin.getByRole('button', { name: 'Create role' }).click();
  const createRole = admin.getByRole('dialog', { name: 'Create role' });
  await createRole.getByLabel('Role name').fill(roleName);
  await createRole.getByLabel('View customers').check();
  await createRole.getByLabel('View accounts').check();
  await createRole.getByRole('button', { name: 'Create role' }).click();
  await expect(createRole).toBeHidden();

  // EMP-D1 and EMP-02: the employee is created pending and the link is mailed.
  await admin.goto('/employees');
  await heading(admin, 'Employees');
  await admin.getByRole('button', { name: 'Add employee' }).click();
  const add = admin.getByRole('dialog', { name: 'Add employee' });
  await add.getByLabel('First name').fill(hire.firstName);
  await add.getByLabel('Last name').fill(hire.lastName);
  await add.getByLabel('Sign-in email').fill(hire.email);
  await add.getByLabel('Phone').fill('+972500000123');
  await add.getByLabel('Role').selectOption({ label: roleName });
  await add.getByRole('button', { name: 'Add employee' }).click();
  await expect(admin.getByText('Waiting for the employee to activate the account')).toBeVisible();
  expect(data({ command: 'account', email: hire.email })).toMatchObject({
    activated: false,
    hasLink: true,
  });

  // The employee activates in their own browser and signs in with the assigned role.
  const mail = await nextMail(hire.email);
  expect(mail.purpose).toBe('activation');
  const hireContext = await browser.newContext();
  const employee = await hireContext.newPage();
  await openLink(employee, mail.link);
  await heading(employee, 'Set a new password');
  expect((await saveNewPassword(employee, hire.password)).status()).toBe(200);
  await heading(employee, 'Password saved');
  await signIn(employee, hire);
  await heading(employee, 'Customers');
  await expect(navigationLinks(employee)).toHaveText(['Customers', 'Accounts']);

  // ROL-D2: removing a permission applies on the employee's next request (OI-20).
  await admin.goto('/roles');
  await admin.getByRole('button', { name: `Actions for role ${roleName}` }).click();
  await admin.getByRole('menuitem', { name: 'Edit' }).click();
  const editRole = admin.getByRole('dialog', { name: 'Edit role' });
  await editRole.getByLabel('View customers').uncheck();
  await editRole.getByRole('button', { name: 'Save changes' }).click();
  await expect(editRole).toBeHidden();
  await employee.reload();
  await expect(navigationLinks(employee)).toHaveText(['Accounts']);

  // EMP-D4: deactivation ends the live session at its next request.
  await admin.goto(`/employees?search=${encodeURIComponent(hire.email)}`);
  await admin
    .getByRole('button', { name: `Actions for ${hire.firstName} ${hire.lastName}` })
    .first()
    .click();
  await admin.getByRole('menuitem', { name: 'Deactivate' }).click();
  const confirm = admin
    .getByRole('alertdialog', { name: 'Deactivate employee?' })
    .or(admin.getByRole('dialog', { name: 'Deactivate employee?' }));
  await confirm.getByRole('button', { name: 'Deactivate' }).click();
  await expect(confirm).toBeHidden();
  const sessions = data({ command: 'sessions', email: hire.email }) as { revokedReason: unknown }[];
  expect(sessions.length).toBeGreaterThan(0);
  expect(sessions.every(({ revokedReason }) => revokedReason === 'employee_deactivated')).toBe(
    true,
  );
  await employee.goto('/accounts');
  await heading(employee, 'Sign in');

  await hireContext.close();
  await adminContext.close();
});
