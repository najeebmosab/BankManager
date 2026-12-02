/**
 * What the signed-in employee is shown, from the real `/auth/me`: permission-aware
 * navigation (T-UI-11), the own profile (T-DOM-12), and focus in the shell's popups
 * with a real session (T-UI-02, T-UI-03).
 */
import { expect, type Page, test } from '@playwright/test';
import { inspectLayout } from '../ui/support.js';
import {
  accountMenu,
  apiCall,
  atPath,
  cookieRouteHeaders,
  createPerson,
  data,
  heading,
  removeOwnMail,
  signIn,
} from './support/app.js';

test.beforeAll(() => {
  data({ command: 'reset' });
});
test.afterAll(() => {
  removeOwnMail();
  data({ command: 'reset' });
});

const NO_ACCESS = 'You do not have access to this page';

const navigationLinks = (page: Page) =>
  page.getByRole('complementary', { name: 'Primary' }).getByRole('link');

test('T-UI-11 navigation and pages follow the permissions that the server reports', async ({
  page,
}) => {
  const person = createPerson({ permissions: ['customers.view', 'accounts.view'] });
  await signIn(page, person);

  // No dashboard permission: the first permitted page.
  await heading(page, 'Customers');
  await atPath(page, '/customers');
  await expect(navigationLinks(page)).toHaveText(['Customers', 'Accounts']);

  for (const route of ['/employees', '/roles', '/audit-logs', '/settings']) {
    await page.goto(route);
    await heading(page, NO_ACCESS);
    await atPath(page, route);
  }
  await page.goto('/');
  await heading(page, 'Customers');
  await atPath(page, '/customers');

  // Permissions are read for every session restoration: a change shows after a reload.
  data({
    command: 'set-permissions',
    email: person.email,
    permissions: ['accounts.view', 'employees.view'],
  });
  await page.reload();
  await heading(page, NO_ACCESS);
  await expect(navigationLinks(page)).toHaveText(['Accounts', 'Employees']);
  await page.goto('/employees');
  await heading(page, 'Employees');

  data({ command: 'set-permissions', email: person.email, permissions: [] });
  await page.reload();
  await heading(page, NO_ACCESS);
  await expect(navigationLinks(page)).toHaveCount(0);
});

test('T-DOM-12 the shell shows the own profile, and an update reaches it', async ({
  page,
  playwright,
  baseURL,
}) => {
  const person = createPerson({ firstName: 'Dana' });
  await signIn(page, person);
  await expect(accountMenu(page)).toHaveAttribute('aria-label', /Dana Haddad/);
  await accountMenu(page).click();
  await expect(page.getByRole('menu')).toContainText(person.email);
  await page.keyboard.press('Escape');

  // No profile form exists before Stage 10: the update is made through the same proxy
  // by a second session of the same employee.
  const origin = baseURL ?? '';
  const device = await playwright.request.newContext({ baseURL: origin });
  try {
    const signedIn = await apiCall(device, 'post', '/auth/login', {
      headers: cookieRouteHeaders(origin),
      data: { email: person.email, password: person.password, rememberMe: false },
    });
    const body = (await signedIn.json()) as { data?: { accessToken?: unknown } };
    const authorization = `Bearer ${String(body.data?.accessToken)}`;

    const refused = await apiCall(device, 'patch', '/auth/me', {
      headers: { Authorization: authorization },
      data: { email: 'other@e2e.example.test' },
    });
    expect(refused.status()).toBe(400);

    const updated = await apiCall(device, 'patch', '/auth/me', {
      headers: { Authorization: authorization },
      data: { firstName: 'Maya' },
    });
    expect(updated.status()).toBe(200);
    expect(await updated.json()).toMatchObject({
      data: { firstName: 'Maya', lastName: 'Haddad', email: person.email },
    });
  } finally {
    await device.dispose();
  }

  await page.reload();
  await expect(accountMenu(page)).toHaveAttribute('aria-label', /Maya Haddad/);
  expect(data({ command: 'account', email: person.email })).toMatchObject({
    firstName: 'Maya',
    audits: ['auth.login.succeeded', 'auth.login.succeeded', 'profile.updated'],
  });
});

test('T-UI-02 and 03 the drawer and the user menu hold and return the focus', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  const person = createPerson();
  await signIn(page, person);
  expect((await inspectLayout(page)).pageOverflow).toBeLessThanOrEqual(0);

  const open = page.getByRole('button', { name: 'Open navigation' });
  await open.focus();
  await page.keyboard.press('Enter');
  const drawer = page.getByRole('dialog', { name: 'Navigation' });
  const close = drawer.getByRole('button', { name: 'Close navigation' });
  await expect(close).toBeFocused();
  // Both directions stay inside the dialog.
  for (const key of ['Shift+Tab', 'Tab']) {
    for (let step = 0; step < 14; step += 1) {
      await page.keyboard.press(key);
      expect(await drawer.evaluate((node) => node.contains(document.activeElement))).toBe(true);
    }
  }
  await page.keyboard.press('Escape');
  await expect(open).toBeFocused();

  await accountMenu(page).focus();
  await page.keyboard.press('Enter');
  await expect(page.getByRole('menu')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(accountMenu(page)).toBeFocused();

  await page.keyboard.press('Enter');
  // Each key waits for the focus move of the one before it.
  await expect(page.getByRole('menuitem', { name: 'My profile' })).toBeFocused();
  await page.keyboard.press('End');
  await expect(page.getByRole('menuitem', { name: 'Sign out' })).toBeFocused();
  await page.keyboard.press('Enter');
  await heading(page, 'Sign in');
  await atPath(page, '/login');
});
