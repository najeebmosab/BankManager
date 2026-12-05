import { act, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createMemoryRouter, type RouteObject } from 'react-router';
import { RouterProvider } from 'react-router/dom';
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { SessionProvider } from '@/features/auth/SessionProvider';
import { SIDEBAR_STORAGE_KEY } from '@/layouts/use-sidebar-collapsed';
import { createTestSession, signedInApi } from '@/test/session';
import { AppProviders } from './AppProviders';
import { createQueryClient } from './query-client';
import { routes } from './routes';

/** Signed in as the synthetic employee holding every permission. */
function renderAt(path: string, definitions: RouteObject[] = routes) {
  const router = createMemoryRouter(definitions, { initialEntries: [path] });
  render(
    <AppProviders queryClient={createQueryClient()}>
      <SessionProvider controller={createTestSession(signedInApi())}>
        <RouterProvider router={router} />
      </SessionProvider>
    </AppProviders>,
  );
  return router;
}

const mainNavigation = () =>
  within(screen.getByRole('complementary', { name: 'Primary' })).getByRole('navigation', {
    name: 'Main',
  });

const linkNames = (container: HTMLElement) =>
  within(container)
    .getAllByRole('link')
    .map((link) => link.textContent);

const heading = (name: string) => screen.findByRole('heading', { level: 1, name });

// Pages that load with their route: a slow first import must not count against a test.
beforeAll(async () => {
  await Promise.all([
    import('@/features/employees/EmployeesPage'),
    import('@/features/roles/RolesPage'),
    import('@/features/accounts/AccountsPage'),
    import('@/features/accounts/AccountDetailsPage'),
    import('@/features/dashboard/DashboardPage'),
    import('@/features/reports/ReportsPage'),
  ]);
});

beforeEach(() => {
  // jsdom does not implement scrolling.
  vi.spyOn(window, 'scrollTo').mockImplementation(() => undefined);
});

afterEach(() => {
  window.sessionStorage.clear();
  vi.unstubAllEnvs();
});

