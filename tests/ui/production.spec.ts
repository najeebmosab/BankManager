/** The production build served by `vite preview`: no development-only surface. */
import { expect } from '@playwright/test';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import path from 'node:path';
import { verifyFontsAndNetwork } from './fonts.js';
import { CLIENT_DIST, collectBrowserErrors, open, SHELL_ROUTES, writeReport } from './support.js';
import { STUB_USER, stubSession, test } from './session.js';

test.use({ viewport: { width: 1440, height: 900 } });

test('every shell route renders without console errors', async ({ page }) => {
  const errors = collectBrowserErrors(page);
  for (const route of SHELL_ROUTES) {
    await open(page, route);
    await expect(page.getByRole('heading', { level: 1 })).toHaveCount(1);
    await expect(page.getByRole('complementary', { name: 'Primary' })).toBeVisible();
  }
  expect(errors).toEqual([]);
});

for (const url of ['/showcase', '/showcase/buttons', '/showcase/dialogs']) {
  test(`${url} is the not-found page`, async ({ page }) => {
    const errors = collectBrowserErrors(page);
    await open(page, url);
    await expect(page.getByRole('heading', { level: 1, name: 'Page not found' })).toBeVisible();
    await expect(page.getByText('synthetic data · simulated actions')).toHaveCount(0);
    expect(errors).toEqual([]);
  });
}

for (const query of ['?permissions=', '?permissions=customers.view']) {
  test(`${query} is ignored`, async ({ page }) => {
    await open(page, `/settings${query}`);
    await expect(page.getByRole('heading', { level: 1, name: 'Settings' })).toBeVisible();
    // The real page of the signed-in session (Stage 10), not a placeholder.
    await expect(page.getByRole('heading', { name: 'Bank information' })).toBeVisible();
    await expect(page.getByRole('complementary').getByRole('link')).toHaveCount(9);
    await expect(page.getByText('Preview permission set')).toHaveCount(0);
  });
}

test('the shell shows the identity of the session, not a fixture', async ({ page }) => {
  await open(page, '/settings?permissions=all');
  await expect(
    page.getByRole('button', { name: `NH, Noor Haddad ${STUB_USER.role.name}, account menu` }),
  ).toBeVisible();
});

test('a visitor is sent to sign-in, and a reset token leaves the address', async ({ page }) => {
  await stubSession(page, { signedIn: false });
  await open(page, '/settings?permissions=all');
  await expect(page.getByRole('heading', { level: 1, name: 'Sign in' })).toBeVisible();
  expect(new URL(page.url()).pathname).toBe('/login');

  await open(page, '/reset-password#token=synthetic-token');
  await expect(page.getByRole('heading', { level: 1, name: 'Set a new password' })).toBeVisible();
  // The form, not the unusable-link state: the token was received.
  await expect(page.getByLabel('New password', { exact: true })).toBeVisible();
  await expect(page).toHaveTitle('Reset password · BankManager');
  expect(new URL(page.url()).hash).toBe('');
  expect(await page.content()).not.toContain('synthetic-token');
});

test('the authentication pages render in production without script errors', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await stubSession(page, { signedIn: false });
  for (const [url, title] of [
    ['/login', 'Sign in'],
    ['/forgot-password', 'Forgot your password?'],
    ['/reset-password', 'This link cannot be used'],
  ] as const) {
    await open(page, url);
    await expect(page.getByRole('heading', { level: 1, name: title })).toBeVisible();
    await expect(page.getByRole('heading', { level: 1 })).toHaveCount(1);
    await expect(page.getByRole('main')).toHaveCount(1);
  }
  expect(errors).toEqual([]);
});

test('the shell behaves in production: navigation, focus, and the drawer', async ({ page }) => {
  await open(page, '/');
  await page.getByRole('complementary').getByRole('link', { name: 'Customers' }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Customers' })).toBeFocused();
  await page.setViewportSize({ width: 390, height: 844 });
  await page.getByRole('button', { name: 'Open navigation' }).click();
  await page.getByRole('dialog').getByRole('link', { name: 'Reports' }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Reports' })).toBeFocused();
});

test('local Inter and no external request', async ({ page, baseURL }) => {
  await verifyFontsAndNetwork(page, baseURL ?? '', SHELL_ROUTES);
});

test('the built assets contain no showcase or preview code', () => {
  const files = readdirSync(CLIENT_DIST, { recursive: true, encoding: 'utf8' }).filter((file) =>
    statSync(path.join(CLIENT_DIST, file)).isFile(),
  );
  writeReport(
    'dist-files.json',
    files.map((file) => ({ file, bytes: statSync(path.join(CLIENT_DIST, file)).size })),
  );
  expect(files.some((file) => file.endsWith('.js'))).toBe(true);
  const markers = [
    'Showcase sections',
    'synthetic data · simulated actions',
    'Preview permission set',
    'Simulated server',
    'CUS-SAMPLE',
    'req_demo0001',
    'req_sample',
    'Dana Example',
    'sample.employee@bank.example',
    // The development session fixture (S4-8).
    'Khoury',
    'rami.khoury@bank.example',
    'BankManager Demo',
  ];
  const found = files
    .filter((file) => /\.(js|html|css|map|json)$/.test(file))
    .flatMap((file) => {
      const text = readFileSync(path.join(CLIENT_DIST, file), 'utf8');
      return markers.filter((marker) => text.includes(marker)).map((m) => `${file}: ${m}`);
    });
  expect(found).toEqual([]);
  expect(files.filter((file) => /showcase/i.test(file) || file.endsWith('.map'))).toEqual([]);
});
