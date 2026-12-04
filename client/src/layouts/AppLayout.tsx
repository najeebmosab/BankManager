import { type MouseEvent, type ReactNode, useId, useLayoutEffect, useRef, useState } from 'react';
import { Navigate, Outlet, ScrollRestoration, useLocation } from 'react-router';
import { useOptionalToast } from '@/hooks/use-toast';
import { cn } from '@/lib/utils';
import { AppHeader } from './AppHeader';
import { AppSidebar } from './AppSidebar';
import { useLandingPath } from './navigation';
import { NavigationDrawer } from './NavigationDrawer';
import { pageVariants } from './page-variants';
import { PageTransition } from './PageTransition';
import { PRODUCT_NAME, type ShellSession, SIMULATION_NOTE } from './shell-session';
import { isArrivalFromSignIn, useRouteFocus } from './use-route-focus';
import { useShellRoute } from './use-shell-route';
import { useSidebarCollapsed } from './use-sidebar-collapsed';
import { UserMenu } from './UserMenu';

export interface AppLayoutProps {
  session: ShellSession;
  /** Shown instead of a page whose permission is not granted. */
  forbidden: ReactNode;
  /** Without it, as in the development preview, the menu item only says so. */
  onSignOut?: (() => void) | undefined;
  /** A condition concerning the whole page; it sits above the page header. */
  banner?: ReactNode;
}

/**
 * The shell of every signed-in page: skip link, sidebar or rail or drawer, header, and
 * the page container. Routes describe themselves with a `RouteHandle`.
 */
export function AppLayout({ session, forbidden, onSignOut, banner }: AppLayoutProps) {
  const location = useLocation();
  const { pathname, key } = location;
  const arrivalState: unknown = location.state;
  const route = useShellRoute();
  const landing = useLandingPath();
  const toast = useOptionalToast();
  const [collapsed, toggleCollapsed] = useSidebarCollapsed();
  const mainRef = useRef<HTMLElement>(null);
  const drawerId = useId();

  // The drawer belongs to the location it was opened on: any navigation closes it.
  const [drawerKey, setDrawerKey] = useState<string | null>(null);
  if (drawerKey !== null && drawerKey !== key) setDrawerKey(null);
  const drawerOpen = drawerKey === key;

  const currentPath = useRef(pathname);
  const drawerPath = useRef(pathname);
  useLayoutEffect(() => {
    currentPath.current = pathname;
  }, [pathname]);

  // A layout effect, so an error page (a passive effect) can still set its own title.
  useLayoutEffect(() => {
    document.title = `${route.title} · ${PRODUCT_NAME}`;
  }, [route.title, key]);

  useRouteFocus(
    route.access === 'redirect' ? null : pathname,
    mainRef,
    isArrivalFromSignIn(arrivalState),
  );

  const skipToMain = (event: MouseEvent<HTMLAnchorElement>) => {
    // A real hash navigation would add a history entry that the router treats as a page.
    event.preventDefault();
    mainRef.current?.focus();
  };

  return (
    <div
      className={cn(
        'grid min-h-dvh grid-cols-[minmax(0,1fr)]',
        'md:grid-cols-[var(--layout-sidebar-collapsed)_minmax(0,1fr)]',
        'lg:transition-[grid-template-columns] lg:duration-(--duration-sidebar) lg:ease-standard',
        !collapsed && 'lg:grid-cols-[var(--layout-sidebar-expanded)_minmax(0,1fr)]',
      )}
    >
      <a
        href="#main"
        onClick={skipToMain}
        className="fixed top-2 left-2 z-(--z-skip-link) -translate-y-[200%] rounded-control bg-surface px-4 py-2 text-primary-text elevation-md focus:translate-y-0"
      >
        Skip to main content
      </a>
      <AppSidebar bankName={session.bankName} collapsed={collapsed} onToggle={toggleCollapsed} />
      <div className="flex min-w-0 flex-col bg-canvas">
        <AppHeader
          bankName={session.bankName}
          crumbs={route.crumbs}
          drawerOpen={drawerOpen}
          drawerId={drawerId}
          onOpenDrawer={() => {
            drawerPath.current = pathname;
            setDrawerKey(key);
          }}
        >
          <UserMenu
            user={session}
            onSignOut={
              onSignOut ??
              (() => {
                toast?.toast({ tone: 'info', message: 'Sign-out is not available yet.' });
              })
            }
          />
        </AppHeader>
        <main
          id="main"
          ref={mainRef}
          tabIndex={-1}
          className="flex-1 px-4 pt-4 pb-8 md:px-6 md:pt-6 md:pb-10 lg:px-8 lg:pt-8 lg:pb-12"
        >
          <div className={pageVariants({ width: route.width })}>
            {banner ? (
              // Empty when every banner is hidden; several banners stack.
              <div className="mb-4 flex flex-col gap-3 empty:hidden md:mb-6">{banner}</div>
            ) : null}
            <PageTransition key={pathname} className="space-y-4 md:space-y-6">
              {route.access === 'redirect' ? <Navigate to={landing} replace /> : null}
              {route.access === 'denied' ? forbidden : null}
              {route.access === 'granted' ? <Outlet /> : null}
            </PageTransition>
            <p className="mt-8 text-xs text-fg-muted">{SIMULATION_NOTE}</p>
          </div>
        </main>
      </div>
      <NavigationDrawer
        id={drawerId}
        open={drawerOpen}
        bankName={session.bankName}
        onClose={() => {
          setDrawerKey(null);
        }}
        shouldRestoreFocus={() => currentPath.current === drawerPath.current}
      />
      {/* New pages start at the top; Back and Forward restore the earlier position. */}
      <ScrollRestoration />
    </div>
  );
}