describe('application routes', () => {
  it('shows the Overview in the shell without moving focus', async () => {
    renderAt('/');

    expect(await heading('Overview')).not.toHaveFocus();
    expect(document.body).toHaveFocus();
    expect(document.title).toBe('Overview · BankManager');
    expect(screen.queryByRole('heading', { name: 'Not available yet' })).not.toBeInTheDocument();
    expect(screen.getByRole('main')).toHaveAttribute('id', 'main');
    expect(screen.getByText(/not a banking system/)).toBeInTheDocument();
  });

  it('lists every destination in its group and marks the current one', async () => {
    renderAt('/customers');
    await heading('Customers');
    const nav = mainNavigation();

    expect(linkNames(nav)).toEqual([
      'Overview',
      'Customers',
      'Accounts',
      'Transactions',
      'Employees',
      'Roles & Permissions',
      'Reports',
      'Audit Logs',
      'Settings',
    ]);
    expect(within(nav).getByRole('list', { name: 'Administration' })).toBeInTheDocument();
    expect(within(nav).getByRole('link', { name: 'Customers' })).toHaveAttribute(
      'aria-current',
      'page',
    );
    expect(within(nav).getByRole('link', { name: 'Overview' })).not.toHaveAttribute('aria-current');
  });

  it.each([
    ['/audit-logs', 'Audit Logs'],
    ['/settings', 'Settings'],
    ['/profile', 'My profile'],
  ])('shows the placeholder page at %s', async (path, title) => {
    renderAt(path);

    expect(await heading(title)).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Not available yet' })).toBeInTheDocument();
    expect(document.title).toBe(`${title} · BankManager`);
  });

  it.each([
    ['/employees', 'Employees'],
    ['/roles', 'Roles & Permissions'],
    ['/accounts', 'Accounts'],
    ['/transactions', 'Transactions'],
  ])('shows the implemented page at %s instead of a placeholder', async (path, title) => {
    renderAt(path);

    expect(await heading(title)).toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: 'Not available yet' })).not.toBeInTheDocument();
    expect(document.title).toBe(`${title} · BankManager`);
  });

  it('shows the reports page with the report as a breadcrumb', async () => {
    renderAt('/reports?report=customers');

    expect(await heading('Reports')).toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: 'Not available yet' })).not.toBeInTheDocument();
    expect(document.title).toBe('Customer statistics · BankManager');
    const crumbs = screen.getByRole('navigation', { name: 'Breadcrumb' });
    expect(within(crumbs).getByRole('link', { name: 'Reports' })).toHaveAttribute(
      'href',
      '/reports',
    );
    expect(crumbs).toHaveTextContent('Customers');
  });

  it('keeps the section active on a detail page, with breadcrumbs and a back link', async () => {
    // A well-formed identifier the synthetic API does not know: the page keeps its header.
    renderAt('/accounts/0000000000000000000000a1');
    await heading('Account');

    expect(within(mainNavigation()).getByRole('link', { name: 'Accounts' })).toHaveAttribute(
      'aria-current',
      'page',
    );
    const crumbs = screen.getByRole('navigation', { name: 'Breadcrumb' });
    expect(within(crumbs).getByRole('link', { name: 'Accounts' })).toHaveAttribute(
      'href',
      '/accounts',
    );
    expect(within(crumbs).getByText('Account details')).toHaveAttribute('aria-current', 'page');
    expect(
      within(screen.getByRole('main')).getByRole('link', { name: 'Accounts' }),
    ).toHaveAttribute('href', '/accounts');
    expect(document.body).not.toHaveTextContent('0000000000000000000000a1');
  });

  it('moves focus to the heading and updates the title after navigation', async () => {
    const router = renderAt('/');
    await heading('Overview');

    await userEvent.click(within(mainNavigation()).getByRole('link', { name: 'Reports' }));

    const reports = await heading('Reports');
    await waitFor(() => {
      expect(reports).toHaveFocus();
    });
    // The financial report is the default view (D9-10): "Reports / Financial".
    expect(document.title).toBe('Financial report · BankManager');
    expect(router.state.location.pathname).toBe('/reports');
  });

  it('leaves focus alone when only the search parameters change', async () => {
    const router = renderAt('/customers');
    await heading('Customers');
    const link = within(mainNavigation()).getByRole('link', { name: 'Customers' });
    link.focus();

    await router.navigate('/customers?page=2');

    await waitFor(() => {
      expect(router.state.location.search).toBe('?page=2');
    });
    expect(link).toHaveFocus();
  });

  it('puts the skip link first and moves focus to main without navigating', async () => {
    const router = renderAt('/customers');
    await heading('Customers');

    await userEvent.tab();
    const skip = screen.getByRole('link', { name: 'Skip to main content' });
    expect(skip).toHaveFocus();
    await userEvent.keyboard('{Enter}');

    expect(screen.getByRole('main')).toHaveFocus();
    expect(router.state.location.hash).toBe('');
  });

  it('collapses the sidebar and remembers the choice for the tab session', async () => {
    renderAt('/');
    const toggle = await screen.findByRole('button', { name: 'Collapse sidebar' });

    await userEvent.click(toggle);

    expect(screen.getByRole('button', { name: 'Expand sidebar' })).toHaveAttribute(
      'aria-expanded',
      'false',
    );
    expect(screen.getByRole('button', { name: 'Expand sidebar' })).toHaveFocus();
    expect(window.sessionStorage.getItem(SIDEBAR_STORAGE_KEY)).toBe('collapsed');
    // The names stay available to assistive technology in the rail.
    expect(within(mainNavigation()).getByRole('link', { name: 'Settings' })).toBeInTheDocument();
  });

  it('starts collapsed when the tab session says so', async () => {
    window.sessionStorage.setItem(SIDEBAR_STORAGE_KEY, 'collapsed');
    renderAt('/');

    expect(await screen.findByRole('button', { name: 'Expand sidebar' })).toBeInTheDocument();
  });

  it('works when session storage is blocked', async () => {
    const blocked = () => {
      throw new Error('blocked');
    };
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(blocked);
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(blocked);
    renderAt('/');

    await userEvent.click(await screen.findByRole('button', { name: 'Collapse sidebar' }));

    expect(screen.getByRole('button', { name: 'Expand sidebar' })).toBeInTheDocument();
  });
});

