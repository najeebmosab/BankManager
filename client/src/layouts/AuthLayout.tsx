import { type MouseEvent, type ReactNode, useEffect, useRef } from 'react';
import { useLocation } from 'react-router';
import { cn } from '@/lib/utils';
import { Brand } from './Brand';
import { PRODUCT_NAME, SIMULATION_NOTE } from './shell-session';

/**
 * The layout of the public authentication pages (AUTH-01 to 05): from 1024px a brand
 * panel and a centered card, below that the brand line above the card. The panel is
 * decoration and hidden from assistive technology, as in the approved design.
 */
export function AuthLayout({ children }: { children: ReactNode }) {
  const mainRef = useRef<HTMLElement>(null);

  const skipToMain = (event: MouseEvent<HTMLAnchorElement>) => {
    // A real hash navigation would add a history entry that the router treats as a page.
    event.preventDefault();
    mainRef.current?.focus();
  };

  return (
    <div className="grid min-h-dvh grid-cols-[minmax(0,1fr)] lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)]">
      <a
        href="#main"
        onClick={skipToMain}
        className="fixed top-2 left-2 z-(--z-skip-link) -translate-y-[200%] rounded-control bg-surface px-4 py-2 text-primary-text elevation-md focus:translate-y-0"
      >
        Skip to main content
      </a>
      <div
        aria-hidden="true"
        className="hidden items-center justify-end bg-sidebar p-12 text-sidebar-text-active lg:flex"
      >
        <div className="w-full max-w-md">
          <div className="space-y-4">
            <Brand name={PRODUCT_NAME} nameClassName="block text-sidebar-text" />
          </div>
          <p className="mt-12 text-3xl font-semibold tracking-tight">
            Internal banking operations, with every shekel accounted for.
          </p>
          <p className="mt-4 text-sidebar-muted">
            Employee access only. Accounts are created by an administrator.
          </p>
        </div>
      </div>
      <main
        id="main"
        ref={mainRef}
        tabIndex={-1}
        className="flex min-w-0 flex-col items-center justify-center px-4 py-6"
      >
        <div className="mb-6 flex max-w-full items-center gap-3 lg:hidden">
          <Brand name={PRODUCT_NAME} />
        </div>
        <div
          className={cn(
            'flex w-full max-w-(--layout-dialog-sm) animate-enter flex-col gap-4',
            'rounded-card border border-border bg-surface px-5 py-6 elevation-sm xs:p-8',
          )}
        >
          {children}
        </div>
        <p className="mt-8 text-xs text-fg-muted">{SIMULATION_NOTE}</p>
      </main>
    </div>
  );
}

export interface AuthHeadingProps {
  title: string;
  description?: ReactNode;
  /** For a result that replaced a form: its heading takes focus. */
  takeFocus?: boolean;
  /** The id of a notice that is read with the heading when it takes focus. */
  describedBy?: string | undefined;
  className?: string;
}

/**
 * The heading of an authentication card. It takes focus after a navigation inside the
 * application, but not on the first page of a visit.
 */
export function AuthHeading({
  title,
  description,
  takeFocus = false,
  describedBy,
  className,
}: AuthHeadingProps) {
  const headingRef = useRef<HTMLHeadingElement>(null);
  const { key } = useLocation();
  // Decided once, when the heading appears: a later change of the address moves nothing.
  const focusOnArrival = useRef(takeFocus || key !== 'default');

  useEffect(() => {
    if (focusOnArrival.current) headingRef.current?.focus({ preventScroll: true });
  }, []);

  return (
    <div className={cn('flex flex-col gap-2', className)}>
      <h1 ref={headingRef} tabIndex={-1} aria-describedby={describedBy} className="text-xl">
        {title}
      </h1>
      {description ? <p className="text-fg-muted">{description}</p> : null}
    </div>
  );
}
