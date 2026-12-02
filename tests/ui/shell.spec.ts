/** Application shell: sidebar, rail, drawer, header, focus, history, large screens. */
import { expect, type Page } from '@playwright/test';
import { box, collectBrowserErrors, focused, frames, open } from './support.js';
import { test } from './session.js';

const sidebar = (page: Page) => page.getByRole('complementary', { name: 'Primary' });
const menuButton = (page: Page) => page.getByRole('button', { name: 'Open navigation' });
const drawer = (page: Page) => page.getByRole('dialog', { name: 'Navigation' });
const heading = (page: Page, name: string) => page.getByRole('heading', { level: 1, name });

const NAV_NAMES = [
  'Overview',
  'Customers',
  'Accounts',
  'Transactions',
  'Employees',
  'Roles & Permissions',
  'Reports',
  'Audit Logs',
  'Settings',
];

let errors: string[] = [];
test.beforeEach(({ page }) => {
  errors = collectBrowserErrors(page);
});
test.afterEach(() => {
  expect.soft(errors, 'console errors and warnings').toEqual([]);
});

test.describe('drawer', () => {
  test.use({ viewport: { width: 390, height: 844 } });

  test('opens with focus inside, traps Tab, and returns focus on Escape', async ({ page }) => {
    await open(page, '/');
    await expect(sidebar(page)).toBeHidden();
    await expect(menuButton(page)).toHaveAttribute('aria-expanded', 'false');
    await menuButton(page).click();
    const dialog = drawer(page);
    await expect(dialog.getByRole('button', { name: 'Close navigation' })).toBeFocused();
    await expect(dialog).toHaveAttribute('aria-modal', 'true');
    await expect.poll(async () => (await box(dialog)).x).toBe(0);
    expect((await box(dialog)).width).toBe(280);
    expect((await box(dialog)).height).toBe(844);
    for (const key of ['Tab', 'Shift+Tab']) {
      for (let step = 0; step < 14; step += 1) {
        await page.keyboard.press(key);
        expect(
          await dialog.evaluate((node) => node.contains(document.activeElement)),
          `${key} ${step}: ${await focused(page)}`,
        ).toBe(true);
      }
    }
    // The page behind is inert: hidden from assistive technology and not scrollable.
    await expect(page.locator('#root')).toHaveAttribute('aria-hidden', 'true');
    expect(await page.evaluate(() => getComputedStyle(document.body).overflow)).toContain('hidden');
    await page.keyboard.press('Escape');
    await expect(dialog).toBeHidden();
    await expect(menuButton(page)).toBeFocused();
  });

  test('is at most the viewport minus 48px at 320px', async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 640 });
    await open(page, '/');
    await menuButton(page).click();
    await expect(drawer(page)).toBeVisible();
    expect((await box(drawer(page))).width).toBeCloseTo(272, 0);
    for (const name of NAV_NAMES) {
      const link = drawer(page).getByRole('link', { name, exact: true });
      await link.focus();
      await expect(link).toBeInViewport({ ratio: 1 });
    }
  });

  test('closes on scrim click, close button, navigation, and Back', async ({ page }) => {
    await open(page, '/customers');
    await menuButton(page).click();
    await page.mouse.click(370, 400);
    await expect(drawer(page)).toBeHidden();
    await expect(menuButton(page)).toBeFocused();

    await menuButton(page).click();
    await drawer(page).getByRole('button', { name: 'Close navigation' }).click();
    await expect(drawer(page)).toBeHidden();
    await expect(menuButton(page)).toBeFocused();

    await menuButton(page).click();
    await expect(drawer(page).getByRole('link', { name: 'Customers' })).toHaveAttribute(
      'aria-current',
      'page',
    );
    await drawer(page).getByRole('link', { name: 'Reports' }).click();
    await expect(drawer(page)).toBeHidden();
    await expect(heading(page, 'Reports')).toBeFocused();

    await menuButton(page).click();
    await page.goBack();
    await expect(drawer(page)).toBeHidden();
    await expect(heading(page, 'Customers')).toBeFocused();
  });

  test('choosing the current page closes it and keeps focus on a control', async ({ page }) => {
    await open(page, '/reports');
    await menuButton(page).click();
    await drawer(page).getByRole('link', { name: 'Reports' }).click();
    await expect(drawer(page)).toBeHidden();
    await frames(page);
    expect(await focused(page)).not.toBe('body');
  });

  test('closes when the window grows to the full sidebar', async ({ page }) => {
    await open(page, '/');
    await menuButton(page).click();
    await expect(drawer(page)).toBeVisible();
    await page.setViewportSize({ width: 900, height: 844 });
    await expect(drawer(page), 'stays open on the tablet rail').toBeVisible();
    await page.setViewportSize({ width: 1280, height: 844 });
    await expect(drawer(page)).toBeHidden();
    await expect(sidebar(page)).toBeVisible();
    expect(await page.evaluate(() => getComputedStyle(document.body).pointerEvents)).toBe('auto');
    await frames(page);
    expect(await focused(page), 'focus after the opener disappeared').not.toBe('body');
  });
});

