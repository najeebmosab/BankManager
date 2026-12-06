/** The routes with a session: gates, redirects, restoration, and cache clearing. */
import { act, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { StrictMode } from 'react';
import { createMemoryRouter } from 'react-router';
import { RouterProvider } from 'react-router/dom';
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { SessionProvider } from '@/features/auth/SessionProvider';
import {
  createTestSession,
  credentials,
  fakeApi,
  type FakeApi,
  fakeBrowser,
  held,
  ok,
  refusal,
  signedInApi,
  syntheticUser,
} from '@/test/session';
import { z } from 'zod';
import { AppProviders } from './AppProviders';
import { createAppSession } from './app-session';
import { createQueryClient } from './query-client';
import { routes } from './routes';

const REFRESH = 'POST /auth/refresh';
const INPUT = { email: 'rami.khoury@bank.example', password: 'synthetic words', rememberMe: false };
const visitorApi = () => fakeApi({ [REFRESH]: () => refusal(401, 'UNAUTHENTICATED') });

function renderApp(path: string, api: FakeApi, browser = fakeBrowser()) {
  const session = createTestSession(api, { tabs: browser.tab() });
  const router = createMemoryRouter(routes, { initialEntries: [path] });
  const visited: string[] = [];
  router.subscribe(({ location }) => {
    if (visited.at(-1) !== location.pathname) visited.push(location.pathname);
  });
  render(
    <StrictMode>
      <AppProviders queryClient={createQueryClient()}>
        <SessionProvider controller={session}>
          <RouterProvider router={router} />
        </SessionProvider>
      </AppProviders>
    </StrictMode>,
  );
  return { session, router, visited };
}

const heading = (name: string) => screen.findByRole('heading', { level: 1, name });
const path = (router: ReturnType<typeof createMemoryRouter>) => router.state.location.pathname;

// Pages that load with their route: a slow first import must not count against a test.
beforeAll(async () => {
  await Promise.all([
    import('@/features/accounts/AccountDetailsPage'),
    import('@/features/dashboard/DashboardPage'),
    import('@/features/reports/ReportsPage'),
  ]);
});

beforeAll(() => {
  // jsdom lacks it; the Radix checkbox of the sign-in form uses it.
  window.ResizeObserver = class {
    observe() {}
    unobserve() {}
    disconnect() {}
  };
});

beforeEach(() => {
  vi.spyOn(window, 'scrollTo').mockImplementation(() => undefined);
});

afterEach(() => {
  vi.useRealTimers();
  window.sessionStorage.clear();
  window.localStorage.clear();
});

describe('restoration', () => {
  it('shows only the restoring state until the identity is known, with one refresh', async () => {
    const refresh = held();
    const api = fakeApi({ [REFRESH]: () => refresh.promise });
    renderApp('/customers', api);

    expect(screen.getByRole('status')).toHaveTextContent('Restoring your session…');
    expect(screen.getByRole('status')).toHaveAttribute('aria-busy', 'true');
    expect(screen.queryByRole('complementary')).not.toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: 'Customers' })).not.toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: 'Sign in' })).not.toBeInTheDocument();
    expect(document.title).toBe('Restoring your session · BankManager');

    await act(async () => {
      refresh.release(credentials());
      await refresh.promise;
    });

    expect(await heading('Customers')).toBeInTheDocument();
    expect(api.count(REFRESH)).toBe(1);
  });

  it('says when it takes longer than usual', async () => {
    vi.useFakeTimers();
    renderApp('/', fakeApi({ [REFRESH]: () => held().promise }));
    expect(screen.queryByText('This is taking longer than usual.')).not.toBeInTheDocument();

    await act(() => vi.advanceTimersByTimeAsync(5000));

    expect(screen.getByText('This is taking longer than usual.')).toBeInTheDocument();
  });

  it.each([
    [503, 'SERVICE_UNAVAILABLE', 'The service is temporarily unavailable'],
    [500, 'INTERNAL_ERROR', 'Your session could not be restored'],
  ])(
    'offers a retry after %i without signing out, and then opens the page',
    async (status, code, title) => {
      vi.spyOn(console, 'error').mockImplementation(() => undefined);
      const api = fakeApi({ [REFRESH]: () => refusal(status, code) });
      const { router } = renderApp('/reports', api);

      const failed = await heading(title);
      expect(failed).toHaveFocus();
      expect(screen.getByRole('alert')).toHaveTextContent(title);
      expect(screen.getByText(/req_00000000/)).toBeInTheDocument();
      expect(screen.getByText(/not a banking system/)).toBeInTheDocument();
      expect(path(router)).toBe('/reports');

      expect(screen.getByRole('status')).toBeEmptyDOMElement();
      await userEvent.click(screen.getByRole('button', { name: 'Try again' }));
      await waitFor(() => {
        expect(screen.getByRole('status')).toHaveTextContent('The retry did not succeed.');
      });

      api.on(REFRESH, () => credentials());
      await userEvent.click(screen.getByRole('button', { name: 'Try again' }));

      expect(await heading('Reports')).toBeInTheDocument();
    },
  );

  it('also holds back the sign-in page while the service cannot be reached', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    renderApp('/login', fakeApi({ [REFRESH]: () => Promise.reject(new TypeError('offline')) }));

    expect(await heading('Your session could not be restored')).toBeInTheDocument();
    expect(screen.getByText('The server cannot be reached. Try again.')).toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: 'Sign in' })).not.toBeInTheDocument();
  });

  it('keeps the access token out of storage, the address, and the page', async () => {
    const { router } = renderApp('/', signedInApi());
    await heading('Overview');

    expect(window.localStorage).toHaveLength(0);
    const kept = Array.from({ length: window.sessionStorage.length }, (_, index) =>
      window.sessionStorage.getItem(window.sessionStorage.key(index) ?? ''),
    );
    expect(kept.join()).not.toContain('access-1');
    expect(JSON.stringify(router.state.location)).not.toContain('access-1');
    expect(document.body.innerHTML).not.toContain('access-1');
  });
});

