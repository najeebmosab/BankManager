import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createMemoryRouter } from 'react-router';
import { RouterProvider } from 'react-router/dom';
import type { ReactNode } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { ToastProvider } from '@/components/ui/toast';
import { PERMISSION_KEYS, type PermissionKey } from '@/lib/permissions';
import ApplicationShellSection from '@/showcase/sections/51-application-shell';
import PageHeaderSection from '@/showcase/sections/50-page-header';
import { AppLayout } from './AppLayout';
import { Breadcrumbs } from './Breadcrumbs';
import { landingPath, NAVIGATION, visibleNavigation } from './navigation';
import { PageHeader } from './PageHeader';
import { PageTransition } from './PageTransition';

function renderInRouter(element: ReactNode) {
  const router = createMemoryRouter([{ path: '*', element }]);
  render(<RouterProvider router={router} />);
}

const granted = (...keys: PermissionKey[]) => {
  const set = new Set(keys);
  return (key: PermissionKey) => set.has(key);
};

describe('navigation rules', () => {
  it('lists every navigation permission among the permission keys', () => {
    const keys = NAVIGATION.flatMap((group) => group.items.map((item) => item.permission));

    expect(keys).toHaveLength(9);
    expect(PERMISSION_KEYS).toEqual(expect.arrayContaining(keys));
  });

  it('drops items without permission and then empty groups', () => {
    const groups = visibleNavigation(granted('accounts.view', 'auditLogs.view'));

    expect(groups.map((group) => group.label)).toEqual(['Workspace', 'System']);
    expect(groups.flatMap((group) => group.items.map((item) => item.label))).toEqual([
      'Accounts',
      'Audit Logs',
    ]);
  });

  it('shows nothing when nothing is granted', () => {
    expect(visibleNavigation(granted())).toEqual([]);
  });

  it('lands on the first permitted item, otherwise the profile', () => {
    expect(landingPath(granted('settings.manage', 'dashboard.view'))).toBe('/');
    expect(landingPath(granted('settings.manage', 'employees.view'))).toBe('/employees');
    expect(landingPath(granted('customers.create'))).toBe('/profile');
  });
});

describe('PageHeader', () => {
  it('has a focusable level-1 heading, badges, subtitle, actions, and a back link', () => {
    renderInRouter(
      <PageHeader
        title="Record"
        subtitle="About it"
        badges={<span>Active</span>}
        actions={<button type="button">Edit</button>}
        back={{ to: '/records', label: 'Records' }}
      />,
    );

    expect(screen.getByRole('heading', { level: 1, name: 'Record' })).toHaveAttribute(
      'tabindex',
      '-1',
    );
    expect(screen.getByRole('link', { name: 'Records' })).toHaveAttribute('href', '/records');
    expect(screen.getByText('Active')).toBeInTheDocument();
    expect(screen.getByText('About it')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Edit' })).toBeInTheDocument();
  });

  it('shows only the title when nothing else is given', () => {
    renderInRouter(<PageHeader title="Record" />);

    expect(screen.queryByRole('link')).not.toBeInTheDocument();
    expect(screen.queryByRole('button')).not.toBeInTheDocument();
  });
});

describe('Breadcrumbs', () => {
  it('links earlier entries and marks the last one as the current page', () => {
    renderInRouter(
      <Breadcrumbs
        items={[
          { label: 'Records', to: '/records' },
          { label: 'Record', to: '/records/1' },
        ]}
      />,
    );
    const nav = screen.getByRole('navigation', { name: 'Breadcrumb' });

    expect(within(nav).getAllByRole('link')).toHaveLength(1);
    expect(within(nav).getByText('Record')).toHaveAttribute('aria-current', 'page');
  });

  it('renders nothing without entries', () => {
    renderInRouter(<Breadcrumbs items={[]} />);

    expect(screen.queryByRole('navigation')).not.toBeInTheDocument();
  });
});

describe('PageTransition', () => {
  it('leaves no transform behind once the page has appeared', async () => {
    render(
      <PageTransition>
        <p>Content</p>
      </PageTransition>,
    );
    const wrapper = screen.getByText('Content').parentElement;

    await waitFor(() => {
      expect(wrapper).toHaveStyle({ opacity: '1' });
    });
    expect(wrapper?.style.transform).toBe('none');
  });
});

describe('AppLayout', () => {
  it('denies by default and explains the sign-out placeholder', async () => {
    const router = createMemoryRouter([
      {
        path: '/',
        element: (
          <AppLayout
            session={{
              firstName: 'sample',
              lastName: 'person',
              email: 'sample.person@bank.example',
              roleName: 'Example role',
              bankName: 'Example bank',
            }}
            forbidden={<h1>Refused</h1>}
          />
        ),
        children: [
          {
            index: true,
            element: <h1>Protected</h1>,
            handle: { title: 'Protected', crumbs: [], permission: 'reports.view' },
          },
        ],
      },
    ]);
    vi.spyOn(window, 'scrollTo').mockImplementation(() => undefined);
    render(
      <ToastProvider>
        <RouterProvider router={router} />
      </ToastProvider>,
    );

    expect(screen.getByRole('heading', { name: 'Refused' })).toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: 'Protected' })).not.toBeInTheDocument();
    expect(screen.getByText('SP')).toHaveAttribute('aria-hidden', 'true');

    await userEvent.click(screen.getByRole('button', { name: /account menu/ }));
    await userEvent.click(await screen.findByRole('menuitem', { name: 'Sign out' }));

    expect(await screen.findAllByText('Sign-out is not available yet.')).not.toHaveLength(0);
    expect(router.state.location.pathname).toBe('/');
  });
});

describe('shell showcase sections', () => {
  it('render the page header variants', () => {
    renderInRouter(<PageHeaderSection />);

    expect(screen.getByRole('heading', { name: 'Example records' })).toBeInTheDocument();
  });

  it('open the drawer example and offer the shell previews', async () => {
    renderInRouter(<ApplicationShellSection />);

    expect(screen.getByRole('link', { name: 'Refused page (403)' })).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Open navigation drawer' }));

    expect(await screen.findByRole('dialog', { name: 'Navigation' })).toBeInTheDocument();
  });
});