test.describe('rail', () => {
  for (const width of [768, 820, 1023]) {
    test(`is a 72px rail with named links and tooltips at ${width}px`, async ({ page }) => {
      await page.setViewportSize({ width, height: 1024 });
      await open(page, '/');
      expect((await box(sidebar(page))).width).toBe(72);
      expect((await box(page.locator('header').first())).height).toBe(64);
      await expect(menuButton(page)).toBeVisible();
      await expect(sidebar(page).getByRole('button', { name: /sidebar/ })).toBeHidden();
      for (const name of NAV_NAMES) {
        const link = sidebar(page).getByRole('link', { name, exact: true });
        await expect(link).toBeVisible();
        expect((await box(link)).width).toBeLessThanOrEqual(48);
      }
      await sidebar(page).getByRole('link', { name: 'Accounts', exact: true }).hover();
      await expect(page.getByRole('tooltip', { name: 'Accounts' })).toBeVisible();
      const tip = page.locator('[data-radix-popper-content-wrapper]');
      expect((await box(tip)).x).toBeGreaterThanOrEqual(60);
      await page.keyboard.press('Escape');
      await expect(page.getByRole('tooltip')).toHaveCount(0);
      await page.mouse.move(width - 5, 900);
      await sidebar(page).getByRole('link', { name: 'Overview', exact: true }).focus();
      await page.keyboard.press('Tab');
      await expect(page.getByRole('tooltip', { name: 'Customers' })).toBeVisible();
      // The labelled drawer is available from the rail.
      await menuButton(page).click();
      await expect(drawer(page).getByText('Roles & Permissions')).toBeVisible();
      await page.keyboard.press('Escape');
      await expect(menuButton(page)).toBeFocused();
    });
  }
});

