/**
 * Sign-in, restoration, Remember Me, sign-out, and the protected routes against the
 * real API and the isolated test database (T-SEC-07, T-UI-02, and T-UI-03 shares).
 */
import { expect, test } from '@playwright/test';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { inspectLayout } from '../ui/support.js';
import {
  accountMenu,
  apiCall,
  atPath,
  cookieCount,
  cookieRouteHeaders,
  createPerson,
  data,
  fillSecret,
  heading,
  REFRESH_COOKIE,
  refreshCookies,
  removeOwnMail,
  SIGN_IN_FAILED,
  signIn,
  signOut,
  statusesOf,
  submitSignIn,
  syntheticPassword,
  unknownEmail,
} from './support/app.js';

const DAY_SECONDS = 24 * 60 * 60;

test.beforeAll(() => {
  data({ command: 'reset' });
});
test.afterAll(() => {
  removeOwnMail();
  data({ command: 'reset' });
});

test('sign-in with the keyboard alone, and the credentials stay out of reach of scripts', async ({
  page,
  context,
}) => {
  const person = createPerson();
  await page.goto('/login');
  await heading(page, 'Sign in');

  const order = [
    page.getByRole('link', { name: 'Skip to main content' }),
    page.getByLabel('Email', { exact: true }),
    page.getByLabel('Password', { exact: true }),
    page.getByRole('button', { name: 'Show password' }),
    page.getByRole('checkbox', { name: 'Remember Me' }),
    page.getByRole('button', { name: 'Sign in', exact: true }),
    page.getByRole('link', { name: 'Forgot your password?' }),
  ];
  for (const [index, stop] of order.entries()) {
    await page.keyboard.press('Tab');
    await expect(stop, `stop ${String(index)}`).toBeFocused();
  }

  await page.getByLabel('Email', { exact: true }).focus();
  await page.keyboard.type(person.email);
  await page.keyboard.press('Tab');
  const password = page.getByLabel('Password', { exact: true });
  await expect(password).toBeFocused();
  await fillSecret(password, person.password);
  const sent = page.waitForRequest((request) => request.url().endsWith('/api/v1/auth/login'));
  await page.keyboard.press('Enter');
  const request = await sent;

  await heading(page, 'Overview');
  await atPath(page, '/');
  await expect(accountMenu(page)).toHaveAttribute('aria-label', /Noor Haddad/);
  expect(request.headers()['x-bankmanager-csrf']).toBe('1');
  expect(request.postData()?.includes('"rememberMe":false')).toBe(true);

  const cookies = await refreshCookies(context);
  expect(cookies).toHaveLength(1);
  expect(
    cookies.map(({ httpOnly, sameSite, path: cookiePath, secure, expires }) => ({
      httpOnly,
      sameSite,
      path: cookiePath,
      secure,
      expires,
    })),
  ).toEqual([
    // Not `Secure` only because this run is loopback HTTP; a browser-session cookie.
    { httpOnly: true, sameSite: 'Strict', path: '/api/v1/auth', secure: false, expires: -1 },
  ]);

  const reachable = await page.evaluate((name) => {
    const stored = [localStorage, sessionStorage].flatMap((storage) =>
      Object.keys(storage).map((key) => `${key}=${storage.getItem(key) ?? ''}`),
    );
    return {
      cookie: document.cookie.includes(name),
      // The first characters of every JSON Web Token.
      token: stored.some((entry) => entry.includes('eyJ')),
    };
  }, REFRESH_COOKIE);
  expect(reachable).toEqual({ cookie: false, token: false });
  expect(data({ command: 'sessions', email: person.email })).toMatchObject([
    { revoked: false, rememberMe: false, lifetimeMinutes: 24 * 60 },
  ]);
});

