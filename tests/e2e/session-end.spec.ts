/**
 * How a session ends (AUTH-05) and where the next sign-in leads, against the real API:
 * revocation and expiry, one redirect, the safe return path, and a lost answer to a
 * renewal (T-SEC-07, OI-08 R2 and R3, S4-4).
 */
import { expect, type Page, test } from '@playwright/test';
import {
  accountMenu,
  addressesOf,
  atPath,
  cookieCount,
  createPerson,
  data,
  heading,
  isApi,
  refreshCookies,
  removeOwnMail,
  signIn,
  statusesOf,
  submitSignIn,
} from './support/app.js';

/** `REFRESH_GRACE_MS` of the server (OI-08), with a margin. */
const AFTER_GRACE_MS = 11_000;

test.beforeAll(() => {
  data({ command: 'reset' });
});
test.afterAll(() => {
  removeOwnMail();
  data({ command: 'reset' });
});

async function sessionEnded(page: Page, returnTo: string) {
  await heading(page, 'Sign in');
  await atPath(page, '/login');
  await expect(page.getByRole('status')).toContainText('Your session ended');
  await expect(page.getByRole('status')).toContainText(`Sign in again to return to ${returnTo}.`);
  await expect(accountMenu(page)).toHaveCount(0);
}

for (const [how, command] of [
  ['revoked', 'revoke-sessions'],
  ['expired', 'expire-sessions'],
] as const) {
  test(`a ${how} session causes one redirect and returns to the intended page`, async ({
    page,
    context,
  }) => {
    const person = createPerson();
    await signIn(page, person);
    await page.goto('/accounts?view=open');
    await heading(page, 'Accounts');
    expect(data({ command, email: person.email })).toMatchObject({ changed: 1 });

    const refreshes = statusesOf(context, '/auth/refresh');
    const addresses = addressesOf(page);
    await page.reload();

    await sessionEnded(page, 'Accounts');
    // No loop: one refused renewal and one redirect, also after waiting.
    await page.waitForTimeout(1500);
    expect(refreshes).toEqual([401]);
    expect(addresses).toEqual(['/accounts', '/login']);

    expect((await submitSignIn(page, person)).status()).toBe(200);
    await heading(page, 'Accounts');
    await atPath(page, '/accounts?view=open');
  });
}

test('a session revoked while a page is open ends it with one redirect', async ({
  page,
  context,
}) => {
  const person = createPerson();
  await page.goto('/login');
  await heading(page, 'Sign in');
  const response = await submitSignIn(page, person);
  const body: unknown = await response.json();
  const employeeId = readEmployeeId(body);
  await page
    .getByRole('complementary', { name: 'Primary' })
    .getByRole('link', { name: 'Customers' })
    .click();
  await heading(page, 'Customers');

  // A second document of the same origin that runs no application: it only sends.
  await context.route('**/e2e-sender', (route) =>
    route.fulfill({ contentType: 'text/html', body: '<title>Sender</title>' }),
  );
  const other = await context.newPage();
  await other.goto('/e2e-sender');
  expect(data({ command: 'revoke-sessions', email: person.email })).toMatchObject({ changed: 1 });
  const refreshes = statusesOf(context, '/auth/refresh');
  const addresses = addressesOf(page);

  // What another tab announces after a sign-in, sent here by the test, three times:
  // the open page renews its token and the real server refuses.
  await other.evaluate((id) => {
    const channel = new BroadcastChannel('bankmanager.session');
    for (let sent = 0; sent < 3; sent += 1) {
      channel.postMessage({ type: 'signed-in', employeeId: id });
    }
    channel.close();
  }, employeeId);

  await sessionEnded(page, 'Customers');
  await page.waitForTimeout(1500);
  expect(addresses).toEqual(['/login']);
  // Three announcements, one renewal, and it was refused.
  expect(refreshes).toEqual([401]);

  expect((await submitSignIn(page, person)).status()).toBe(200);
  await heading(page, 'Customers');
});

function readEmployeeId(body: unknown): string {
  if (typeof body === 'object' && body !== null && 'data' in body) {
    const { data: payload } = body;
    if (typeof payload === 'object' && payload !== null && 'user' in payload) {
      const { user } = payload;
      if (typeof user === 'object' && user !== null && 'id' in user) {
        if (typeof user.id === 'string') return user.id;
      }
    }
  }
  throw new Error('The sign-in answer has no employee.');
}

