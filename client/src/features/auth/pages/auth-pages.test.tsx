/** AUTH-01 to 05 on the real routes and session, against a scripted API. */
import { act, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { StrictMode } from 'react';
import { createMemoryRouter } from 'react-router';
import { RouterProvider } from 'react-router/dom';
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { AppProviders } from '@/app/AppProviders';
import { createQueryClient } from '@/app/query-client';
import { routes } from '@/app/routes';
import {
  createTestSession,
  credentials,
  fakeApi,
  type FakeApi,
  held,
  ok,
  refusal,
} from '@/test/session';
import { SessionProvider } from '../SessionProvider';

const REFRESH = 'POST /auth/refresh';
const LOGIN = 'POST /auth/login';
const FORGOT = 'POST /auth/forgot-password';
const RESET = 'POST /auth/reset-password';

const EMAIL = 'rami.khoury@bank.example';
const PASSWORD = 'synthetic sign-in words';
const NEW_PASSWORD = 'quiet river carries lanterns';
const TOKEN = 'synthetic-link-token';

const HINT =
  'At least 15 characters and at most 72 bytes: about 72 Latin characters, or about 36 Arabic or Hebrew characters. Do not build the password only from the bank name or your email address, or by repeating a short pattern. No symbols or digits are required.';

const visitorApi = () => fakeApi({ [REFRESH]: () => refusal(401, 'UNAUTHENTICATED') });
const offline = () => Promise.reject(new TypeError('offline'));

/** Everything written to the console, to prove that no secret is among it. */
let logged: unknown[][] = [];

beforeAll(async () => {
  // Signing in lands on this lazy route. Its first, cold transform can outlast the one
  // second `findByRole` waits, so it is loaded before the tests start.
  await import('@/features/dashboard/DashboardPage');
  // jsdom lacks it; the Radix checkbox uses it.
  window.ResizeObserver = class {
    observe() {}
    unobserve() {}
    disconnect() {}
  };
  Element.prototype.scrollIntoView = () => {};
});

beforeEach(() => {
  logged = [];
  vi.spyOn(window, 'scrollTo').mockImplementation(() => undefined);
  for (const method of ['error', 'warn', 'log', 'info', 'debug'] as const) {
    vi.spyOn(console, method).mockImplementation((...args: unknown[]) => {
      logged.push(args);
    });
  }
});

afterEach(() => {
  const written = JSON.stringify(logged);
  expect(written).not.toContain(PASSWORD);
  expect(written).not.toContain(NEW_PASSWORD);
  expect(written).not.toContain(TOKEN);
  window.sessionStorage.clear();
  window.localStorage.clear();
});

async function renderAt(path: string, api: FakeApi, title: string) {
  const router = createMemoryRouter(routes, { initialEntries: [path] });
  render(
    <StrictMode>
      <AppProviders queryClient={createQueryClient()}>
        <SessionProvider controller={createTestSession(api)}>
          <RouterProvider router={router} />
        </SessionProvider>
      </AppProviders>
    </StrictMode>,
  );
  await heading(title);
  return router;
}

const heading = (name: string) => screen.findByRole('heading', { level: 1, name });
const field = (label: string) => screen.getByLabelText<HTMLInputElement>(label, { exact: true });
const button = (name: string) => screen.getByRole('button', { name });
const bodyOf = (api: FakeApi, route: string): unknown => {
  const sent = api.sent.find(({ method, path }) => `${method} ${path}` === route);
  return JSON.parse(sent?.body ?? 'null');
};

/** The controls a description or error belongs to, by the ids it is linked with. */
const description = (control: HTMLElement) =>
  (control.getAttribute('aria-describedby') ?? '')
    .split(' ')
    .filter(Boolean)
    .map((id) => document.getElementById(id)?.textContent);

async function fillSignIn() {
  await userEvent.type(field('Email'), EMAIL);
  await userEvent.type(field('Password'), PASSWORD);
}

async function fillNewPassword(first = NEW_PASSWORD, second = first) {
  await userEvent.type(field('New password'), first);
  await userEvent.type(field('Confirm new password'), second);
}

describe('AUTH-01 sign in', () => {
  const open = (api: FakeApi = visitorApi()) => renderAt('/login', api, 'Sign in');

  it('shows the designed form with labelled fields and no notice', async () => {
    await open();

    expect(field('Email')).toHaveAttribute('autocomplete', 'username');
    expect(field('Email')).toHaveAttribute('type', 'email');
    expect(field('Password')).toHaveAttribute('autocomplete', 'current-password');
    expect(field('Password')).toHaveAttribute('type', 'password');
    expect(field('Password')).not.toHaveAttribute('maxlength');
    const remember = screen.getByRole('checkbox', { name: 'Remember Me' });
    expect(remember).not.toBeChecked();
    expect(remember).toHaveAccessibleDescription(
      'Keeps you signed in for up to 7 days. Without it, the session ends when the browser session ends, after 24 hours at most.',
    );
    expect(screen.getByRole('link', { name: 'Forgot your password?' })).toHaveAttribute(
      'href',
      '/forgot-password',
    );
    expect(screen.queryByRole('link', { name: /register|sign up/i })).not.toBeInTheDocument();
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    expect(screen.queryByRole('status')).not.toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 1 })).not.toHaveFocus();
    expect(document.title).toBe('Sign in · BankManager');
  });

  it('links each validation error to its field and sends nothing (T-UI-04)', async () => {
    const api = visitorApi();
    await open(api);

    await userEvent.click(button('Sign in'));

    await waitFor(() => {
      expect(field('Email')).toHaveFocus();
    });
    expect(field('Email')).toHaveAttribute('aria-invalid', 'true');
    expect(description(field('Email'))).toEqual(['Email is required.']);
    expect(field('Password')).toHaveAttribute('aria-invalid', 'true');
    expect(description(field('Password'))).toEqual(['Password is required.']);
    expect(screen.getByRole('alert')).toHaveTextContent('2 fields need attention');
    expect(api.count(LOGIN)).toBe(0);

    await userEvent.type(field('Email'), 'not-an-address');
    expect(description(field('Email'))).toEqual([
      'Enter an email address, such as name@example.com.',
    ]);
  });

  it('applies no password rule at sign-in', async () => {
    const api = visitorApi();
    api.on(LOGIN, () => credentials());
    await open(api);

    await userEvent.type(field('Email'), `  ${EMAIL}  `);
    await userEvent.type(field('Password'), ' x{Enter}');

    await heading('Overview');
    expect(bodyOf(api, LOGIN)).toEqual({ email: EMAIL, password: ' x', rememberMe: false });
  });

  it('sends one request however often it is submitted (T-UI-04)', async () => {
    const answer = held();
    const api = visitorApi();
    api.on(LOGIN, () => answer.promise);
    await open(api);
    await fillSignIn();
    await userEvent.click(screen.getByRole('checkbox', { name: 'Remember Me' }));

    await userEvent.dblClick(button('Sign in'));
    await userEvent.type(field('Password'), '{Enter}');

    const busy = button('Signing in…');
    expect(busy).toHaveAttribute('aria-busy', 'true');
    expect(busy).toHaveAttribute('aria-disabled', 'true');
    await userEvent.click(busy);
    expect(field('Email')).toHaveAttribute('readonly');
    expect(field('Password')).toHaveAttribute('readonly');
    expect(screen.getByRole('checkbox', { name: 'Remember Me' })).toBeDisabled();
    expect(api.count(LOGIN)).toBe(1);
    expect(bodyOf(api, LOGIN)).toEqual({ email: EMAIL, password: PASSWORD, rememberMe: true });

    await act(async () => {
      answer.release(credentials());
      await answer.promise;
    });

    await heading('Overview');
    expect(api.count(LOGIN)).toBe(1);
  });

  it.each([
    [
      'a credential failure',
      () => refusal(401, 'INVALID_CREDENTIALS'),
      'Sign-in failed',
      'The email or password is not correct, or this account cannot sign in.',
    ],
    [
      'an over-long password',
      () => refusal(400, 'VALIDATION_ERROR', [{ field: 'password', message: 'Is not valid.' }]),
      'Sign-in failed',
      'The email or password is not correct, or this account cannot sign in.',
    ],
    [
      'a rate limit',
      () => refusal(429, 'RATE_LIMITED'),
      'Too many attempts',
      'Sign-in is temporarily limited. Wait a while, then try again.',
    ],
    [
      'a server failure',
      () => refusal(503, 'SERVICE_UNAVAILABLE'),
      'Sign-in could not be completed',
      'The server did not respond. Check your connection and try again.',
    ],
    [
      'no response',
      offline,
      'Sign-in could not be completed',
      'The server did not respond. Check your connection and try again.',
    ],
    [
      'an unexpected refusal',
      () => refusal(403, 'CSRF_REJECTED'),
      'Sign-in could not be completed',
      'Something went wrong. Try again.',
    ],
  ])('after %s keeps the email and asks for the password again', async (_, answer, title, text) => {
    const api = visitorApi();
    api.on(LOGIN, answer);
    const router = await open(api);
    await fillSignIn();

    await userEvent.click(button('Sign in'));

    const alert = await screen.findByRole('alert');
    expect(alert).toHaveTextContent(title);
    expect(alert).toHaveTextContent(text);
    await waitFor(() => {
      expect(field('Password')).toHaveFocus();
    });
    expect(field('Password')).toHaveValue('');
    expect(field('Password')).not.toHaveAttribute('readonly');
    expect(field('Password')).not.toHaveAttribute('aria-invalid');
    expect(field('Email')).toHaveValue(EMAIL);
    expect(router.state.location.pathname).toBe('/login');
    expect(api.count(LOGIN)).toBe(1);
    expect(api.count(REFRESH)).toBe(1);
  });

  it('can be submitted again after a failure', async () => {
    const api = visitorApi();
    api.on(LOGIN, offline);
    await open(api);
    await fillSignIn();
    await userEvent.click(button('Sign in'));
    await screen.findByRole('alert');

    api.on(LOGIN, () => credentials());
    await userEvent.type(field('Password'), PASSWORD);
    await userEvent.click(button('Sign in'));

    await heading('Overview');
    expect(api.count(LOGIN)).toBe(2);
  });

  it('shows and hides the password with a named toggle button', async () => {
    await open();
    await userEvent.type(field('Password'), PASSWORD);
    const reveal = button('Show password');
    expect(reveal).toHaveAttribute('aria-pressed', 'false');

    await userEvent.click(reveal);

    expect(reveal).toHaveAttribute('aria-pressed', 'true');
    expect(field('Password')).toHaveAttribute('type', 'text');
    expect(field('Password')).toHaveValue(PASSWORD);

    await userEvent.click(reveal);
    expect(field('Password')).toHaveAttribute('type', 'password');
  });

  it('moves focus to the heading when reached from another authentication page', async () => {
    await open();

    await userEvent.click(screen.getByRole('link', { name: 'Forgot your password?' }));
    expect(await heading('Forgot your password?')).toHaveFocus();

    await userEvent.click(screen.getByRole('link', { name: 'Back to sign in' }));
    expect(await heading('Sign in')).toHaveFocus();
  });
});

