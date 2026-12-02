/**
 * Every page of the signed-in application, once: the router renders them, and only
 * these are accepted as a destination after sign-in (S4-4).
 */
import type { PermissionKey } from '@/lib/permissions';
import { NAVIGATION, PROFILE_PATH } from './navigation';
import type { RouteHandle } from './route-handle';

export interface AppPage {
  /** An absolute path pattern. */
  path: string;
  handle: RouteHandle;
}

export interface DetailPage extends AppPage {
  parent: { label: string; to: string };
}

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
  detailPage(
    '/customers/:id',
    'Customer details',
    { label: 'Customers', to: '/customers' },
    'customers.view',
  ),
  detailPage(
    '/accounts/:id',
    'Account details',
    { label: 'Accounts', to: '/accounts' },
    'accounts.view',
  ),
];

export const PROFILE_PAGE: AppPage = {
  path: PROFILE_PATH,
  handle: { title: 'My profile', crumbs: [{ label: 'My profile' }], width: 'form' },
};

export const APP_PAGES: readonly AppPage[] = [...SECTION_PAGES, ...DETAIL_PAGES, PROFILE_PAGE];