describe('protected routes', () => {
  it('send a visitor to sign-in once and back to the intended page afterwards', async () => {
    const api = visitorApi();
    api.on('POST /auth/login', () => credentials());
    const { session, router, visited } = renderApp('/customers?page=2', api);

    await heading('Sign in');
    expect(path(router)).toBe('/login');
    expect(router.state.location.search).toBe('');
    expect(screen.queryByText('Your session ended')).not.toBeInTheDocument();

    await act(() => session.signIn(INPUT));

    expect(await heading('Customers')).toBeInTheDocument();
    // Arriving from sign-in moves focus to the page heading.
    await waitFor(() => {
      expect(screen.getByRole('heading', { level: 1, name: 'Customers' })).toHaveFocus();
    });
    expect(router.state.location.search).toBe('?page=2');
    expect(visited).toEqual(['/login', '/customers']);
  });

  it('explain an ended session and name the page to return to', async () => {
    const api = signedInApi();
    api.on('GET /thing', () => refusal(401, 'SESSION_REVOKED'));
    const { session, visited } = renderApp('/accounts/synthetic-record', api);
    // A malformed identifier: the account page shows "not found" and requests nothing.
    await heading('Account not found');
    // The page loads with its route, which reports the arrival; only later moves count.
    visited.splice(0);

    await act(async () => {
      await Promise.allSettled(
        [1, 2].map(() => session.api.request('/thing', { schema: z.unknown() })),
      );
    });

    await heading('Sign in');
    expect(screen.getByRole('status')).toHaveTextContent('Your session ended');
    expect(screen.getByRole('status')).toHaveTextContent(
      'Sign in again to return to Account details.',
    );
    expect(document.body).not.toHaveTextContent('synthetic-record');
    expect(visited).toEqual(['/login']);
    expect(api.count(REFRESH)).toBe(1);
  });

  it('fall back to the first permitted page for another employee', async () => {
    const api = fakeApi({ [REFRESH]: () => refusal(401, 'SESSION_REVOKED') });
    api.on('POST /auth/login', () =>
      credentials('access-2', syntheticUser({ id: 'two', permissions: ['reports.view'] })),
    );
    const { session, router } = renderApp('/settings', api);
    await heading('Sign in');

    await act(() => session.signIn(INPUT));

    expect(await heading('Reports')).toBeInTheDocument();
    expect(path(router)).toBe('/reports');
  });

  it('ignore an unsafe return path in the navigation state', async () => {
    const api = visitorApi();
    api.on('POST /auth/login', () => credentials());
    const { session, router } = renderApp('/login', api);
    await heading('Sign in');
    await act(() =>
      router.navigate('/login', { state: { returnTo: '//attacker.example/customers' } }),
    );

    await act(() => session.signIn(INPUT));

    expect(await heading('Overview')).toBeInTheDocument();
    expect(path(router)).toBe('/');
  });

  it('show not found to a visitor without the shell, linking to sign-in', async () => {
    const { router } = renderApp('/no-such-page', visitorApi());

    await heading('Page not found');
    expect(path(router)).toBe('/no-such-page');
    expect(screen.queryByRole('complementary')).not.toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Go to your home page' })).toHaveAttribute(
      'href',
      '/login',
    );
    expect(document.title).toBe('Page not found · BankManager');
  });

  it('protect the access-denied page', async () => {
    const { router } = renderApp('/403', visitorApi());

    await heading('Sign in');
    expect(path(router)).toBe('/login');
  });
});

