import { expect, type Page } from '@playwright/test';
import { mkdirSync, rmSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { test } from '../ui/session.js';

function serverUrl(): string {
  const value: unknown = test.info().config.metadata['serverUrl'];
  if (typeof value !== 'string') throw new Error('serverUrl metadata is missing');
  return value;
}

/** Collects uncaught exceptions and console errors, including CSP violations. */
function collectBrowserErrors(page: Page): string[] {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  page.on('console', (message) => {
    if (message.type() === 'error') errors.push(message.text());
  });
  return errors;
}

test('the application shell renders the start page without browser errors', async ({ page }) => {
  const errors = collectBrowserErrors(page);

  await page.goto('/');

  await expect(page.getByRole('heading', { level: 1, name: 'Overview' })).toBeVisible();
  await expect(page.getByRole('complementary', { name: 'Primary' })).toBeVisible();
  await expect(page).toHaveTitle('Overview · BankManager');
  expect(errors).toEqual([]);
});

test('sidebar navigation moves focus to the new page heading', async ({ page }) => {
  await page.goto('/');

  const sidebar = page.getByRole('complementary', { name: 'Primary' });
  await sidebar.getByRole('link', { name: 'Customers' }).click();

  await expect(page.getByRole('heading', { level: 1, name: 'Customers' })).toBeFocused();
});

test('the navigation drawer works at a phone width', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/');
  const menu = page.getByRole('button', { name: 'Open navigation' });

  await menu.click();
  const drawer = page.getByRole('dialog', { name: 'Navigation' });
  await expect(drawer.getByRole('button', { name: 'Close navigation' })).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(menu).toBeFocused();

  await menu.click();
  await drawer.getByRole('link', { name: 'Reports' }).click();
  await expect(drawer).toBeHidden();
  await expect(page.getByRole('heading', { level: 1, name: 'Reports' })).toBeFocused();
});

test('an unknown client route shows the not-found page and links back', async ({ page }) => {
  await page.goto('/does-not-exist');
  await expect(page.getByRole('heading', { name: 'Page not found' })).toBeVisible();

  await page.getByRole('link', { name: 'Go to your home page' }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Overview' })).toBeVisible();
});

test('the client development server withholds outside and sensitive files', async ({ request }) => {
  const root = path.resolve(test.info().config.rootDir, '../..');
  // Inside the allowed client folder, so only the deny list protects it.
  const localDirectory = path.join(root, 'client', '.local');
  const probe = path.join(localDirectory, 'e2e-probe.txt');
  const createdDirectory = mkdirSync(localDirectory, { recursive: true }) !== undefined;
  writeFileSync(probe, 'synthetic probe');

  const fsUrl = (file: string) => `/@fs/${file.replaceAll('\\', '/').replace(/^\//, '')}?raw`;
  // npm links each workspace into the shared node_modules, which is otherwise allowed.
  const linkedServer = path.join(root, 'node_modules', '@bankmanager', 'server');

  try {
    // Positive control: an allowed file is served, so a 403 below is a real refusal.
    const allowed = fsUrl(path.join(root, 'client', 'src', 'main.tsx'));
    expect((await request.get(allowed)).status(), allowed).toBe(200);

    const denied = [
      probe,
      path.join(root, 'client', '.env.example'),
      path.join(root, 'server', 'src', 'server.ts'),
      path.join(root, 'CLAUDE.md'),
      path.join(linkedServer, 'src', 'server.ts'),
      path.join(linkedServer, 'package.json'),
    ].map(fsUrl);
    // The same probe addressed from the client root instead of the file system.
    denied.push('/.local/e2e-probe.txt?raw');
    for (const url of denied) {
      expect((await request.get(url)).status(), url).toBe(403);
    }
  } finally {
    rmSync(createdDirectory ? localDirectory : probe, { recursive: true, force: true });
  }
});

test('T-DOM-13 the running server reports minimal health', async ({ request }) => {
  const response = await request.get(`${serverUrl()}/health`);

  expect(response.status()).toBe(200);
  expect(await response.json()).toEqual({ success: true, data: { status: 'ok' } });
});

test('Swagger UI renders under the documentation content security policy', async ({ page }) => {
  const errors = collectBrowserErrors(page);

  await page.goto(`${serverUrl()}/api/docs`);

  await expect(page.getByRole('heading', { name: /BankManager API/ })).toBeVisible();
  await expect(page.getByText('Application liveness')).toBeVisible();
  expect(errors).toEqual([]);
});