describe('AUTH-05 session expired', () => {
  const ended = () => fakeApi({ [REFRESH]: () => refusal(401, 'SESSION_REVOKED') });

  it('names the page to return to', async () => {
    await renderAt('/accounts', ended(), 'Sign in');

    const status = screen.getByRole('status');
    expect(status).toHaveTextContent('Your session ended');
    expect(status).toHaveTextContent('Sign in again to return to Accounts.');
    // Also read with the heading, which takes focus on arrival (AUTH-05).
    expect(screen.getByRole('heading', { level: 1 })).toHaveAccessibleDescription(
      /Your session ended.*return to Accounts/,
    );
  });

  it('says only to sign in again without a page to return to', async () => {
    await renderAt('/login', ended(), 'Sign in');

    expect(screen.getByRole('status')).toHaveTextContent('Sign in again to continue.');
  });

  it('keeps the message while signing in and replaces it with a failure', async () => {
    const answer = held();
    const api = ended();
    api.on(LOGIN, () => answer.promise);
    await renderAt('/accounts', api, 'Sign in');
    await fillSignIn();

    await userEvent.click(button('Sign in'));
    expect(screen.getByText('Your session ended')).toBeInTheDocument();

    await act(async () => {
      answer.release(refusal(401, 'INVALID_CREDENTIALS'));
      await answer.promise;
    });

    expect(await screen.findByRole('alert')).toHaveTextContent('Sign-in failed');
    expect(screen.queryByText('Your session ended')).not.toBeInTheDocument();

    // The next attempt does not bring the old reason for the visit back.
    api.on(LOGIN, () => held().promise);
    await userEvent.type(field('Password'), 'synthetic words');
    await userEvent.click(button('Sign in'));

    expect(await screen.findByRole('button', { name: 'Signing in…' })).toBeInTheDocument();
    expect(screen.queryByText('Your session ended')).not.toBeInTheDocument();
  });
});