describe('permission gates', () => {
  const limited = () => signedInApi(syntheticUser({ permissions: ['customers.view'] }));

  it('refuse a page without its permission and offer only permitted destinations', async () => {
    const api = limited();
    renderApp('/settings', api);

    await heading('You do not have access to this page');
    expect(
      within(screen.getByRole('navigation', { name: 'Main' }))
        .getAllByRole('link')
        .map((link) => link.textContent),
    ).toEqual(['Customers']);
    expect(screen.getByRole('link', { name: 'Go to your home page' })).toHaveAttribute(
      'href',
      '/customers',
    );
    // The refused page requests no data. The shell asks only for the employee's own
    // pending operation (API-52, D-07) and the bank name (API-48), which every employee
    // may read.
    expect(
      api.sent
        .map((r) => r.path)
        .filter((path) => path !== '/transactions/operations/pending' && path !== '/settings'),
    ).toEqual(['/auth/refresh']);
    expect(api.sent.map((r) => r.path)).toContain('/transactions/operations/pending');
  });

  it('send the start page to the first permitted page', async () => {
    const { router } = renderApp('/', limited());

    await heading('Customers');
    expect(path(router)).toBe('/customers');
  });

  it('follow reloaded permissions after a 403 and say so on that page only', async () => {
    const api = signedInApi();
    api.on('GET /thing', () => refusal(403, 'FORBIDDEN'));
    api.on('GET /auth/me', () => ok(syntheticUser({ permissions: ['customers.view'] })));
    const { session, router } = renderApp('/reports', api);
    await heading('Reports');

    await act(async () => {
      await session.api.request('/thing', { schema: z.unknown() }).catch(() => undefined);
    });

    await heading('You do not have access to this page');
    expect(screen.getByText('Your permissions changed')).toBeInTheDocument();

    await userEvent.click(screen.getByRole('link', { name: 'Go to your home page' }));

    await heading('Customers');
    expect(path(router)).toBe('/customers');
    await waitFor(() => {
      expect(screen.queryByText('Your permissions changed')).not.toBeInTheDocument();
    });
  });
});