test('another employee does not inherit a page that they may not open', async ({ page }) => {
  const first = createPerson({ firstName: 'Salma' });
  const second = createPerson({ firstName: 'Rami', permissions: ['customers.view'] });
  await signIn(page, first);
  await page.goto('/employees');
  await heading(page, 'Employees');
  data({ command: 'revoke-sessions', email: first.email });
  await page.reload();
  await sessionEnded(page, 'Employees');

  expect((await submitSignIn(page, second)).status()).toBe(200);

  await heading(page, 'Customers');
  await atPath(page, '/customers');
  await expect(accountMenu(page)).toHaveAttribute('aria-label', /Rami Haddad/);
  await expect(page.getByText('Salma')).toHaveCount(0);
});

/** Puts a return target where the router keeps its navigation state, then signs in. */
async function signInWithReturnTarget(page: Page, returnTo: string) {
  const person = createPerson();
  await page.goto('/login');
  await heading(page, 'Sign in');
  // A reload reads the history state again.
  await page.evaluate((target) => {
    history.replaceState({ usr: { returnTo: target }, key: 'e2e', idx: 0 }, '');
  }, returnTo);
  await page.reload();
  await heading(page, 'Sign in');
  expect((await submitSignIn(page, person)).status()).toBe(200);
}

// The control: the same mechanism does lead to an application page.
test('an application return target is followed', async ({ page }) => {
  await signInWithReturnTarget(page, '/accounts');

  await heading(page, 'Accounts');
  await atPath(page, '/accounts');
});

for (const returnTo of [
  '//outside.example.test/page',
  'https://outside.example.test/page',
  '/\\outside.example.test',
  '/not-a-page',
]) {
  test(`the return target ${returnTo} is ignored`, async ({ page, baseURL }) => {
    await signInWithReturnTarget(page, returnTo);

    await heading(page, 'Overview');
    await atPath(page, '/');
    expect(new URL(page.url()).origin).toBe(baseURL);
  });
}

test('a lost renewal answer signs nobody out falsely, and a late replay ends the session', async ({
  page,
  context,
}) => {
  test.setTimeout(60_000);
  const person = createPerson();
  await signIn(page, person);
  await page.goto('/accounts');
  await heading(page, 'Accounts');
  const held = await refreshCookies(context);
  // Loading the page renewed the token once.
  expect(data({ command: 'sessions', email: person.email })).toMatchObject([{ rotationCount: 1 }]);

  // The server rotates, but the browser never receives the answer or its cookie.
  let rotatedAt = 0;
  const refreshUrl = (url: URL) => isApi(url.href, '/auth/refresh');
  await page.route(refreshUrl, async (route) => {
    const answer = await route.fetch();
    expect(answer.status()).toBe(200);
    rotatedAt = Date.now();
    await context.addCookies(held);
    await route.abort('connectionreset');
  });
  await page.reload();

  await heading(page, 'Your session could not be restored');
  await expect(page.getByLabel('Password', { exact: true })).toHaveCount(0);
  await atPath(page, '/accounts');
  await page.unroute(refreshUrl);

  // Inside the window the old token is a conflict: nothing is issued, nothing revoked.
  const refreshes = statusesOf(context, '/auth/refresh');
  await page.getByRole('button', { name: 'Try again' }).click();
  // A machine too slow for the window gets a 401, which ends the retries.
  await expect.poll(() => refreshes.length === 3 || refreshes.includes(401)).toBe(true);
  // The message tells such a machine apart from a defect.
  expect(
    refreshes,
    `${String(Date.now() - rotatedAt)} ms since the rotation; the grace window is 10 000 ms`,
  ).toEqual([409, 409, 409]);
  await expect(page.getByRole('button', { name: 'Try again' })).not.toHaveAttribute(
    'aria-busy',
    'true',
  );
  await heading(page, 'Your session could not be restored');
  expect(data({ command: 'sessions', email: person.email })).toMatchObject([
    { revoked: false, rotationCount: 2 },
  ]);

  await page.waitForTimeout(Math.max(0, rotatedAt + AFTER_GRACE_MS - Date.now()));
  await page.getByRole('button', { name: 'Try again' }).click();

  await sessionEnded(page, 'Accounts');
  expect(refreshes).toEqual([409, 409, 409, 401]);
  expect(data({ command: 'sessions', email: person.email })).toMatchObject([
    { revoked: true, revokedReason: 'reuse_detected', rotationCount: 2 },
  ]);
  expect(await cookieCount(context)).toBeLessThanOrEqual(1);
});