test('every credential failure shows one message and signs nobody in', async ({
  page,
  context,
}) => {
  const active = createPerson();
  const cases = [
    { name: 'wrong password', email: active.email, password: syntheticPassword() },
    { name: 'unknown email', email: unknownEmail(), password: syntheticPassword() },
    { name: 'inactive', ...createPerson({ state: 'inactive' }) },
    { name: 'not activated', ...createPerson({ state: 'pending' }) },
    { name: 'too long', email: active.email, password: 'long words '.repeat(12) },
  ];

  await page.goto('/login');
  await heading(page, 'Sign in');
  for (const attempt of cases) {
    const response = await submitSignIn(page, attempt);
    // Every cause answers alike, an over-long password included.
    expect(response.status(), attempt.name).toBe(401);
    const alert = page.getByRole('alert');
    await expect(alert, attempt.name).toContainText('Sign-in failed');
    await expect(alert, attempt.name).toContainText(SIGN_IN_FAILED);
    const password = page.getByLabel('Password', { exact: true });
    await expect(password, attempt.name).toHaveValue('');
    await expect(password, attempt.name).toBeFocused();
    await expect(page.getByLabel('Email', { exact: true })).toHaveValue(attempt.email);
  }

  expect(await cookieCount(context)).toBe(0);
  expect(data({ command: 'sessions', email: active.email })).toEqual([]);
  await atPath(page, '/login');
});

test('repeated failures are limited, for the correct password too', async ({ page }) => {
  const person = createPerson();
  const wrong = { email: person.email, password: syntheticPassword() };
  await page.goto('/login');
  await heading(page, 'Sign in');

  const statuses: number[] = [];
  for (let attempt = 0; attempt < 5; attempt += 1) {
    statuses.push((await submitSignIn(page, wrong)).status());
    await expect(page.getByLabel('Password', { exact: true })).toHaveValue('');
  }
  statuses.push((await submitSignIn(page, person)).status());

  expect(statuses).toEqual([401, 401, 401, 401, 401, 429]);
  await expect(page.getByRole('alert')).toContainText('Too many attempts');
  expect(data({ command: 'sessions', email: person.email })).toEqual([]);
});

test('a reload restores the session without showing the sign-in form', async ({
  page,
  context,
}) => {
  const person = createPerson();
  await signIn(page, person, { at: '/accounts' });
  await heading(page, 'Accounts');

  // Records a sign-in form that appears even for a moment.
  await page.addInitScript(() => {
    new MutationObserver(() => {
      if (document.querySelector('input[type="password"]')) {
        sessionStorage.setItem('saw-sign-in-form', 'yes');
      }
    }).observe(document, { childList: true, subtree: true });
  });
  const refreshes = statusesOf(context, '/auth/refresh');
  await page.reload();

  await heading(page, 'Accounts');
  await expect(accountMenu(page)).toBeVisible();
  await atPath(page, '/accounts');
  expect(refreshes).toEqual([200]);
  expect(await page.evaluate(() => sessionStorage.getItem('saw-sign-in-form'))).toBeNull();
  expect(data({ command: 'sessions', email: person.email })).toMatchObject([
    { revoked: false, rotationCount: 1 },
  ]);

  await page.setViewportSize({ width: 390, height: 844 });
  expect((await inspectLayout(page)).pageOverflow).toBeLessThanOrEqual(0);
});

for (const rememberMe of [false, true]) {
  test(`after a browser restart, Remember Me ${rememberMe ? 'keeps' : 'ends'} the session`, async ({
    playwright,
    baseURL,
  }) => {
    const person = createPerson();
    const profile = mkdtempSync(path.join(tmpdir(), 'bankmanager-e2e-profile-'));
    const channel = process.env['PLAYWRIGHT_CHANNEL'];
    const launch = () =>
      playwright.chromium.launchPersistentContext(profile, {
        ...(channel ? { channel } : {}),
        ...(baseURL ? { baseURL } : {}),
      });

    try {
      const first = await launch();
      try {
        const page = await first.newPage();
        await signIn(page, person, { rememberMe });
        const [cookie] = await refreshCookies(first);
        const lifetime = (cookie?.expires ?? 0) - Date.now() / 1000;
        if (rememberMe) {
          expect(lifetime).toBeGreaterThan(7 * DAY_SECONDS - 300);
          expect(lifetime).toBeLessThanOrEqual(7 * DAY_SECONDS + 5);
        } else {
          expect(cookie?.expires).toBe(-1);
        }
      } finally {
        await first.close();
      }

      const second = await launch();
      try {
        const page = await second.newPage();
        await page.goto('/accounts');
        if (rememberMe) {
          await heading(page, 'Accounts');
          await expect(accountMenu(page)).toBeVisible();
        } else {
          await heading(page, 'Sign in');
          await atPath(page, '/login');
          expect(await cookieCount(second)).toBe(0);
          // A first visit, not an expired session.
          await expect(page.getByText('Your session ended')).toHaveCount(0);
        }
      } finally {
        await second.close();
      }
    } finally {
      rmSync(profile, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 });
    }
    expect(data({ command: 'sessions', email: person.email })).toMatchObject([
      { rememberMe, lifetimeMinutes: (rememberMe ? 7 : 1) * 24 * 60 },
    ]);
  });
}

