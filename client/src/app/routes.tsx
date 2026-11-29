import type { ReactElement } from 'react';
import type { RouteObject } from 'react-router';
import { ForbiddenPage } from '@/features/system/ForbiddenPage';
import { NotFoundPage } from '@/features/system/NotFoundPage';
import { PlaceholderPage } from '@/features/system/PlaceholderPage';
import { RouteErrorPage } from '@/features/system/RouteErrorPage';
import { BareLayout } from '@/layouts/BareLayout';
import { NAVIGATION, PROFILE_PATH } from '@/layouts/navigation';
import type { RouteHandle } from '@/layouts/route-handle';
import type { PermissionKey } from '@/lib/permissions';
import { AppShell } from './AppShell';
import { DevPreviewShell } from './dev/DevPreviewShell';

function page(path: string, element: ReactElement, handle: RouteHandle): RouteObject {
  return path === '/' ? { index: true, element, handle } : { path, element, handle };
}

/** One placeholder per navigation destination, from the same list as the sidebar. */
const sectionRoutes = NAVIGATION.flatMap((group) => group.items).map(({ label, to, permission }) =>
  page(to, <PlaceholderPage key={to} title={label} />, {
    title: label,
    crumbs: [{ label }],
    // Every section is table-heavy except Settings, which is a form.
    width: to === '/settings' ? 'form' : 'wide',
    permission,
    redirectWhenDenied: to === '/',
  }),
);

/** A record page keeps its section active and links back to the list. */
function detailPage(
  path: string,
  title: string,
  parent: { label: string; to: string },
  permission: PermissionKey,
): RouteObject {
  return page(path, <PlaceholderPage key={path} title={title} back={parent} />, {
    title,
    crumbs: [parent, { label: title }],
    permission,
  });
}

function systemPage(path: string, title: string, element: ReactElement): RouteObject {
  return page(path, element, { title, crumbs: [{ label: title }] });
}

export const routes: RouteObject[] = [
  {
    path: '/',
    // `import.meta.env.DEV` is a build-time constant: production keeps only AppShell.
    element: import.meta.env.DEV ? <DevPreviewShell /> : <AppShell />,
    errorElement: (
      <BareLayout>
        <RouteErrorPage />
      </BareLayout>
    ),
    children: [
      {
        // A failing page keeps the shell around its error state.
        errorElement: <RouteErrorPage />,
        children: [
          ...sectionRoutes,
          detailPage(
            'customers/:id',
            'Customer details',
            { label: 'Customers', to: '/customers' },
            'customers.view',
          ),
          detailPage(
            'accounts/:id',
            'Account details',
            { label: 'Accounts', to: '/accounts' },
            'accounts.view',
          ),
          page(
            PROFILE_PATH,
            <PlaceholderPage
              key={PROFILE_PATH}
              title="My profile"
              description="Profile details and password changes will be added in a later stage."
            />,
            { title: 'My profile', crumbs: [{ label: 'My profile' }], width: 'form' },
          ),
          systemPage('403', 'Access denied', <ForbiddenPage />),
          systemPage('*', 'Page not found', <NotFoundPage />),
        ],
      },
    ],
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
