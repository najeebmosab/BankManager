import type { PermissionKey } from '@/lib/permissions';

export interface Crumb {
  label: string;
  /** Omitted for the current page, which is never a link. */
  to?: string;
}

/** A view of a page chosen by a search parameter, with its own title and crumb. */
export interface SearchView {
  param: string;
  /** Omitted: any value of the parameter selects the view. */
  value?: string;
  title: string;
  /** The crumb's label, when it is shorter than the title ("Reports / Customers"). */
  crumb?: string;
  /** Also chosen when no other view matches, for the page's default view. */
  fallback?: boolean;
}

export type PageWidth = 'default' | 'wide' | 'form';

/** What the shell needs to know about a route; set as the route `handle`. */
export interface RouteHandle {
  /** Used for `document.title`. */
  title: string;
  crumbs: readonly Crumb[];
  /**
   * Views under this page, the first match winning as on the page itself: the page
   * becomes a crumb linking back to it (ROL-02, ROL-03).
   */
  views?: readonly SearchView[];
  /** `wide` for table-heavy pages, `form` for single-column form pages. */
  width?: PageWidth;
  /** Without it the page is replaced by the 403 presentation. */
  permission?: PermissionKey;
  /** The start page sends a person without its permission to their landing page. */
  redirectWhenDenied?: boolean;
  /** Also shown to a visitor who is not signed in, without the shell (not found). */
  anonymous?: boolean;
}

export function isRouteHandle(value: unknown): value is RouteHandle {
  return (
    typeof value === 'object' &&
    value !== null &&
    'title' in value &&
    typeof value.title === 'string' &&
    'crumbs' in value &&
    Array.isArray(value.crumbs)
  );
}
