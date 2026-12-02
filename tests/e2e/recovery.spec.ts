/**
 * Forgot password, reset, and activation through the file mail outbox, against the real
 * API (T-SEC-19; API-06 and 07; AUTH-02 to 04).
 */
import { type Browser, expect, type Page, test } from '@playwright/test';
import {
  accountMenu,
  atPath,
  cookieCount,
  createPerson,
  data,
  fillSecret,
  heading,
  isApi,
  mailTo,
  nextMail,
  openLink,
  removeOwnMail,
  signIn,
  submitSignIn,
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

const SENT = 'If the account exists, instructions have been sent.';

async function askForLink(page: Page, email: string) {
  await page.goto('/forgot-password');
  await heading(page, 'Forgot your password?');
  await page.getByLabel('Email', { exact: true }).fill(email);
  await page.getByRole('button', { name: 'Send instructions' }).click();
  await heading(page, 'Check your email');
  // Announced as a status (AUTH-02): a confirmation is not an alert.
  await expect(page.getByRole('status')).toHaveText(SENT);
}

async function saveNewPassword(page: Page, password: string) {
  await fillSecret(page.getByLabel('New password', { exact: true }), password);
  await fillSecret(page.getByLabel('Confirm new password', { exact: true }), password);
  const answered = page.waitForResponse((response) =>
    isApi(response.url(), '/auth/reset-password'),
  );
  await page.getByRole('button', { name: 'Save new password' }).click();
  return answered;
}

/** Whether the address still holds a fragment; asked without naming the address. */
const expectCleanAddress = (page: Page) =>
  expect.poll(() => page.url().includes('#') || page.url().includes('token')).toBe(false);

/** A new browser context: another device of the same person. */
async function otherDevice(browser: Browser, baseURL: string | undefined) {
  return browser.newContext(baseURL ? { baseURL } : {});
}

test('a mailed link sets a new password, ends every session, and works once', async ({
  page,
  context,
  browser,
  baseURL,
}) => {
  const person = createPerson();
  const newPassword = syntheticPassword();
  const device = await otherDevice(browser, baseURL);
  try {
    const signedInElsewhere = await device.newPage();
    await signIn(signedInElsewhere, person, { rememberMe: true });
    await signedInElsewhere.goto('/accounts');
    await heading(signedInElsewhere, 'Accounts');

    await askForLink(page, person.email);
    const mail = await nextMail(person.email);
    expect(mail.purpose).toBe('password_reset');
    expect(mail.link.startsWith(`${baseURL ?? ''}/reset-password#token=`)).toBe(true);
    const token = mail.link.slice(mail.link.indexOf('=') + 1);

    const sentAddresses: boolean[] = [];
    page.on('request', (request) => {
      sentAddresses.push(
        request.url().includes(token) || (request.headers()['referer'] ?? '').includes(token),
      );
    });
    await openLink(page, mail.link);
    await heading(page, 'Set a new password');
    await expectCleanAddress(page);

    // A refusal of the server's policy keeps the link usable.
    const refused = await saveNewPassword(page, 'abcabcabcabcabcabcabc');
    expect(refused.status()).toBe(400);
    await expect(page.getByText('This password repeats a short pattern.')).toBeVisible();

    const saved = await saveNewPassword(page, newPassword);
    expect(saved.status()).toBe(200);
    await heading(page, 'Password saved');
    expect(await cookieCount(context)).toBe(0);
    expect(sentAddresses.length).toBeGreaterThan(0);
    expect(sentAddresses.includes(true)).toBe(false);
    expect(
      await page.evaluate(
        (value) => JSON.stringify([localStorage, sessionStorage, history.state]).includes(value),
        token,
      ),
    ).toBe(false);

    expect(data({ command: 'sessions', email: person.email })).toMatchObject([
      { revoked: true, revokedReason: 'password_reset' },
    ]);
    await signedInElsewhere.reload();
    await heading(signedInElsewhere, 'Sign in');
    await expect(signedInElsewhere.getByRole('status')).toContainText(
      'Sign in again to return to Accounts.',
    );
    await expect(accountMenu(signedInElsewhere)).toHaveCount(0);

    await page.getByRole('link', { name: 'Go to sign in' }).click();
    await heading(page, 'Sign in');
    expect((await submitSignIn(page, person)).status()).toBe(401);
    await expect(page.getByRole('alert')).toContainText('Sign-in failed');
    expect((await submitSignIn(page, { ...person, password: newPassword })).status()).toBe(200);
    await expect(accountMenu(page)).toBeVisible();

    // The same link a second time, by somebody without a session.
    const stranger = await signedInElsewhere.context().newPage();
    await openLink(stranger, mail.link);
    await heading(stranger, 'Set a new password');
    await expectCleanAddress(stranger);
    const reused = await saveNewPassword(stranger, syntheticPassword());
    expect(reused.status()).toBe(400);
    await heading(stranger, 'This link cannot be used');
    await expect(stranger.getByLabel('New password', { exact: true })).toHaveCount(0);

    expect(data({ command: 'account', email: person.email })).toMatchObject({
      hasLink: false,
      audits: [
        'auth.login.succeeded',
        'auth.password.reset_requested',
        'auth.password.reset',
        'auth.login.failed',
        'auth.login.succeeded',
      ],
    });
  } finally {
    await device.close();
  }
});

test('an activation on a colleague’s browser opens no session of theirs unasked', async ({
  page,
  context,
}) => {
  const colleague = createPerson({ firstName: 'Dana' });
  const newcomer = createPerson({ state: 'pending', firstName: 'Omar' });
  const password = syntheticPassword();
  await askForLink(page, newcomer.email);
  const mail = await nextMail(newcomer.email);
  await signIn(page, colleague);

  const tab = await context.newPage();
  await openLink(tab, mail.link);
  await heading(tab, 'Set a new password');
  expect((await saveNewPassword(tab, password)).status()).toBe(200);
  await heading(tab, 'Password saved');

  await tab.getByRole('link', { name: 'Go to sign in' }).click();
  await heading(tab, 'Someone is signed in on this browser');
  await expect(tab.getByText('Dana')).toBeVisible();
  await expect(accountMenu(tab)).toHaveCount(0);

  await tab.getByRole('button', { name: 'Sign out and continue' }).click();
  await heading(tab, 'Sign in');
  // The colleague's other tab leaves too.
  await heading(page, 'Sign in');
  expect(data({ command: 'sessions', email: colleague.email })).toMatchObject([{ revoked: true }]);

  expect((await submitSignIn(tab, { ...newcomer, password })).status()).toBe(200);
  await expect(accountMenu(tab)).toHaveAccessibleName(/Omar/);
});

test('an unknown address gets the same answer and no message', async ({ page }) => {
  const known = createPerson();
  const unknown = unknownEmail();

  await askForLink(page, unknown);
  await askForLink(page, known.email);

  await nextMail(known.email);
  expect(mailTo(unknown)).toHaveLength(0);
});

test('T-SEC-19 activation: no sign-in before it, expiry, reissue, and single use', async ({
  page,
  context,
}) => {
  const person = createPerson({ state: 'pending', firstName: 'Lina' });

  await page.goto('/login');
  await heading(page, 'Sign in');
  expect((await submitSignIn(page, person)).status()).toBe(401);
  await expect(page.getByRole('alert')).toContainText('Sign-in failed');

  await askForLink(page, person.email);
  const first = await nextMail(person.email);
  expect(first.purpose).toBe('activation');

  // Within the cooldown nothing new is issued; the answer looks the same.
  await askForLink(page, person.email);
  const control = createPerson();
  await askForLink(page, control.email);
  await nextMail(control.email);
  expect(mailTo(person.email)).toHaveLength(1);

  expect(data({ command: 'expire-link', email: person.email })).toMatchObject({ changed: 1 });
  await openLink(page, first.link);
  await heading(page, 'Set a new password');
  expect((await saveNewPassword(page, person.password)).status()).toBe(400);
  await heading(page, 'This link cannot be used');
  expect(data({ command: 'account', email: person.email })).toMatchObject({ activated: false });

  await page.getByRole('link', { name: 'Request a new link' }).click();
  await heading(page, 'Forgot your password?');
  await askForLink(page, person.email);
  const second = await nextMail(person.email, 2);
  expect(second.purpose).toBe('activation');
  expect(second.link !== first.link).toBe(true);

  await openLink(page, second.link);
  await heading(page, 'Set a new password');
  await expectCleanAddress(page);
  expect((await saveNewPassword(page, person.password)).status()).toBe(200);
  await heading(page, 'Password saved');
  // Activation signs nobody in.
  expect(await cookieCount(context)).toBe(0);
  expect(data({ command: 'sessions', email: person.email })).toEqual([]);
  expect(data({ command: 'account', email: person.email })).toMatchObject({
    activated: true,
    hasLink: false,
  });

  await page.goto('/accounts');
  await heading(page, 'Sign in');
  expect((await submitSignIn(page, person)).status()).toBe(200);
  await heading(page, 'Accounts');
  await atPath(page, '/accounts');
  await expect(accountMenu(page)).toHaveAttribute('aria-label', /Lina Haddad/);

  const stranger = await context.browser()?.newContext();
  if (!stranger) throw new Error('There is no browser.');
  try {
    const reuse = await stranger.newPage();
    await openLink(reuse, second.link);
    await heading(reuse, 'Set a new password');
    expect((await saveNewPassword(reuse, syntheticPassword())).status()).toBe(400);
    await heading(reuse, 'This link cannot be used');
  } finally {
    await stranger.close();
  }
});