describe('navigation drawer', () => {
  const openDrawer = async () => {
    const menu = screen.getByRole('button', { name: 'Open navigation' });
    await userEvent.click(menu);
    return { menu, drawer: await screen.findByRole('dialog', { name: 'Navigation' }) };
  };

  it('opens on the close button and returns focus to the menu button on Escape', async () => {
    renderAt('/');
    await heading('Overview');
    const { menu, drawer } = await openDrawer();

    expect(menu).toHaveAttribute('aria-expanded', 'true');
    expect(menu).toHaveAttribute('aria-controls', drawer.id);
    expect(drawer).toHaveAttribute('data-surface', 'dark');
    expect(within(drawer).getByRole('button', { name: 'Close navigation' })).toHaveFocus();
    expect(within(drawer).getAllByRole('link')).toHaveLength(9);

    await userEvent.keyboard('{Escape}');

    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    await waitFor(() => {
      expect(menu).toHaveFocus();
    });
    expect(menu).toHaveAttribute('aria-expanded', 'false');
  });

  it('closes on navigation and leaves focus on the new heading', async () => {
    renderAt('/');
    await heading('Overview');
    const { menu, drawer } = await openDrawer();

    await userEvent.click(within(drawer).getByRole('link', { name: 'Employees' }));

    const title = await heading('Employees');
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    // Radix returns focus on a later task; it must not take it back from the heading.
    await new Promise((resolve) => setTimeout(resolve, 20));
    expect(title).toHaveFocus();
    expect(menu).not.toHaveFocus();
  });

  it('closes and returns focus when the current page is chosen again', async () => {
    renderAt('/employees');
    await heading('Employees');
    const { menu, drawer } = await openDrawer();

    await userEvent.click(within(drawer).getByRole('link', { name: 'Employees' }));

    await waitFor(() => {
      expect(menu).toHaveFocus();
    });
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('closes when the viewport grows to the full sidebar', async () => {
    const listeners = new Set<(event: { matches: boolean }) => void>();
    vi.stubGlobal('matchMedia', (media: string) => ({
      media,
      matches: false,
      addEventListener: (_: string, listener: (event: { matches: boolean }) => void) => {
        if (media === '(min-width: 64rem)') listeners.add(listener);
      },
      removeEventListener: (_: string, listener: (event: { matches: boolean }) => void) => {
        listeners.delete(listener);
      },
      addListener: () => undefined,
      removeListener: () => undefined,
    }));
    renderAt('/');
    await heading('Overview');
    await openDrawer();

    act(() => {
      listeners.forEach((listener) => {
        listener({ matches: true });
      });
    });

    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    vi.unstubAllGlobals();
  });
});

describe('user menu', () => {
  const openMenu = async () => {
    const trigger = screen.getByRole('button', {
      name: 'RK, Rami Khoury System Administrator, account menu',
    });
    trigger.focus();
    await userEvent.keyboard('{Enter}');
    return { trigger, menu: await screen.findByRole('menu') };
  };

  it('shows the identity and exactly the three approved items', async () => {
    renderAt('/');
    await heading('Overview');
    const { menu } = await openMenu();

    expect(menu).toHaveTextContent('rami.khoury@bank.example');
    expect(
      within(menu)
        .getAllByRole('menuitem')
        .map((item) => item.textContent),
    ).toEqual(['My profile', 'Change password', 'Sign out']);
    expect(within(menu).getByRole('menuitem', { name: 'My profile' })).toHaveFocus();
  });

  it('opens the profile and leaves focus on its heading', async () => {
    renderAt('/');
    await heading('Overview');
    await openMenu();

    await userEvent.keyboard('{Enter}');

    const title = await heading('My profile');
    await new Promise((resolve) => setTimeout(resolve, 20));
    expect(title).toHaveFocus();
  });

  it('returns focus to the trigger on Escape', async () => {
    renderAt('/');
    await heading('Overview');
    const { trigger } = await openMenu();

    await userEvent.keyboard('{Escape}');

    await waitFor(() => {
      expect(trigger).toHaveFocus();
    });
  });
});

describe('system pages', () => {
  it('shows the not-found page inside the shell and links to the landing page', async () => {
    renderAt('/does-not-exist');

    expect(await heading('Page not found')).toBeInTheDocument();
    expect(document.title).toBe('Page not found · BankManager');
    expect(document.body).not.toHaveTextContent('does-not-exist');
    expect(screen.getByRole('complementary', { name: 'Primary' })).toBeInTheDocument();

    await userEvent.click(screen.getByRole('link', { name: 'Go to your home page' }));

    expect(await heading('Overview')).toHaveFocus();
  });

  it('shows the access-denied page at /403', async () => {
    renderAt('/403');

    expect(await heading('You do not have access to this page')).toBeInTheDocument();
    expect(document.title).toBe('Access denied · BankManager');
  });

  it('shows 403 in place of a page without its permission', async () => {
    const router = renderAt('/settings?permissions=customers.view,accounts.view');

    expect(await heading('You do not have access to this page')).toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: 'Settings' })).not.toBeInTheDocument();
    expect(router.state.location.pathname).toBe('/settings');
    expect(document.title).toBe('Access denied · BankManager');
    expect(linkNames(mainNavigation())).toEqual(['Customers', 'Accounts']);
    expect(screen.queryByRole('list', { name: 'System' })).not.toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Go to your home page' })).toHaveAttribute(
      'href',
      '/customers',
    );
  });

  it('redirects the root to the first permitted page and keeps the preview', async () => {
    const router = renderAt('/?permissions=reports.view');

    expect(await heading('Reports')).not.toHaveFocus();
    expect(router.state.location.pathname).toBe('/reports');
    expect(linkNames(mainNavigation())).toEqual(['Reports']);
  });

  it('lands on the profile when nothing is permitted', async () => {
    const router = renderAt('/?permissions=');

    expect(await heading('My profile')).toBeInTheDocument();
    expect(router.state.location.pathname).toBe('/profile');
    expect(within(mainNavigation()).queryAllByRole('link')).toEqual([]);
  });

  describe('a page that fails to render', () => {
    const Broken = (): never => {
      throw new Error('internal-detail');
    };

    beforeEach(() => {
      // React and the router report the caught error; keep the test output clean.
      vi.spyOn(console, 'error').mockImplementation(() => undefined);
      vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    });

    it('keeps the shell around a safe error state', async () => {
      // The real tree, with only the pages replaced by one that fails.
      const [root] = routes;
      const boundary = root?.children?.[0];
      if (!root || root.index || !boundary || boundary.index) throw new Error('Unexpected tree.');
      renderAt('/', [
        {
          ...root,
          children: [{ ...boundary, children: [{ index: true, element: <Broken /> }] }],
        },
      ]);

      const title = await heading('Something went wrong');
      expect(title).toHaveFocus();
      expect(screen.getByRole('alert')).toHaveTextContent('The page could not be displayed.');
      expect(screen.getByRole('button', { name: 'Try again' })).toBeInTheDocument();
      expect(screen.getByRole('complementary', { name: 'Primary' })).toBeInTheDocument();
      expect(document.title).toBe('Something went wrong · BankManager');
      expect(document.body).not.toHaveTextContent('internal-detail');
    });

    it('shows the bare error page when the shell itself fails', async () => {
      const [root] = routes;
      if (!root || root.index) throw new Error('The root route is missing.');
      renderAt('/', [{ ...root, element: <Broken /> }]);

      expect(await heading('Something went wrong')).toBeInTheDocument();
      expect(screen.queryByRole('complementary')).not.toBeInTheDocument();
      expect(document.body).not.toHaveTextContent('internal-detail');
    });
  });
});

describe('development-only routes', () => {
  const paths = (definitions: RouteObject[]) => definitions.map((route) => route.path);

  const PRODUCTION_PATHS = ['/', '/login', '/forgot-password', '/reset-password'];

  it('include the showcase in development', () => {
    expect(paths(routes)).toEqual([...PRODUCTION_PATHS, '/showcase', '/showcase/:section']);
  });

  it('leave out the showcase and the permission preview otherwise', async () => {
    vi.stubEnv('DEV', false);
    vi.resetModules();
    const production = await import('./routes');
    // The reloaded modules have their own contexts, so the providers are reloaded too.
    const { SessionProvider: Provider } = await import('@/features/auth/SessionProvider');
    const { AppProviders: Providers } = await import('./AppProviders');
    const { createQueryClient: createClient } = await import('./query-client');

    expect(paths(production.routes)).toEqual(PRODUCTION_PATHS);
    const router = createMemoryRouter(production.routes, {
      initialEntries: ['/settings?permissions='],
    });
    render(
      <Providers queryClient={createClient()}>
        <Provider controller={createTestSession(signedInApi())}>
          <RouterProvider router={router} />
        </Provider>
      </Providers>,
    );
    expect(await heading('Settings')).toBeInTheDocument();
  });
});
