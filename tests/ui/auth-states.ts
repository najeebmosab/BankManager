/**
 * AUTH-01 to 05 and the session restore screens (SYS-LOAD, SYS-503), each reached the
 * way an employee reaches it. The API answers are stubbed in the browser (S4-8); every
 * value is synthetic.
 */
import { expect, type Page, type Route } from '@playwright/test';
import { STUB_USER, stubSession } from './session.js';
import type { UiState } from './states.js';
import { open } from './support.js';

type Answer = (route: Route) => Promise<void>;

const refuse =
  (status: number, code: string): Answer =>
  (route) =>
    route.fulfill({
      status,
      json: {
        success: false,
        error: { code, message: 'Stubbed.', requestId: 'req_00000000-0000-4000-8000-000000000000' },
      },
    });
const succeed: Answer = (route) => route.fulfill({ json: { success: true, data: {} } });
/** The request stays unanswered, so the busy state can be examined. */
const never: Answer = () => Promise.resolve();
const noNetwork: Answer = (route) => route.abort('connectionrefused');

/** A later route takes precedence over the session stub. */
const answer = (page: Page, path: string, handler: Answer) =>
  page.route(`**/api/v1${path}`, handler);

const heading = (page: Page, name: string) =>
  expect(page.getByRole('heading', { level: 1, name })).toBeVisible();
const press = (page: Page, name: string) => page.getByRole('button', { name, exact: true }).click();
const fill = (page: Page, label: string, value: string) =>
  page.getByLabel(label, { exact: true }).fill(value);

async function visit(page: Page, url: string, title: string) {
  await stubSession(page, { signedIn: false });
  await open(page, url);
  await heading(page, title);
}

async function submitSignIn(page: Page, handler: Answer) {
  await fill(page, 'Email', STUB_USER.email);
  await fill(page, 'Password', 'synthetic sign-in words');
  await answer(page, '/auth/login', handler);
  await page.getByRole('main').locator('button[type="submit"]').click();
}

async function signIn(page: Page, handler: Answer) {
  await visit(page, '/login', 'Sign in');
  await submitSignIn(page, handler);
}

/** A session that ended: the refresh is refused as revoked. */
async function expired(page: Page, url: string) {
  await stubSession(page, { signedIn: false });
  await answer(page, '/auth/refresh', refuse(401, 'SESSION_REVOKED'));
  await open(page, url);
  await expect(page.getByText('Your session ended')).toBeVisible();
}

async function forgot(page: Page, handler: Answer) {
  await visit(page, '/forgot-password', 'Forgot your password?');
  await fill(page, 'Email', STUB_USER.email);
  await answer(page, '/auth/forgot-password', handler);
  await press(page, 'Send instructions');
}

const RESET_LINK = '/reset-password#token=synthetic-token';

async function reset(page: Page, handler: Answer, password = 'quiet river carries lanterns') {
  await visit(page, RESET_LINK, 'Set a new password');
  await fill(page, 'New password', password);
  await fill(page, 'Confirm new password', password);
  await answer(page, '/auth/reset-password', handler);
  await press(page, 'Save new password');
}

/** The reset page was left while another employee is signed in. */
async function signedInElsewhere(page: Page) {
  await stubSession(page);
  await open(page, '/reset-password');
  await heading(page, 'This link cannot be used');
  await page.getByRole('link', { name: 'Back to sign in' }).click();
  await heading(page, 'Someone is signed in on this browser');
}

const alerted = (page: Page, text: string) =>
  expect(page.getByRole('alert').filter({ hasText: text })).toBeVisible();

const busy = (page: Page, name: string) =>
  expect(page.getByRole('button', { name })).toHaveAttribute('aria-busy', 'true');

async function restoring(page: Page, handler: Answer, title: string) {
  await stubSession(page);
  await answer(page, '/auth/refresh', handler);
  await open(page, '/', { pastRestore: false });
  await heading(page, title);
}

