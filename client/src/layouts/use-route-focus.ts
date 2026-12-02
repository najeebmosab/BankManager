import { type RefObject, useEffect, useRef } from 'react';

/**
 * Marks the first page after sign-in, so that the shell moves focus to its heading
 * although no earlier page of the shell was shown.
 */
export const ARRIVED_FROM_SIGN_IN = { arrivedFromSignIn: true } as const;

export function isArrivalFromSignIn(state: unknown): boolean {
  return typeof state === 'object' && state !== null && 'arrivedFromSignIn' in state;
}

/**
 * After navigation to another path, moves focus to the page `h1` (or to `main` when a
 * page has none). Nothing happens on the first page, unless `focusFirstPage` says the
 * visitor arrived there from sign-in, or when only the search or hash changes. Pass `null` while a redirect is pending. Scrolling is left to the router.
 */
export function useRouteFocus(
  pathname: string | null,
  mainRef: RefObject<HTMLElement | null>,
  focusFirstPage = false,
) {
  const previous = useRef<string | null>(null);

  useEffect(() => {
    if (pathname === null || previous.current === pathname) return;
    const isFirstPage = previous.current === null;
    previous.current = pathname;
    if (isFirstPage && !focusFirstPage) return;
    const main = mainRef.current;
    const heading = main?.querySelector('h1');
    if (heading && !heading.hasAttribute('tabindex')) heading.setAttribute('tabindex', '-1');
    (heading ?? main)?.focus({ preventScroll: true });
  }, [pathname, mainRef, focusFirstPage]);
}