describe('public-only routes', () => {
  it.each(['/login', '/forgot-password'])(
    'send a signed-in employee from %s to the first permitted page',
    async (address) => {
      const { router } = renderApp(address, signedInApi());

      await heading('Overview');
      expect(path(router)).toBe('/');
      expect(router.state.location.hash).toBe('');
    },
  );

  it.each([
    ['/login', 'Sign in'],
    ['/forgot-password', 'Forgot your password?'],
  ])('show %s to a visitor', async (address, title) => {
    renderApp(address, visitorApi());

    expect(await heading(title)).toBeInTheDocument();
    expect(screen.queryByRole('complementary')).not.toBeInTheDocument();
  });

  it('open a reset link although an employee is signed in, without using the session', async () => {
    const api = signedInApi();
    const { router } = renderApp('/reset-password#token=synthetic-token', api);

    await heading('Set a new password');
    expect(path(router)).toBe('/reset-password');
    expect(router.state.location.hash).toBe('');
    expect(api.sent).toEqual([]);
  });

  it('remove the reset token from the address and ask nothing of the session', async () => {
    const api = fakeApi();
    const { router } = renderApp('/reset-password#token=synthetic-token', api);

    await waitFor(() => {
      expect(router.state.location.hash).toBe('');
    });
    expect(router.state.historyAction).toBe('REPLACE');

    await heading('Set a new password');
    expect(api.sent).toEqual([]);
    // The form, not the unusable-link state: the token was received.
    expect(screen.getByLabelText('New password')).toBeInTheDocument();
    expect(document.title).toBe('Reset password · BankManager');
    expect(document.body.innerHTML).not.toContain('synthetic-token');
    expect(window.localStorage).toHaveLength(0);
    expect(window.sessionStorage).toHaveLength(0);
    expect(api.sent.every((r) => !JSON.stringify(r).includes('synthetic-token'))).toBe(true);
  });

  it.each(['/reset-password', '/reset-password#token='])('find no token at %s', async (address) => {
    const { router } = renderApp(address, visitorApi());

    await heading('This link cannot be used');
    expect(screen.getByRole('alert')).toHaveTextContent(
      'The link is invalid or has expired. Links work only once.',
    );
    expect(screen.queryByLabelText('New password')).not.toBeInTheDocument();
    expect(router.state.location.hash).toBe('');
  });
});

