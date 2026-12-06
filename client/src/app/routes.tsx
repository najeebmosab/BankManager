import type { ReactElement } from 'react';
import type { RouteObject } from 'react-router';
import { ForgotPasswordPage } from '@/features/auth/pages/ForgotPasswordPage';
import { ResetPasswordPage } from '@/features/auth/pages/ResetPasswordPage';
import { SignInPage } from '@/features/auth/pages/SignInPage';
import { PublicOnlyRoute } from '@/features/auth/PublicOnlyRoute';
import { RequireSession } from '@/features/auth/RequireSession';
import { ResetTokenBoundary } from '@/features/auth/ResetTokenBoundary';
import { AnonymousNotFoundPage } from '@/features/system/AnonymousNotFoundPage';
import { ForbiddenPage } from '@/features/system/ForbiddenPage';
import { NotFoundPage } from '@/features/system/NotFoundPage';
import { PlaceholderPage } from '@/features/system/PlaceholderPage';
import { RouteErrorPage } from '@/features/system/RouteErrorPage';
import { DETAIL_PAGES, PROFILE_PAGE, RECOVERY_PAGE, SECTION_PAGES } from '@/layouts/app-pages';
import { BareLayout } from '@/layouts/BareLayout';
import type { RouteHandle } from '@/layouts/route-handle';
import { AppShell } from './AppShell';
import { DevShell } from './dev/DevShell';

function page(path: string, element: ReactElement, handle: RouteHandle): RouteObject {
  return path === '/' ? { index: true, element, handle } : { path, element, handle };
}

/**
 * Sections that exist, each loaded with its route so that the first download stays
 * small; the others are placeholders until their stage. The module arrives before the
 * navigation completes, so the page heading is there to receive focus.
 */
const SECTION_MODULES: Readonly<Record<string, () => Promise<Pick<RouteObject, 'Component'>>>> = {
  '/': () =>
    import('@/features/dashboard/DashboardPage').then(({ DashboardPage }) => ({
      Component: DashboardPage,
    })),
  '/customers': () =>
    import('@/features/customers/CustomersPage').then(({ CustomersPage }) => ({
      Component: CustomersPage,
    })),
  '/accounts': () =>
    import('@/features/accounts/AccountsPage').then(({ AccountsPage }) => ({
      Component: AccountsPage,
    })),
  '/employees': () =>
    import('@/features/employees/EmployeesPage').then(({ EmployeesPage }) => ({
      Component: EmployeesPage,
    })),
  '/roles': () =>
    import('@/features/roles/RolesPage').then(({ RolesPage }) => ({ Component: RolesPage })),
  '/transactions': () =>
    import('@/features/transactions/TransactionsPage').then(({ TransactionsPage }) => ({
      Component: TransactionsPage,
    })),
  '/audit-logs': () =>
    import('@/features/audit-logs/AuditLogsPage').then(({ AuditLogsPage }) => ({
      Component: AuditLogsPage,
    })),
  '/settings': () =>
    import('@/features/settings/SettingsPage').then(({ SettingsPage }) => ({
      Component: SettingsPage,
    })),
  '/reports': () =>
    import('@/features/reports/ReportsPage').then(({ ReportsPage }) => ({
      Component: ReportsPage,
    })),
};

/** One page per navigation destination, from the same list as the sidebar. */
const sectionRoutes = SECTION_PAGES.map(({ path, handle }): RouteObject => {
  const lazy = SECTION_MODULES[path];
  if (!lazy) return page(path, <PlaceholderPage key={path} title={handle.title} />, handle);
  // Nothing is shown in the page area for the moment the first load takes.
  const loaded = { lazy, handle, hydrateFallbackElement: <></> };
  return path === '/' ? { index: true, ...loaded } : { path, ...loaded };
});

/** Record pages that exist, loaded with their route like the sections. */
const DETAIL_MODULES: Readonly<Record<string, () => Promise<Pick<RouteObject, 'Component'>>>> = {
  '/customers/:id': () =>
    import('@/features/customers/CustomerProfilePage').then(({ CustomerProfilePage }) => ({
      Component: CustomerProfilePage,
    })),
  '/accounts/:id': () =>
    import('@/features/accounts/AccountDetailsPage').then(({ AccountDetailsPage }) => ({
      Component: AccountDetailsPage,
    })),
  '/transactions/:id': () =>
    import('@/features/transactions/TransactionsPage').then(({ TransactionsPage }) => ({
      Component: TransactionsPage,
    })),
};

const detailRoutes = DETAIL_PAGES.map(({ path, handle, parent }): RouteObject => {
  const lazy = DETAIL_MODULES[path];
  return lazy
    ? { path, lazy, handle, hydrateFallbackElement: <></> }
    : page(path, <PlaceholderPage key={path} title={handle.title} back={parent} />, handle);
});

function systemPage(
  path: string,
  title: string,
  element: ReactElement,
  handle?: Partial<RouteHandle>,
): RouteObject {
  return page(path, element, { title, crumbs: [{ label: title }], ...handle });
}

const signedInShell = (
  <RequireSession anonymous={<AnonymousNotFoundPage />}>
    <AppShell />
  </RequireSession>
);

const bareError = (
  <BareLayout>
    <RouteErrorPage />
  </BareLayout>
);

/** A page for visitors without a session. */
const publicPage = (element: ReactElement) => <PublicOnlyRoute>{element}</PublicOnlyRoute>;

export const routes: RouteObject[] = [
  {
    path: '/',
    // `import.meta.env.DEV` is a build-time constant: production has no preview.
    element: import.meta.env.DEV ? <DevShell>{signedInShell}</DevShell> : signedInShell,
    errorElement: bareError,
    children: [
      {
        // A failing page keeps the shell around its error state.
        errorElement: <RouteErrorPage />,
        children: [
          ...sectionRoutes,
          ...detailRoutes,
          {
            path: RECOVERY_PAGE.path,
            lazy: () =>
              import('@/features/transactions/RecoveryPage').then(({ RecoveryPage }) => ({
                Component: RecoveryPage,
              })),
            handle: RECOVERY_PAGE.handle,
            hydrateFallbackElement: <></>,
          },
          {
            path: PROFILE_PAGE.path,
            lazy: () =>
              import('@/features/profile/ProfilePage').then(({ ProfilePage }) => ({
                Component: ProfilePage,
              })),
            handle: PROFILE_PAGE.handle,
            hydrateFallbackElement: <></>,
          },
          systemPage('403', 'Access denied', <ForbiddenPage />),
          systemPage('*', 'Page not found', <NotFoundPage />, { anonymous: true }),
        ],
      },
    ],
  },
  { path: '/login', element: publicPage(<SignInPage />), errorElement: bareError },
  {
    path: '/forgot-password',
    element: publicPage(<ForgotPasswordPage />),
    errorElement: bareError,
  },
  {
    path: '/reset-password',
    // Public with a token (05, section 3): a link also works where someone is signed in,
    // and the page needs no session.
    element: (
      <ResetTokenBoundary>
        <ResetPasswordPage />
      </ResetTokenBoundary>
    ),
    errorElement: bareError,
  },
  // The component showcase exists only in development; builds drop the import.
  ...(import.meta.env.DEV
    ? ['/showcase', '/showcase/:section'].map((path) => ({
        path,
        lazy: () => import('@/showcase/ShowcasePage'),
        // Nothing is shown for the moment the first load takes.
        hydrateFallbackElement: <></>,
        errorElement: <RouteErrorPage />,
      }))
    : []),
];
