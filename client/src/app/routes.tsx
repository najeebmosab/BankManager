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
import { DETAIL_PAGES, PROFILE_PAGE, SECTION_PAGES } from '@/layouts/app-pages';
import { BareLayout } from '@/layouts/BareLayout';
import type { RouteHandle } from '@/layouts/route-handle';
import { AppShell } from './AppShell';
import { DevShell } from './dev/DevShell';

function page(path: string, element: ReactElement, handle: RouteHandle): RouteObject {
  return path === '/' ? { index: true, element, handle } : { path, element, handle };
}

/** One placeholder per navigation destination, from the same list as the sidebar. */
const sectionRoutes = SECTION_PAGES.map(({ path, handle }) =>
  page(path, <PlaceholderPage key={path} title={handle.title} />, handle),
);

const detailRoutes = DETAIL_PAGES.map(({ path, handle, parent }) =>
  page(path, <PlaceholderPage key={path} title={handle.title} back={parent} />, handle),
);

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
          page(
            PROFILE_PAGE.path,
            <PlaceholderPage
              key={PROFILE_PAGE.path}
              title={PROFILE_PAGE.handle.title}
              description="Profile details and password changes will be added in a later stage."
            />,
            PROFILE_PAGE.handle,
          ),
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