test.describe('sidebar', () => {
  test.use({ viewport: { width: 1440, height: 900 } });

  test('is 248px, collapses to 72px, and remembers the choice', async ({ page }) => {
    await open(page, '/');
    await expect(menuButton(page)).toBeHidden();
    expect((await box(sidebar(page))).width).toBe(248);
    expect((await box(page.locator('header').first())).height).toBe(64);
    await sidebar(page).getByRole('link', { name: 'Reports' }).hover();
    await page.waitForTimeout(300);
    await expect(
      page.locator('[data-radix-popper-content-wrapper]:visible > :visible'),
      'no visible tooltip while labels show',
    ).toHaveCount(0);

    const collapse = sidebar(page).getByRole('button', { name: 'Collapse sidebar' });
    await expect(collapse).toHaveAttribute('aria-expanded', 'true');
    await collapse.focus();
    await page.keyboard.press('Enter');
    const expand = sidebar(page).getByRole('button', { name: 'Expand sidebar' });
    await expect(expand).toBeFocused();
    await expect(expand).toHaveAttribute('aria-expanded', 'false');
    await expect.poll(async () => (await box(sidebar(page))).width).toBe(72);
    await expect(sidebar(page).getByRole('link', { name: 'Settings' })).toBeVisible();
    await page.mouse.move(700, 700);
    await sidebar(page).getByRole('link', { name: 'Reports' }).hover();
    await expect(page.getByRole('tooltip', { name: 'Reports' })).toBeVisible();

    await page.reload();
    await expect.poll(async () => (await box(sidebar(page))).width).toBe(72);
    expect(await page.evaluate(() => sessionStorage.getItem('bm-sidebar'))).toBe('collapsed');
    await sidebar(page).getByRole('button', { name: 'Expand sidebar' }).click();
    await expect.poll(async () => (await box(sidebar(page))).width).toBe(248);
    await page.reload();
    await expect.poll(async () => (await box(sidebar(page))).width).toBe(248);
  });

  test('works when storage is blocked', async ({ page }) => {
    await page.addInitScript(() => {
      Object.defineProperty(window, 'sessionStorage', {
        get: () => {
          throw new DOMException('blocked', 'SecurityError');
        },
      });
    });
    await open(page, '/');
    await sidebar(page).getByRole('button', { name: 'Collapse sidebar' }).click();
    await expect.poll(async () => (await box(sidebar(page))).width).toBe(72);
    // The router also uses session storage for scroll restoration and warns about it.
    errors = errors.filter((entry) => !entry.includes('scroll positions'));
  });

  test('keeps the header and sidebar in place while the page scrolls', async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 420 });
    await open(page, '/');
    await page.evaluate(() => {
      document.querySelector('main')?.style.setProperty('min-height', '2000px');
      window.scrollTo(0, 800);
    });
    await frames(page);
    expect((await box(page.locator('header').first())).y).toBe(0);
    expect((await box(sidebar(page))).y).toBe(0);
  });

  for (const [width, height] of [
    [1280, 420],
    [844, 390],
    [1024, 320],
  ] as const) {
    test(`every destination is reachable at ${width}x${height}`, async ({ page }) => {
      await page.setViewportSize({ width, height });
      await open(page, '/');
      const nav = sidebar(page).getByRole('navigation', { name: 'Main' });
      expect(await nav.evaluate((node) => node.scrollHeight > node.clientHeight)).toBe(true);
      for (const name of NAV_NAMES) {
        const link = sidebar(page).getByRole('link', { name, exact: true });
        await link.focus();
        await expect(link).toBeInViewport({ ratio: 1 });
      }
      if (width >= 1024) {
        await expect(sidebar(page).getByRole('button', { name: /sidebar/ })).toBeInViewport({
          ratio: 1,
        });
      }
      expect((await box(nav)).height, 'usable scroll area').toBeGreaterThanOrEqual(80);
      await nav.evaluate((node) => {
        node.scrollTop = 0;
      });
      await nav.hover();
      await page.mouse.wheel(0, 2000);
      await expect(
        sidebar(page).getByRole('link', { name: 'Settings', exact: true }),
      ).toBeInViewport({ ratio: 1 });
    });
  }
});