describe('leaving the reset page while a colleague is signed in (R3-13)', () => {
  const NOTICE = 'Someone is signed in on this browser';

  async function leaveBy(link: string) {
    const api = signedInApi();
    const app = renderApp('/reset-password', api);
    await heading('This link cannot be used');
    await userEvent.click(screen.getByRole('link', { name: link }));
    expect(await heading(NOTICE)).toHaveFocus();
    return { ...app, api };
  }

  const leave = () =>
    userEvent.click(screen.getByRole('button', { name: 'Sign out and continue' }));

  it.each([
    ['Back to sign in', '/login', 'Sign in'],
    ['Request a new link', '/forgot-password', 'Forgot your password?'],
  ])(
    'names the session after "%s", then opens the page once signed out',
    async (link, to, title) => {
      const { api, router, visited } = await leaveBy(link);
      expect(screen.getByText(/Rami Khoury is signed in/)).toBeInTheDocument();
      expect(screen.queryByRole('complementary')).not.toBeInTheDocument();
      expect(api.count('POST /auth/logout')).toBe(0);
      expect(visited).not.toContain('/');

      api.on('POST /auth/logout', () => ok({}));
      await leave();

      await heading(title);
      expect(path(router)).toBe(to);
      expect(router.state.location.state).toBeNull();
      expect(api.count('POST /auth/logout')).toBe(1);
    },
  );

  it('lets the next employee sign in and leave the sign-in page as usual', async () => {
    const { api, router } = await leaveBy('Back to sign in');
    api.on('POST /auth/logout', () => ok({}));
    await leave();
    await heading('Sign in');
    api.on('POST /auth/login', () =>
      credentials('access-2', syntheticUser({ id: 'employee-two' })),
    );

    await userEvent.type(screen.getByLabelText('Email'), INPUT.email);
    await userEvent.type(screen.getByLabelText('Password', { exact: true }), INPUT.password);
    await userEvent.click(screen.getByRole('button', { name: 'Sign in' }));

    await heading('Overview');
    expect(path(router)).toBe('/');
  });

  it('keeps the session and says so when sign-out cannot be confirmed', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const { api, router, session } = await leaveBy('Back to sign in');
    api.on('POST /auth/logout', () => refusal(503, 'SERVICE_UNAVAILABLE'));

    await leave();

    expect(await screen.findByRole('alert')).toHaveTextContent('Sign-out could not be confirmed');
    expect(screen.getByRole('heading', { level: 1, name: NOTICE })).toBeInTheDocument();
    expect(session.getState().status).toBe('signed-in');
    expect(path(router)).toBe('/login');
  });

  it('opens the application only when asked', async () => {
    const { api, router } = await leaveBy('Back to sign in');

    await userEvent.click(screen.getByRole('link', { name: 'Go to the application' }));

    expect(await heading('Overview')).toHaveFocus();
    expect(path(router)).toBe('/');
    expect(api.count('POST /auth/logout')).toBe(0);
  });

  it('opens the first permitted page, with focus, without a dashboard permission', async () => {
    const user = syntheticUser({ permissions: ['customers.view'] });
    const api = fakeApi({ [REFRESH]: () => credentials('access-1', user) });
    const { router } = renderApp('/reset-password', api);
    await heading('This link cannot be used');
    await userEvent.click(screen.getByRole('link', { name: 'Back to sign in' }));
    await heading(NOTICE);

    await userEvent.click(screen.getByRole('link', { name: 'Go to the application' }));

    expect(await heading('Customers')).toHaveFocus();
    expect(path(router)).toBe('/customers');
  });

  it('goes straight to the sign-in page for a visitor', async () => {
    const { router } = renderApp('/reset-password', visitorApi());
    await heading('This link cannot be used');

    await userEvent.click(screen.getByRole('link', { name: 'Back to sign in' }));

    await heading('Sign in');
    await waitFor(() => {
      expect(router.state.location.state).toBeNull();
    });
    expect(screen.queryByRole('heading', { name: NOTICE })).not.toBeInTheDocument();
  });
});

