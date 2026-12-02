/**
 * The browser suite runs without an API server (S4-8): the session routes are answered
 * here, in the browser, with synthetic data. The application itself has no bypass.
 * Specifications take `test` from this module; `stubSession` can replace the answer.
 */
import { type BrowserContext, type Page, test as base } from '@playwright/test';

const PERMISSIONS = [
  'dashboard.view',
  'customers.view',
  'accounts.view',
  'transactions.view',
  'employees.view',
  'roles.view',
  'reports.view',
  'auditLogs.view',
  'settings.manage',
];

/** Deliberately not the development fixture, so that a test can tell them apart. */
export const STUB_USER = {
  id: '000000000000000000000001',
  employeeNumber: 'EMP-000001',
  firstName: 'Noor',
  lastName: 'Haddad',
  email: 'noor.haddad@bank.example',
  phone: '+972500000000',
  role: { id: '000000000000000000000002', name: 'System Administrator' },
  permissions: PERMISSIONS,
  lastLoginAt: null,
};

const REQUEST_ID = 'req_00000000-0000-4000-8000-000000000000';

export interface StubOptions {
  /** `false`: no session, as for a first visit. */
  signedIn?: boolean;
}

export async function stubSession(
  target: Page | BrowserContext,
  { signedIn = true }: StubOptions = {},
): Promise<void> {
  const success = (data: unknown) => ({ status: 200, json: { success: true, data } });
  const failure = (status: number, code: string) => ({
    status,
    json: { success: false, error: { code, message: 'Stubbed.', requestId: REQUEST_ID } },
  });

  await target.route('**/api/v1/**', (route) => {
    const path = new URL(route.request().url()).pathname.replace('/api/v1', '');
    if (path === '/auth/refresh') {
      return route.fulfill(
        signedIn
          ? success({ accessToken: 'stub-token', expiresInSeconds: 900, user: STUB_USER })
          : failure(401, 'UNAUTHENTICATED'),
      );
    }
    if (path === '/auth/logout') return route.fulfill(success({}));
    if (path === '/auth/me' && signedIn) return route.fulfill(success(STUB_USER));
    return route.fulfill(failure(404, 'ROUTE_NOT_FOUND'));
  });
}

export const test = base.extend<{ signedInSession: undefined }>({
  signedInSession: [
    async ({ context }, use) => {
      await stubSession(context);
      await use(undefined);
    },
    { auto: true },
  ],
});