test('sign-out revokes the session on the server', async ({ page, context, baseURL, request }) => {
  const person = createPerson();
  await signIn(page, person, { rememberMe: true });
  // A second history entry, so that "back" has a protected page to return to.
  await page
    .getByRole('complementary', { name: 'Primary' })
    .getByRole('link', { name: 'Customers' })
    .click();
  await heading(page, 'Customers');
  const [before] = await refreshCookies(context);
  if (!before) throw new Error('There is no refresh cookie.');

  await accountMenu(page).focus();
  await page.keyboard.press('Enter');
  const item = page.getByRole('menuitem', { name: 'Sign out' });
  // The menu moves the focus to its first item once it is open.
  await expect(page.getByRole('menuitem', { name: 'My profile' })).toBeFocused();
  await page.keyboard.press('End');
  await expect(item).toBeFocused();
  await page.keyboard.press('Enter');

  // The customer list has live regions of its own (Stage 06), so the message is found
  // among the status regions rather than assumed to be the only one.
  await expect(page.getByRole('status').filter({ hasText: 'You are signed out' })).toHaveText(
    'You are signed out',
  );
  await heading(page, 'Sign in');
  await atPath(page, '/login');
  expect(await cookieCount(context)).toBe(0);
  expect(data({ command: 'sessions', email: person.email })).toMatchObject([
    { revoked: true, revokedReason: 'logout' },
  ]);
  expect(data({ command: 'account', email: person.email })).toMatchObject({
    audits: ['auth.login.succeeded', 'auth.logout'],
  });

  // The token that the browser held is refused, even if somebody kept a copy.
  const replay = await apiCall(request, 'post', '/auth/refresh', {
    headers: {
      ...cookieRouteHeaders(baseURL ?? ''),
      Cookie: `${before.name}=${before.value}`,
    },
  });
  expect(replay.status()).toBe(401);
  expect(await replay.json()).toMatchObject({ error: { code: 'SESSION_REVOKED' } });
  expect(replay.headers()['set-cookie']).toBeUndefined();

  await page.goBack();
  await heading(page, 'Sign in');
  await expect(accountMenu(page)).toHaveCount(0);
  await page.goto('/accounts');
  await heading(page, 'Sign in');
});

test('a visitor reaches no protected page, and a signed-in employee no sign-in page', async ({
  page,
}) => {
  const person = createPerson();
  for (const route of ['/', '/accounts', '/employees', '/settings', '/profile', '/403']) {
    await page.goto(route);
    await heading(page, 'Sign in');
    await atPath(page, '/login');
    await expect(page.getByRole('complementary', { name: 'Primary' })).toHaveCount(0);
  }
  await page.goto('/no-such-page');
  await heading(page, 'Page not found');
  await expect(page.getByRole('complementary', { name: 'Primary' })).toHaveCount(0);

  // The intended page is opened after sign-in.
  await page.goto('/accounts?view=open');
  await heading(page, 'Sign in');
  expect((await submitSignIn(page, person)).status()).toBe(200);
  await heading(page, 'Accounts');
  await atPath(page, '/accounts?view=open');

  for (const route of ['/login', '/forgot-password']) {
    await page.goto(route);
    await heading(page, 'Overview');
    await atPath(page, '/');
  }
  // A reset or activation link is public: it is not discarded by an open session.
  await page.goto('/reset-password');
  await heading(page, 'This link cannot be used');
  await atPath(page, '/reset-password');
  await page.goto('/');
  await heading(page, 'Overview');
  await signOut(page);
});
