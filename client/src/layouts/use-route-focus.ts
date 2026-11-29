import { type RefObject, useEffect, useRef } from 'react';

/**
 * After navigation to another path, moves focus to the page `h1` (or to `main` when a
 * page has none). Nothing happens on the first page, or when only the search or hash
 * changes. Pass `null` while a redirect is pending. Scrolling is left to the router.
 */
export function useRouteFocus(pathname: string | null, mainRef: RefObject<HTMLElement | null>) {
  const previous = useRef<string | null>(null);

  useEffect(() => {
    if (pathname === null || previous.current === pathname) return;
    const isFirstPage = previous.current === null;
    previous.current = pathname;
    if (isFirstPage) return;
    const main = mainRef.current;
    const heading = main?.querySelector('h1');
    if (heading && !heading.hasAttribute('tabindex')) heading.setAttribute('tabindex', '-1');
    (heading ?? main)?.focus({ preventScroll: true });
  }, [pathname, mainRef]);
}
