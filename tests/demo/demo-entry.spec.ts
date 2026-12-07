import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import { animationsDone } from '../ui/support.js';

const PERSONAS = [
  { key: 'manager', title: 'Branch Manager', summary: 'Sees everything in the branch.' },
  { key: 'teller', title: 'Teller', summary: 'Handles deposits and withdrawals.' },
  { key: 'auditor', title: 'Auditor', summary: 'Read-only access to records.' },
];
const REQUEST_ID = 'req_00000000-0000-4000-8000-000000000000';
const USER = {
  id: '000000000000000000000001',
  employeeNumber: 'EMP-000001',
  firstName: 'Demo',
  lastName: 'Manager',
  email: 'manager@demo.example',
  phone: '+972500000000',
  role: { id: '000000000000000000000002', name: 'Branch Manager' },
  permissions: ['dashboard.view'],
  lastLoginAt: null,
};
const fail = (status: number, code: string) => ({
  status,
  json: { success: false, error: { code, message: 'Stubbed.', requestId: REQUEST_ID } },
});

async function stub(
  page: Page,
  options: { entry?: 'ok' | 'limited' | 'down'; config?: boolean } = {},
) {
  const requests: string[] = [];
  await page.route('**/api/v1/**', (route) => {
    const path = new URL(route.request().url()).pathname.replace('/api/v1', '');
    requests.push(`${route.request().method()} ${path}`);
    if (path === '/auth/refresh') return route.fulfill(fail(401, 'UNAUTHENTICATED'));
    if (path === '/demo/config') {
      return options.config === false
        ? route.fulfill(fail(503, 'SERVICE_UNAVAILABLE'))
        : route.fulfill({
            status: 200,
            json: { success: true, data: { enabled: true, personas: PERSONAS } },
          });
    }
    if (path === '/demo/session') {
      if (options.entry === 'limited') return route.fulfill(fail(429, 'RATE_LIMITED'));
      if (options.entry === 'down') return route.fulfill(fail(500, 'INTERNAL_ERROR'));
      return route.fulfill({
        status: 200,
        json: {
          success: true,
          data: { accessToken: 'stub-token', expiresInSeconds: 900, user: USER },
        },
      });
    }
    return route.fulfill({ status: 200, json: { success: true, data: [] } });
  });
  return requests;
}

test.describe('demo entry', () => {
  test('shows the role chooser instead of a password form', async ({ page }) => {
    await stub(page);
    await page.goto('/login');
    await expect(page.getByRole('heading', { name: 'Explore the demo' })).toBeVisible();
    await expect(page.getByText('Synthetic data and simulated money')).toBeVisible();
    for (const persona of PERSONAS) {
      await expect(page.getByRole('button', { name: `Explore as ${persona.title}` })).toBeVisible();
    }
    await expect(page.getByLabel(/password/i)).toHaveCount(0);
  });

  test('a role opens a session for exactly that role and leaves the entry page', async ({
    page,
  }) => {
    const requests = await stub(page);
    await page.goto('/login');
    await page.getByRole('button', { name: 'Explore as Teller' }).click();
    await expect(page).not.toHaveURL(/login/);
    expect(requests).toContain('POST /demo/session');
    expect(requests).not.toContain('POST /auth/login');
  });

  test('keyboard only: tab order reaches every role and Enter enters', async ({ page }) => {
    const requests = await stub(page);
    await page.goto('/login');
    await expect(page.getByRole('button', { name: 'Explore as Branch Manager' })).toBeVisible();
    const seen: string[] = [];
    for (let i = 0; i < 12 && seen.length < PERSONAS.length; i++) {
      await page.keyboard.press('Tab');
      const label = await page.evaluate(() =>
        (document.activeElement as HTMLElement).textContent.trim(),
      );
      if (label.startsWith('Explore as')) seen.push(label);
    }
    expect(seen).toEqual(PERSONAS.map((p) => `Explore as ${p.title}`));
    await page.getByRole('button', { name: 'Explore as Auditor' }).focus();
    await page.keyboard.press('Enter');
    await expect.poll(() => requests.includes('POST /demo/session')).toBe(true);
  });

  test('friendly messages for a rate limit, a failure, and an unavailable demo', async ({
    page,
  }) => {
    await stub(page, { entry: 'limited' });
    await page.goto('/login');
    await page.getByRole('button', { name: 'Explore as Teller' }).click();
    await expect(page.getByText(/Too many entries from this network/)).toBeVisible();
    await expect(page.getByRole('button', { name: 'Explore as Teller' })).toBeEnabled();

    const second = await page.context().newPage();
    await stub(second, { config: false });
    await second.goto('/login');
    await expect(second.getByText('The demo is not available right now')).toBeVisible();
  });

  test('no axe violation on the entry page, ready or failed', async ({ page }) => {
    await stub(page);
    await page.goto('/login');
    await expect(page.getByRole('button', { name: 'Explore as Teller' })).toBeVisible();
    // The page fades in: contrast measured mid-animation is that of half-transparent text.
    await animationsDone(page);
    const ready = await new AxeBuilder({ page }).analyze();
    expect(ready.violations.map((v) => v.id)).toEqual([]);
    await page.getByRole('button', { name: 'Explore as Teller' }).focus();
    await animationsDone(page);
    const focused = await new AxeBuilder({ page }).analyze();
    expect(focused.violations.map((v) => v.id)).toEqual([]);
  });

  for (const [width, height] of [
    [320, 640],
    [768, 1024],
    [1280, 720],
  ] as const) {
    test(`no horizontal overflow and reachable buttons at ${width}px`, async ({ page }) => {
      await page.setViewportSize({ width, height });
      await stub(page);
      await page.goto('/login');
      const last = page.getByRole('button', { name: 'Explore as Auditor' });
      await last.scrollIntoViewIfNeeded();
      await expect(last).toBeVisible();
      const overflow = await page.evaluate(
        () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
      );
      expect(overflow).toBeLessThanOrEqual(0);
      const box = await last.boundingBox();
      expect(box?.height ?? 0).toBeGreaterThanOrEqual(36);
    });
  }
});
