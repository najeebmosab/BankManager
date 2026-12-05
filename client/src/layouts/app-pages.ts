/**
 * Every page of the signed-in application, once: the router renders them, and only
 * these are accepted as a destination after sign-in (S4-4).
 */
import type { PermissionKey } from '@/lib/permissions';
import { NAVIGATION, PROFILE_PATH } from './navigation';
import type { RouteHandle, SearchView } from './route-handle';

export interface AppPage {
  /** An absolute path pattern. */
  path: string;
  handle: RouteHandle;
}

export interface DetailPage extends AppPage {
  parent: { label: string; to: string };
}

/** Views of a section reached by a search parameter (the design's breadcrumbs). */
const SECTION_VIEWS: Readonly<Record<string, readonly SearchView[]>> = {
  // A role's details win over the matrix, as on the page (ROL-02 before ROL-03).
  '/roles': [
    { param: 'role', title: 'Role details' },
    { param: 'view', value: 'matrix', title: 'Permission matrix' },
  ],
  // RPT-01 to 04: the report tab is a crumb; the financial report is the default.
  '/reports': [
    { param: 'report', value: 'customers', title: 'Customer statistics', crumb: 'Customers' },
    { param: 'report', value: 'accounts', title: 'Account statistics', crumb: 'Accounts' },
    { param: 'report', value: 'employees', title: 'Employee activity' },
    { param: 'report', title: 'Financial report', crumb: 'Financial', fallback: true },
  ],
};

/** One page per navigation destination, from the same list as the sidebar. */
export const SECTION_PAGES: readonly AppPage[] = NAVIGATION.flatMap((group) => group.items).map(
  ({ label, to, permission }) => ({
    path: to,
    handle: {
      title: label,
      crumbs: [{ label }],
      // Every section is table-heavy except Settings, which is a form.
      width: to === '/settings' ? 'form' : 'wide',
      permission,
      redirectWhenDenied: to === '/',
      ...(SECTION_VIEWS[to] ? { views: SECTION_VIEWS[to] } : {}),
    },
  }),
);

/** A record page keeps its section active and links back to the list. */
function detailPage(
  path: string,
  title: string,
  parent: { label: string; to: string },
  permission: PermissionKey,
): DetailPage {
  return { path, parent, handle: { title, crumbs: [parent, { label: title }], permission } };
}

export const DETAIL_PAGES: readonly DetailPage[] = [
  // S6-05 (b): the generic crumb "Customers / Customer profile" (CUS-02).
  detailPage(
    '/customers/:id',
    'Customer profile',
    { label: 'Customers', to: '/customers' },
    'customers.view',
  ),
  detailPage(
    '/accounts/:id',
    'Account details',
    { label: 'Accounts', to: '/accounts' },
    'accounts.view',
  ),
  // TXN-02 opens over the list (TXN-01) at its own address.
  detailPage(
    '/transactions/:id',
    'Transaction details',
    { label: 'Transactions', to: '/transactions' },
    'transactions.view',
  ),
];

/**
 * TXN-03: authentication only (D-07), so that an operation stays reachable after a role
 * change; each action is gated by its own permission (FD-03). A static segment, so it
 * wins over `/transactions/:id`.
 */
export const RECOVERY_PAGE: AppPage = {
  path: '/transactions/unresolved',
  handle: {
    title: 'Unresolved operation',
    crumbs: [{ label: 'Unresolved operation' }],
    width: 'form',
  },
};

export const PROFILE_PAGE: AppPage = {
  path: PROFILE_PATH,
  handle: { title: 'My profile', crumbs: [{ label: 'My profile' }], width: 'form' },
};

export const APP_PAGES: readonly AppPage[] = [
  ...SECTION_PAGES,
  ...DETAIL_PAGES,
  RECOVERY_PAGE,
  PROFILE_PAGE,
];