describe('the user menu', () => {
  const signOut = async () => {
    await userEvent.click(screen.getByRole('button', { name: /account menu/ }));
    await userEvent.click(await screen.findByRole('menuitem', { name: 'Sign out' }));
  };

  it('signs out and shows the signed-out state, forgetting the page', async () => {
    const api = signedInApi();
    api.on('POST /auth/logout', () => ok({}));
    const { router, visited } = renderApp('/reports', api);
    await heading('Reports');

    await signOut();

    await heading('Sign in');
    expect(screen.getByRole('status')).toHaveTextContent('You are signed out');
    expect(router.state.location.state).toBeNull();
    expect(visited.slice(visited.indexOf('/login'))).toEqual(['/login']);
  });

  it('says that the employee is still signed in when sign-out fails', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const api = signedInApi();
    api.on('POST /auth/logout', () => refusal(503, 'SERVICE_UNAVAILABLE'));
    const { router } = renderApp('/reports', api);
    await heading('Reports');

    await signOut();

    expect(await screen.findAllByText(/You are still signed in/)).not.toHaveLength(0);
    expect(path(router)).toBe('/reports');
  });

  it('shows that sign-out is running and leaves no earlier failure behind', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const api = signedInApi();
    api.on('POST /auth/logout', () => refusal(503, 'SERVICE_UNAVAILABLE'));
    renderApp('/reports', api);
    await heading('Reports');
    await signOut();
    expect(await screen.findAllByText(/You are still signed in/)).not.toHaveLength(0);
    const answer = held();
    api.on('POST /auth/logout', () => answer.promise);

    await signOut();

    expect(screen.getByText('Signing out…')).toBeInTheDocument();
    expect(screen.queryByText(/You are still signed in/)).not.toBeInTheDocument();
    await act(async () => {
      answer.release(ok({}));
      await answer.promise;
    });
    await heading('Sign in');
    expect(screen.queryByText(/You are still signed in/)).not.toBeInTheDocument();
    expect(screen.queryByText('Signing out…')).not.toBeInTheDocument();
  });

  it('reports one failure although sign-out is chosen twice', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const api = signedInApi();
    const answer = held();
    api.on('POST /auth/logout', () => answer.promise);
    renderApp('/reports', api);
    await heading('Reports');
    await signOut();
    await signOut();

    await act(async () => {
      answer.release(refusal(503, 'SERVICE_UNAVAILABLE'));
      await answer.promise;
    });
    await waitFor(() => {
      expect(screen.queryByText('Signing out…')).not.toBeInTheDocument();
    });

    // The close buttons count the messages: a message is also repeated for screen readers.
    expect(screen.getAllByRole('button', { name: 'Dismiss message' })).toHaveLength(1);
  });

  it('reports no failed sign-out once the session has ended anyway', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const api = signedInApi();
    const answer = held();
    api.on('POST /auth/logout', () => answer.promise);
    api.on('GET /thing', () => refusal(401, 'SESSION_REVOKED'));
    const { session } = renderApp('/reports', api);
    await heading('Reports');
    await signOut();
    await signOut();
    expect(api.count('POST /auth/logout')).toBe(1);

    await act(async () => {
      await session.api.request('/thing', { schema: z.unknown() }).catch(() => undefined);
    });
    await heading('Sign in');
    await act(async () => {
      answer.release(refusal(503, 'SERVICE_UNAVAILABLE'));
      await answer.promise;
    });

    expect(screen.queryByText(/You are still signed in/)).not.toBeInTheDocument();
  });

  it('removes the messages of an employee whose session ends', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const api = signedInApi();
    api.on('POST /auth/logout', () => refusal(503, 'SERVICE_UNAVAILABLE'));
    api.on('GET /thing', () => refusal(401, 'SESSION_REVOKED'));
    const { session } = renderApp('/reports', api);
    await heading('Reports');
    await signOut();
    expect(await screen.findAllByText(/You are still signed in/)).not.toHaveLength(0);

    await act(async () => {
      await session.api.request('/thing', { schema: z.unknown() }).catch(() => undefined);
    });

    await heading('Sign in');
    expect(screen.queryByText(/You are still signed in/)).not.toBeInTheDocument();
  });

  it('opens sign-in when the employee signs out on an unknown address', async () => {
    const api = signedInApi();
    api.on('POST /auth/logout', () => ok({}));
    const { router } = renderApp('/no-such-page', api);
    await heading('Page not found');

    await signOut();

    await heading('Sign in');
    expect(path(router)).toBe('/login');
    expect(screen.getByRole('status')).toHaveTextContent('You are signed out');
  });
});

describe('user caches', () => {
  it('are cleared when the session ends and when another employee signs in', async () => {
    const queryClient = createQueryClient();
    const browser = fakeBrowser();
    const api = signedInApi();
    api.on('POST /auth/logout', () => ok({}));
    vi.stubGlobal('fetch', api.fetch);
    const session = createAppSession('/api/v1', queryClient, browser.tab());
    session.start();
    await vi.waitFor(() => {
      expect(session.getState().status).toBe('signed-in');
    });
    const fill = () => {
      queryClient.setQueryData(['records'], 'private');
      queryClient.getMutationCache().build(queryClient, {});
    };
    const sizes = () => [
      queryClient.getQueryCache().getAll().length,
      queryClient.getMutationCache().getAll().length,
    ];
    fill();

    await session.signOut();
    expect(sizes()).toEqual([0, 0]);

    fill();
    api.on('POST /auth/login', () => credentials('access-2', syntheticUser({ id: 'two' })));
    await session.signIn(INPUT);
    expect(sizes()).toEqual([0, 0]);
    session.dispose();
    vi.unstubAllGlobals();
  });
});
