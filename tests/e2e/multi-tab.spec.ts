/**
 * Several tabs of one browser, and concurrent renewal, against the real server
 * (T-SEC-07; 11, section 4; OI-08 R1 and R2).
 */
import { type BrowserContext, expect, type Page, test } from '@playwright/test';
import {
  accountMenu,
  apiCall,
  atPath,
  cookieCount,
  cookieRouteHeaders,
  createPerson,
  data,
  heading,
  REFRESH_COOKIE,
  removeOwnMail,
  signIn,
  signOut,
  statusesOf,
} from './support/app.js';

test.beforeAll(() => {
  data({ command: 'reset' });
});
test.afterAll(() => {
  removeOwnMail();
  data({ command: 'reset' });
});

const PAGES = [
  ['/accounts', 'Accounts'],
  ['/customers', 'Customers'],
  ['/transactions', 'Transactions'],
] as const;

async function threeTabs(context: BrowserContext, first: Page) {
  const tabs = [first, await context.newPage(), await context.newPage()];
  for (const [index, tab] of tabs.entries()) {
    const [route, title] = PAGES[index] ?? PAGES[0];
    await tab.goto(route);
    await heading(tab, title);
  }
  return tabs;
}

test('tabs that renew at the same moment all stay signed in', async ({ page, context }) => {
  const person = createPerson();
  await signIn(page, person);
  const tabs = await threeTabs(context, page);
  const [before] = rotationCounts(data({ command: 'sessions', email: person.email }));
  const refreshes = statusesOf(context, '/auth/refresh');

  await Promise.all(tabs.map((tab) => tab.reload()));

  for (const [index, tab] of tabs.entries()) {
    await heading(tab, PAGES[index]?.[1] ?? '');
    await expect(accountMenu(tab)).toBeVisible();
  }
  // One rotation after another under the shared lock: no conflict at all.
  expect(refreshes).toEqual([200, 200, 200]);
  expect(data({ command: 'sessions', email: person.email })).toMatchObject([
    { revoked: false, rotationCount: (before ?? 0) + 3 },
  ]);
});

/** The rotation counts of a `sessions` answer. */
function rotationCounts(sessions: unknown): number[] {
  if (!Array.isArray(sessions)) return [];
  return sessions.map((session: unknown) =>
    typeof session === 'object' && session !== null && 'rotationCount' in session
      ? Number(session.rotationCount)
      : Number.NaN,
  );
}

test('without the Web Locks API the server keeps the tabs signed in', async ({ page, context }) => {
  await context.addInitScript(() => {
    Reflect.deleteProperty(Navigator.prototype, 'locks');
  });
  const person = createPerson();
  await signIn(page, person);
  expect(await page.evaluate(() => 'locks' in navigator)).toBe(false);
  const tabs = await threeTabs(context, page);
  const refreshes = statusesOf(context, '/auth/refresh');

  await Promise.all(tabs.map((tab) => tab.reload()));

  for (const tab of tabs) {
    const restored = accountMenu(tab);
    const unavailable = tab.getByRole('button', { name: 'Try again' });
    await expect(restored.or(unavailable)).toBeVisible();
    // A tab may give up after its conflict retries; it is never signed out for them.
    if (await unavailable.isVisible()) await unavailable.click();
    await expect(restored).toBeVisible();
  }
  expect(refreshes.filter((status) => status !== 200 && status !== 409)).toEqual([]);
  expect(data({ command: 'sessions', email: person.email })).toMatchObject([{ revoked: false }]);
});

test('sign-in and sign-out reach the other tabs', async ({ page, context }) => {
  const person = createPerson();
  const other = await context.newPage();
  await other.goto('/login');
  await heading(other, 'Sign in');

  await signIn(page, person);

  await heading(other, 'Overview');
  await atPath(other, '/');
  await expect(accountMenu(other)).toBeVisible();

  await page.goto('/customers');
  await heading(page, 'Customers');
  await signOut(other);

  await heading(page, 'Sign in');
  await atPath(page, '/login');
  // A deliberate sign-out, not an ended session.
  await expect(page.getByRole('status')).toHaveText('You are signed out');
  expect(await cookieCount(context)).toBe(0);
  expect(data({ command: 'sessions', email: person.email })).toMatchObject([
    { revoked: true, revokedReason: 'logout' },
  ]);
  for (const tab of [page, other]) {
    await tab.reload();
    await heading(tab, 'Sign in');
    await expect(accountMenu(tab)).toHaveCount(0);
  }
});

test('concurrent renewals of one token give one answer with credentials', async ({
  playwright,
  baseURL,
}) => {
  const person = createPerson();
  const origin = baseURL ?? '';
  // No shared cookie jar: every call sends exactly the cookie given to it.
  const device = await playwright.request.newContext({ baseURL: origin });
  try {
    const signedIn = await apiCall(device, 'post', '/auth/login', {
      headers: cookieRouteHeaders(origin),
      data: { email: person.email, password: person.password, rememberMe: false },
    });
    expect(signedIn.status()).toBe(200);
    const cookie = (signedIn.headers()['set-cookie'] ?? '').split(';')[0] ?? '';
    expect(cookie.startsWith(`${REFRESH_COOKIE}=`)).toBe(true);

    const answers = await Promise.all(
      Array.from({ length: 8 }, () =>
        apiCall(device, 'post', '/auth/refresh', {
          headers: { ...cookieRouteHeaders(origin), Cookie: cookie },
        }),
      ),
    );

    const outcomes = await Promise.all(
      answers.map(async (answer) => ({
        status: answer.status(),
        cookie: answer.headers()['set-cookie'] !== undefined,
        token: (await answer.text()).includes('accessToken'),
      })),
    );
    expect(outcomes.filter((outcome) => outcome.status === 200)).toEqual([
      { status: 200, cookie: true, token: true },
    ]);
    expect(outcomes.filter((outcome) => outcome.status !== 200)).toEqual(
      Array.from({ length: 7 }, () => ({ status: 409, cookie: false, token: false })),
    );
  } finally {
    await device.dispose();
  }
  expect(data({ command: 'sessions', email: person.email })).toMatchObject([
    { revoked: false, rotationCount: 1 },
  ]);
});