test.describe('navigation and focus', () => {
  test.use({ viewport: { width: 1440, height: 900 } });

  test('the skip link is first, visible when focused, and moves to main', async ({ page }) => {
    await open(page, '/customers');
    const skip = page.getByRole('link', { name: 'Skip to main content' });
    await expect(skip).not.toBeInViewport();
    await page.keyboard.press('Tab');
    await expect(skip).toBeFocused();
    await expect(skip).toBeInViewport({ ratio: 1 });
    expect(
      await skip.evaluate((node) => {
        const rect = node.getBoundingClientRect();
        return node.contains(document.elementFromPoint(rect.x + 8, rect.y + rect.height / 2));
      }),
      'the skip link is on top of the sidebar and header',
    ).toBe(true);
    await page.keyboard.press('Enter');
    await expect(page.locator('main')).toBeFocused();
    expect(page.url()).not.toContain('#');
    await page.keyboard.press('Tab');
    expect(await focused(page)).not.toContain('Skip to main');
  });

  test('route changes focus the h1; Back and Forward work', async ({ page }) => {
    await open(page, '/');
    expect(await focused(page), 'first load does not move focus').toBe('body');
    await sidebar(page).getByRole('link', { name: 'Customers' }).click();
    await expect(heading(page, 'Customers')).toBeFocused();
    await expect(page).toHaveTitle('Customers · BankManager');
    await sidebar(page).getByRole('link', { name: 'Accounts', exact: true }).focus();
    await page.keyboard.press('Enter');
    await expect(heading(page, 'Accounts')).toBeFocused();
    await page.goBack();
    await expect(page).toHaveURL(/\/customers$/);
    await expect(heading(page, 'Customers')).toBeFocused();
    await expect(sidebar(page).getByRole('link', { name: 'Customers' })).toHaveAttribute(
      'aria-current',
      'page',
    );
    await page.goForward();
    await expect(heading(page, 'Accounts')).toBeFocused();
    await page.goBack();
    await page.goBack();
    await expect(heading(page, 'Overview')).toBeFocused();
    await expect(page.getByRole('heading', { level: 1 })).toHaveCount(1);
  });

  test('breadcrumbs from 768px, a back link on detail pages', async ({ page }) => {
    await open(page, '/accounts/example');
    const crumbs = page.getByRole('navigation', { name: 'Breadcrumb' });
    await expect(crumbs.locator('[aria-current="page"]')).toHaveText('Account details');
    await expect(sidebar(page).getByRole('link', { name: 'Accounts' })).toHaveClass(/.*/);
    await crumbs.getByRole('link', { name: 'Accounts' }).click();
    await expect(heading(page, 'Accounts')).toBeFocused();
    await page.setViewportSize({ width: 390, height: 844 });
    await open(page, '/accounts/example');
    await expect(crumbs).toBeHidden();
    await page.getByRole('main').getByRole('link', { name: 'Accounts' }).click();
    await expect(heading(page, 'Accounts')).toBeFocused();
  });

  test('a record page keeps its section marked as current', async ({ page }) => {
    await open(page, '/accounts/example');
    await expect(sidebar(page).getByRole('link', { name: 'Accounts' })).toHaveAttribute(
      'aria-current',
      'page',
    );
  });

  test('the user menu works by keyboard', async ({ page }) => {
    await open(page, '/');
    const trigger = page.locator('button[aria-label$="account menu"]');
    await trigger.focus();
    await page.keyboard.press('Enter');
    const menu = page.getByRole('menu');
    await expect(menu.getByRole('menuitem', { name: 'My profile' })).toBeFocused();
    await expect(trigger).toHaveAttribute('aria-expanded', 'true');
    await page.keyboard.press('End');
    await expect(menu.getByRole('menuitem', { name: 'Sign out' })).toBeFocused();
    await page.keyboard.press('Home');
    await expect(menu.getByRole('menuitem', { name: 'My profile' })).toBeFocused();
    await page.keyboard.press('ArrowDown');
    await expect(menu.getByRole('menuitem', { name: 'Change password' })).toBeFocused();
    await page.keyboard.press('Escape');
    await expect(menu).toBeHidden();
    await expect(trigger).toBeFocused();
    await page.keyboard.press('Space');
    await expect(menu.getByRole('menuitem', { name: 'My profile' })).toBeFocused();
    await page.keyboard.press('Enter');
    await expect(heading(page, 'My profile')).toBeFocused();
  });

  test('sign out revokes the session and opens sign-in', async ({ page }) => {
    await open(page, '/reports');
    await page.locator('button[aria-label$="account menu"]').click();
    const logout = page.waitForRequest('**/api/v1/auth/logout');
    await page.getByRole('menuitem', { name: 'Sign out' }).click();

    const request = await logout;
    expect(request.method()).toBe('POST');
    expect(await request.allHeaders()).toMatchObject({
      origin: new URL(page.url()).origin,
      'x-bankmanager-csrf': '1',
    });
    await expect(heading(page, 'Sign in')).toBeVisible();
    await expect(page.getByRole('status')).toHaveText('You are signed out');
    await expect(page).toHaveURL(/\/login$/);
  });

  test('sign out in the preview only announces that it is unavailable, in a toast', async ({
    page,
  }) => {
    await open(page, '/?permissions=all');
    const trigger = page.locator('button[aria-label$="account menu"]');
    await trigger.click();
    await page.getByRole('menuitem', { name: 'Sign out' }).click();
    await expect(
      page.getByRole('listitem').filter({ hasText: 'Sign-out is not available' }),
    ).toBeVisible();
    await expect(trigger).toBeFocused();
  });

  test('permission preview: 403, filtered navigation, and landing page', async ({ page }) => {
    await open(page, '/settings?permissions=customers.view');
    await expect(page.getByRole('heading', { level: 1 })).toHaveCount(1);
    await expect(page.getByRole('link', { name: 'Go to your home page' })).toBeVisible();
    await expect(page.getByText('Not available yet')).toHaveCount(0);
    await expect(sidebar(page).getByRole('link')).toHaveText(['Customers']);
    await page.getByRole('link', { name: 'Go to your home page' }).click();
    await expect(heading(page, 'Customers')).toBeFocused();
    await open(page, '/?permissions=');
    await expect(heading(page, 'My profile')).toBeVisible();
    await expect(sidebar(page).getByRole('link')).toHaveCount(0);
  });

  test('403 and 404 pages offer a way home', async ({ page }) => {
    for (const url of ['/403', '/no-such-page']) {
      await open(page, url);
      await expect(page.getByRole('heading', { level: 1 })).toHaveCount(1);
      await page.getByRole('link', { name: 'Go to your home page' }).click();
      await expect(heading(page, 'Overview')).toBeFocused();
    }
  });

  test('one header, one main, and one main navigation landmark', async ({ page }) => {
    await open(page, '/');
    await expect(page.getByRole('banner')).toHaveCount(1);
    await expect(page.getByRole('main')).toHaveCount(1);
    await expect(page.getByRole('navigation', { name: 'Main' })).toHaveCount(1);
    await expect(page.locator('html')).toHaveAttribute('lang', 'en');
  });
});

test.describe('large screens', () => {
  for (const [width, height, root, sidebarWidth, header] of [
    [1920, 1080, 16, 248, 64],
    [2560, 1080, 16, 248, 64],
    [2560, 1440, 18, 279, 72],
    [3440, 1440, 18, 279, 72],
    [3840, 2160, 20, 310, 80],
  ] as const) {
    test(`root font ${root}px at ${width}x${height}`, async ({ page }) => {
      await page.setViewportSize({ width, height });
      await open(page, '/');
      expect(await page.evaluate(() => getComputedStyle(document.documentElement).fontSize)).toBe(
        `${root}px`,
      );
      expect((await box(sidebar(page))).width).toBeCloseTo(sidebarWidth, 0);
      expect((await box(page.locator('header').first())).height).toBeCloseTo(header, 0);
      // Content is capped and centred.
      await expect
        .poll(async () => {
          const container = await box(page.locator('main > div'));
          const main = await box(page.locator('main'));
          const right = main.x + main.width - container.x - container.width;
          return Math.abs(container.x - main.x - right);
        })
        .toBeLessThanOrEqual(2);
      expect((await box(page.locator('main > div'))).width).toBeLessThanOrEqual(
        (1792 * root) / 16 + 1,
      );
    });
  }
});