describe('AUTH-02 forgot password', () => {
  const open = (api: FakeApi = visitorApi()) =>
    renderAt('/forgot-password', api, 'Forgot your password?');

  it('links the validation error to the field (T-UI-04)', async () => {
    const api = visitorApi();
    await open(api);

    await userEvent.click(button('Send instructions'));

    await waitFor(() => {
      expect(field('Email')).toHaveFocus();
    });
    expect(field('Email')).toHaveAttribute('aria-invalid', 'true');
    expect(description(field('Email'))).toEqual(['Email is required.']);
    expect(api.count(FORGOT)).toBe(0);
    expect(document.title).toBe('Forgot password · BankManager');
  });

  it('sends one request and replaces the form with the neutral confirmation', async () => {
    const answer = held();
    const api = visitorApi();
    api.on(FORGOT, () => answer.promise);
    await open(api);
    await userEvent.type(field('Email'), EMAIL);

    await userEvent.dblClick(button('Send instructions'));
    await userEvent.type(field('Email'), '{Enter}');

    expect(button('Sending…')).toHaveAttribute('aria-busy', 'true');
    expect(field('Email')).toHaveAttribute('readonly');
    expect(api.count(FORGOT)).toBe(1);
    expect(bodyOf(api, FORGOT)).toEqual({ email: EMAIL });

    await act(async () => {
      answer.release(ok({ message: 'If the account exists, instructions have been sent.' }, 202));
      await answer.promise;
    });

    expect(await heading('Check your email')).toHaveFocus();
    expect(screen.getByRole('status')).toHaveTextContent(
      'If the account exists, instructions have been sent.',
    );
    expect(screen.getByText(/wait at least 5 minutes/)).toBeInTheDocument();
    expect(screen.queryByRole('textbox')).not.toBeInTheDocument();
    expect(document.body).not.toHaveTextContent(EMAIL);
    expect(screen.getByRole('link', { name: 'Back to sign in' })).toHaveAttribute('href', '/login');
  });

  it.each([
    [() => refusal(429, 'RATE_LIMITED'), 'Too many requests', 'Wait a while, then try again.'],
    [
      () => refusal(503, 'SERVICE_UNAVAILABLE'),
      'The request could not be completed',
      'The server did not respond. Check your connection and try again.',
    ],
    [
      () => refusal(404, 'ROUTE_NOT_FOUND'),
      'The request could not be completed',
      'Something went wrong. Try again.',
    ],
  ])('keeps the email after a failure: %#', async (answer, title, text) => {
    const api = visitorApi();
    api.on(FORGOT, answer);
    await open(api);
    await userEvent.type(field('Email'), EMAIL);

    await userEvent.click(button('Send instructions'));

    const alert = await screen.findByRole('alert');
    expect(alert).toHaveTextContent(title);
    expect(alert).toHaveTextContent(text);
    expect(field('Email')).toHaveValue(EMAIL);
    expect(button('Send instructions')).not.toHaveAttribute('aria-busy');
    expect(api.count(FORGOT)).toBe(1);
  });
});