export const AUTH_STATES: readonly UiState[] = [
  { name: 'auth-sign-in', show: (page) => visit(page, '/login', 'Sign in') },
  {
    name: 'auth-sign-in-form-errors',
    show: async (page) => {
      await visit(page, '/login', 'Sign in');
      await press(page, 'Sign in');
      await alerted(page, '2 fields need attention');
    },
  },
  {
    name: 'auth-sign-in-error',
    show: async (page) => {
      await signIn(page, refuse(401, 'INVALID_CREDENTIALS'));
      await alerted(page, 'Sign-in failed');
      await expect(page.getByLabel('Password', { exact: true })).toBeFocused();
    },
  },
  {
    name: 'auth-sign-in-rate-limited',
    show: async (page) => {
      await signIn(page, refuse(429, 'RATE_LIMITED'));
      await alerted(page, 'Too many attempts');
    },
  },
  {
    name: 'auth-sign-in-unavailable',
    show: async (page) => {
      await signIn(page, refuse(503, 'SERVICE_UNAVAILABLE'));
      await alerted(page, 'Sign-in could not be completed');
    },
  },
  {
    name: 'auth-sign-in-submitting',
    show: async (page) => {
      await signIn(page, never);
      await busy(page, 'Signing in…');
    },
  },
  {
    name: 'auth-signed-out',
    show: async (page) => {
      await open(page, '/');
      await page.locator('button[aria-label$="account menu"]').click();
      await page.getByRole('menuitem', { name: 'Sign out' }).click();
      await expect(page.getByRole('status')).toHaveText('You are signed out');
      await heading(page, 'Sign in');
    },
  },
  { name: 'auth-session-expired', show: (page) => expired(page, '/accounts') },
  { name: 'auth-session-expired-no-return', show: (page) => expired(page, '/login') },
  {
    name: 'auth-session-expired-submitting',
    show: async (page) => {
      await expired(page, '/accounts');
      await submitSignIn(page, never);
      await busy(page, 'Signing in…');
    },
  },
  { name: 'auth-forgot', show: (page) => visit(page, '/forgot-password', 'Forgot your password?') },
  {
    name: 'auth-forgot-submitting',
    show: async (page) => {
      await forgot(page, never);
      await busy(page, 'Sending…');
    },
  },
  {
    name: 'auth-forgot-sent',
    show: async (page) => {
      await forgot(page, succeed);
      await heading(page, 'Check your email');
    },
  },
  {
    name: 'auth-forgot-rate-limited',
    show: async (page) => {
      await forgot(page, refuse(429, 'RATE_LIMITED'));
      await alerted(page, 'Too many requests');
    },
  },
  {
    name: 'auth-forgot-unavailable',
    show: async (page) => {
      await forgot(page, noNetwork);
      await alerted(page, 'The request could not be completed');
    },
  },
  { name: 'auth-reset', show: (page) => visit(page, RESET_LINK, 'Set a new password') },
  {
    name: 'auth-reset-submitting',
    show: async (page) => {
      await reset(page, never);
      await busy(page, 'Saving…');
    },
  },
  {
    name: 'auth-reset-policy-error',
    show: async (page) => {
      await reset(page, (route) =>
        route.fulfill({
          status: 400,
          json: {
            success: false,
            error: {
              code: 'PASSWORD_POLICY_VIOLATION',
              message: 'Stubbed.',
              requestId: 'req_00000000-0000-4000-8000-000000000000',
              details: [
                {
                  field: 'newPassword',
                  message: 'This password repeats a short pattern. Choose a different one.',
                },
              ],
            },
          },
        }),
      );
      await expect(page.getByText('This password repeats a short pattern.')).toBeVisible();
    },
  },
  {
    name: 'auth-reset-byte-limit',
    show: async (page) => {
      await reset(page, never, 'مثال'.repeat(10));
      await expect(page.getByText('the limit is 72 bytes, and non-Latin')).toBeVisible();
    },
  },
  {
    name: 'auth-reset-invalid',
    show: (page) => visit(page, '/reset-password', 'This link cannot be used'),
  },
  {
    name: 'auth-reset-success',
    show: async (page) => {
      await reset(page, succeed);
      await heading(page, 'Password saved');
    },
  },
  {
    name: 'auth-reset-rate-limited',
    show: async (page) => {
      await reset(page, refuse(429, 'RATE_LIMITED'));
      await alerted(page, 'Too many attempts');
    },
  },
  {
    name: 'auth-reset-unavailable',
    show: async (page) => {
      await reset(page, refuse(503, 'SERVICE_UNAVAILABLE'));
      await alerted(page, 'We could not confirm the new password');
    },
  },
  {
    name: 'auth-signed-in-elsewhere',
    show: (page) => signedInElsewhere(page),
  },
  {
    name: 'auth-signed-in-elsewhere-failed',
    show: async (page) => {
      await signedInElsewhere(page);
      await answer(page, '/auth/logout', refuse(503, 'SERVICE_UNAVAILABLE'));
      await press(page, 'Sign out and continue');
      await alerted(page, 'Sign-out could not be confirmed');
    },
  },
  {
    name: 'session-restoring',
    show: (page) => restoring(page, never, 'Restoring your session'),
  },
  {
    name: 'session-restoring-slow',
    show: async (page) => {
      await restoring(page, never, 'Restoring your session');
      await expect(page.getByText('This is taking longer than usual.')).toBeVisible({
        timeout: 10_000,
      });
    },
  },
  {
    name: 'session-unavailable',
    show: (page) =>
      restoring(page, refuse(503, 'SERVICE_UNAVAILABLE'), 'The service is temporarily unavailable'),
  },
  {
    name: 'session-unavailable-retrying',
    show: async (page) => {
      await restoring(
        page,
        refuse(503, 'SERVICE_UNAVAILABLE'),
        'The service is temporarily unavailable',
      );
      await answer(page, '/auth/refresh', never);
      await press(page, 'Try again');
      await busy(page, 'Trying again…');
    },
  },
  {
    name: 'session-restore-failed',
    show: (page) => restoring(page, noNetwork, 'Your session could not be restored'),
  },
];
