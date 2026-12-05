import { useLocation, useMatches } from 'react-router';
import { useCan } from '@/lib/permissions';
import { type Crumb, isRouteHandle, type PageWidth } from './route-handle';
import { PRODUCT_NAME } from './shell-session';

export interface ShellRoute {
  title: string;
  crumbs: readonly Crumb[];
  width: PageWidth;
  access: 'granted' | 'denied' | 'redirect';
}

const DENIED_TITLE = 'Access denied';

/** Reads the deepest route handle and applies the permission presentation rule. */
export function useShellRoute(): ShellRoute {
  const can = useCan();
  const { pathname, search } = useLocation();
  const handle = useMatches()
    .map((match) => match.handle)
    .findLast(isRouteHandle);

  if (!handle) return { title: PRODUCT_NAME, crumbs: [], width: 'default', access: 'granted' };

  // Presentation only: hiding a page here protects nothing. The server decides.
  if (handle.permission && !can(handle.permission)) {
    return {
      title: DENIED_TITLE,
      crumbs: [{ label: DENIED_TITLE }],
      width: 'default',
      access: handle.redirectWhenDenied ? 'redirect' : 'denied',
    };
  }

  const query = new URLSearchParams(search);
  const view =
    handle.views?.find(({ param, value }) =>
      value === undefined ? query.has(param) : query.get(param) === value,
    ) ?? handle.views?.find(({ fallback }) => fallback === true);
  if (view) {
    return {
      title: view.title,
      crumbs: [{ label: handle.title, to: pathname }, { label: view.crumb ?? view.title }],
      width: handle.width ?? 'default',
      access: 'granted',
    };
  }

  return {
    title: handle.title,
    crumbs: handle.crumbs,
    width: handle.width ?? 'default',
    access: 'granted',
  };
}