describe('AUTH-03 and AUTH-04 new password', () => {
  const open = (api: FakeApi = visitorApi()) =>
    renderAt(`/reset-password#token=${TOKEN}`, api, 'Set a new password');

  it('shows the approved hint, linked to the field, and no claim about common passwords', async () => {
    await open();

    expect(field('New password')).toHaveAccessibleDescription(HINT);
    for (const label of ['New password', 'Confirm new password']) {
      expect(field(label)).toHaveAttribute('type', 'password');
      expect(field(label)).toHaveAttribute('autocomplete', 'new-password');
      expect(field(label)).not.toHaveAttribute('maxlength');
    }
    expect(button('Show new password')).toHaveAttribute('aria-pressed', 'false');
    expect(button('Show confirm new password')).toHaveAttribute('aria-pressed', 'false');
    expect(document.body).not.toHaveTextContent(/common|breach|compromised|leaked/i);
    expect(document.body.innerHTML).not.toContain(TOKEN);
  });

  it('links validation errors to both fields (T-UI-04)', async () => {
    const api = visitorApi();
    await open(api);

    await userEvent.click(button('Save new password'));

    await waitFor(() => {
      expect(field('New password')).toHaveFocus();
    });
    expect(description(field('New password'))).toEqual([HINT, 'New password is required.']);
    expect(description(field('Confirm new password'))).toEqual([
      'Confirm new password is required.',
    ]);
    expect(screen.getByRole('alert')).toHaveTextContent('2 fields need attention');
    expect(api.count(RESET)).toBe(0);
  });

  it.each([
    ['too short', 'fourteen chars', 'Use at least 15 characters.'],
    // 40 characters, 80 bytes.
    [
      'over 72 bytes',
      'مثال'.repeat(10),
      'This password is too long: the limit is 72 bytes, and non-Latin characters use more than one.',
    ],
  ])('refuses a password that is %s before sending it', async (_, password, message) => {
    const api = visitorApi();
    await open(api);
    await fillNewPassword(password, `${password}x`);

    await userEvent.click(button('Save new password'));

    await waitFor(() => {
      expect(field('New password')).toHaveFocus();
    });
    expect(description(field('New password'))).toEqual([HINT, message]);
    // The mismatch is reported at the same time.
    expect(description(field('Confirm new password'))).toEqual(['The two passwords do not match.']);
    expect(api.count(RESET)).toBe(0);
  });

  it('counts characters and bytes after normalization', async () => {
    const api = visitorApi();
    api.on(RESET, () => ok({}));
    await open(api);
    // 24 decomposed letters: 72 bytes as typed, 48 bytes and 24 characters after NFC.
    const decomposed = 'é'.repeat(24);
    await userEvent.click(field('New password'));
    await userEvent.paste(decomposed);
    await userEvent.click(field('Confirm new password'));
    await userEvent.paste(decomposed);

    await userEvent.click(button('Save new password'));

    await heading('Password saved');
    // Sent as typed: the server normalizes.
    expect(bodyOf(api, RESET)).toEqual({ token: TOKEN, newPassword: decomposed });
  });

  it('sends one request, then confirms without signing in', async () => {
    const answer = held();
    const api = visitorApi();
    api.on(RESET, () => answer.promise);
    const router = await open(api);
    await fillNewPassword();

    await userEvent.dblClick(button('Save new password'));
    await userEvent.type(field('Confirm new password'), '{Enter}');

    expect(button('Saving…')).toHaveAttribute('aria-busy', 'true');
    expect(field('New password')).toHaveAttribute('readonly');
    expect(field('Confirm new password')).toHaveAttribute('readonly');
    expect(api.count(RESET)).toBe(1);
    expect(bodyOf(api, RESET)).toEqual({ token: TOKEN, newPassword: NEW_PASSWORD });

    await act(async () => {
      answer.release(ok({}));
      await answer.promise;
    });

    expect(await heading('Password saved')).toHaveFocus();
    expect(
      screen.getByText(
        'Sign in with your new password. You have not been signed in automatically.',
      ),
    ).toBeInTheDocument();
    expect(screen.queryByLabelText('New password')).not.toBeInTheDocument();
    expect(document.body.innerHTML).not.toContain(NEW_PASSWORD);
    expect(api.count(LOGIN)).toBe(0);
    expect(api.count(REFRESH)).toBe(0);
    expect(window.localStorage).toHaveLength(0);
    expect(window.sessionStorage).toHaveLength(0);

    await userEvent.click(screen.getByRole('link', { name: 'Go to sign in' }));
    await heading('Sign in');
    expect(router.state.location.pathname).toBe('/login');
  });

  it("shows the server's refusal at the new password and keeps the values", async () => {
    const message = 'This password repeats a short pattern. Choose a different one.';
    const api = visitorApi();
    api.on(RESET, () =>
      refusal(400, 'PASSWORD_POLICY_VIOLATION', [{ field: 'newPassword', message }]),
    );
    await open(api);
    await fillNewPassword();

    await userEvent.click(button('Save new password'));

    await waitFor(() => {
      expect(field('New password')).toHaveFocus();
    });
    expect(field('New password')).toHaveAttribute('aria-invalid', 'true');
    expect(description(field('New password'))).toEqual([HINT, message]);
    expect(field('New password')).toHaveValue(NEW_PASSWORD);
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });

  it.each([
    [() => refusal(429, 'RATE_LIMITED'), 'Too many attempts', 'Wait a while, then try again.'],
    [
      () => refusal(503, 'SERVICE_UNAVAILABLE'),
      'We could not confirm the new password',
      'The server did not respond. Try again. If the link is then refused, try signing in with the new password.',
    ],
    [
      offline,
      'We could not confirm the new password',
      'The server did not respond. Try again. If the link is then refused, try signing in with the new password.',
    ],
    [
      () => refusal(404, 'ROUTE_NOT_FOUND'),
      'We could not confirm the new password',
      'Something went wrong. Try again. If the link is then refused, try signing in with the new password.',
    ],
  ])('keeps the form after a failure: %#', async (answer, title, text) => {
    const api = visitorApi();
    api.on(RESET, answer);
    await open(api);
    await fillNewPassword();

    await userEvent.click(button('Save new password'));

    const alert = await screen.findByRole('alert');
    expect(alert).toHaveTextContent(title);
    expect(alert).toHaveTextContent(text);
    expect(field('New password')).toHaveValue(NEW_PASSWORD);
    expect(api.count(RESET)).toBe(1);

    // The same link can be tried again.
    api.on(RESET, () => ok({}));
    await userEvent.click(button('Save new password'));
    await heading('Password saved');
  });

  const unusable = async () => {
    expect(await heading('This link cannot be used')).toHaveFocus();
    expect(screen.getByRole('alert')).toHaveTextContent(
      'The link is invalid or has expired. Links work only once.',
    );
    expect(screen.getByRole('link', { name: 'Request a new link' })).toHaveAttribute(
      'href',
      '/forgot-password',
    );
    expect(screen.getByRole('link', { name: 'Back to sign in' })).toHaveAttribute('href', '/login');
    expect(screen.queryByLabelText('New password')).not.toBeInTheDocument();
  };

  it('shows the generic state when the server refuses the link', async () => {
    const api = visitorApi();
    api.on(RESET, () => refusal(400, 'INVALID_OR_EXPIRED_TOKEN'));
    await open(api);
    await fillNewPassword();

    await userEvent.click(button('Save new password'));

    await unusable();
    expect(document.body.innerHTML).not.toContain(TOKEN);
  });

  it.each([
    ['without a token', '/reset-password'],
    ['with a token longer than any issued', `/reset-password#token=${'a'.repeat(257)}`],
  ])('shows the same state %s, without a request', async (_, path) => {
    const api = visitorApi();
    await renderAt(path, api, 'This link cannot be used');

    await unusable();
    expect(api.count(RESET)).toBe(0);
  });

  it('starts again for a second link opened in the same tab', async () => {
    const api = visitorApi();
    api.on(RESET, () => refusal(400, 'INVALID_OR_EXPIRED_TOKEN'));
    const router = await open(api);
    await fillNewPassword();
    await userEvent.click(button('Save new password'));
    await heading('This link cannot be used');

    await act(() => router.navigate('/reset-password#token=second-synthetic-token'));

    await heading('Set a new password');
    expect(field('New password')).toHaveValue('');
  });
});
