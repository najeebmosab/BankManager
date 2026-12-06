/**
 * Captures the README screenshots of the implemented application on the isolated test
 * database. Every person, number, and amount is synthetic; the administrator's password
 * is generated for the run and is typed into the sign-in form only, never written down.
 * Output: docs/images (desktop 1440x900 and mobile 390x844).
 */
import { mkdirSync } from 'node:fs';
import path from 'node:path';
import { expect, type Page, test } from '@playwright/test';
import { animationsDone } from '../ui/support.js';
import { data, heading, submitSignIn, syntheticPassword } from '../e2e/support/app.js';

const OUTPUT = path.resolve(import.meta.dirname, '../../docs/images');
const password = syntheticPassword();
const admin = { email: 'admin@e2e.example.test', password };

test.use({ contextOptions: { reducedMotion: 'reduce' }, colorScheme: 'light' });
test.setTimeout(240_000);

const STAFF = [
  ['Rami', 'Khoury', 'rami.khoury@e2e.example.test', 'Bank Manager'],
  ['Dina', 'Sample', 'dina.sample@e2e.example.test', 'Bank Teller'],
  ['Salma', 'Levi', 'salma.levi@e2e.example.test', 'Bank Teller'],
  ['Omar', 'Saleh', 'omar.saleh@e2e.example.test', 'Customer Service Officer'],
  ['Lina', 'Nasser', 'lina.nasser@e2e.example.test', 'Auditor'],
] as const;

test.beforeAll(() => {
  mkdirSync(OUTPUT, { recursive: true });
  data({ command: 'reset' });
  data({
    command: 'showcase-data',
    adminEmail: admin.email,
    adminPassword: admin.password,
    employees: STAFF.map(([firstName, lastName, email, roleName]) => ({
      firstName,
      lastName,
      email,
      roleName,
    })),
  });
});
test.afterAll(() => {
  data({ command: 'reset' });
});

async function shot(page: Page, name: string, fullPage = false): Promise<void> {
  await page.waitForLoadState('networkidle');
  await animationsDone(page);
  await page.screenshot({ path: path.join(OUTPUT, `${name}.png`), fullPage });
}

async function go(page: Page, route: string, title?: string): Promise<void> {
  await page.goto(route);
  if (title !== undefined) await heading(page, title);
}

test('captures the application', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });

  await page.goto('/login');
  await heading(page, 'Sign in');
  await shot(page, 'login');
  await submitSignIn(page, admin);
  await expect(page.locator('button[aria-label$="account menu"]')).toBeVisible();

  const routes: [string, string, string][] = [
    ['dashboard', '/', 'Overview'],
    ['customers', '/customers', 'Customers'],
    ['accounts', '/accounts', 'Accounts'],
    ['transactions', '/transactions', 'Transactions'],
    ['employees', '/employees', 'Employees'],
    ['roles', '/roles', 'Roles & Permissions'],
    ['reports', '/reports', 'Reports'],
    ['audit-logs', '/audit-logs', 'Audit Logs'],
    ['settings', '/settings', 'Settings'],
  ];
  for (const [name, route, title] of routes) {
    await go(page, route, title);
    await shot(page, name, name === 'dashboard');
  }

  await go(page, '/customers', 'Customers');
  await page
    .getByRole('link', { name: /Demo-Levi/ })
    .first()
    .click();
  await expect(page.getByRole('heading', { level: 1 })).toContainText('Noa');
  await shot(page, 'customer-profile');

  await go(page, '/accounts', 'Accounts');
  await page.getByRole('link', { name: /ACC-/ }).first().click();
  await expect(page.getByRole('heading', { level: 1 })).toContainText('ACC-');
  await shot(page, 'account-details');

  // Mobile.
  await page.setViewportSize({ width: 390, height: 844 });
  for (const [name, route, title] of [
    ['mobile-dashboard', '/', 'Overview'],
    ['mobile-customers', '/customers', 'Customers'],
    ['mobile-transactions', '/transactions', 'Transactions'],
  ] as const) {
    await go(page, route, title);
    await shot(page, name);
  }
});
