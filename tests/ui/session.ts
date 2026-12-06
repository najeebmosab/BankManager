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

/** The list endpoints that the shell pages request on arrival (API-09, 14, 23, 28, 34). */
const LIST_PATHS = new Set(['/customers', '/accounts', '/transactions', '/employees', '/roles']);

/* Stage 09: the answers of an empty bank to API-40 to 46 (plan §2), zero-filled. */

const DAY_MS = 86_400_000;
const zero = () => ({ count: 0, amountMinor: 0 });
const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;

/** Today's business date (Asia/Jerusalem), `YYYY-MM-DD`. */
function businessToday(): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Jerusalem',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(new Date());
}

/** Calendar dates from `from` to `to`, both included. */
function datesBetween(from: string, to: string): string[] {
  const dates: string[] = [];
  for (let at = Date.parse(from); at <= Date.parse(to); at += DAY_MS) {
    dates.push(new Date(at).toISOString().slice(0, 10));
  }
  return dates;
}

const emptyDay = (date: string) => ({
  date,
  deposits: zero(),
  withdrawals: zero(),
  transfers: zero(),
});

/**
 * The envelope fields (`data`, and `pagination` for API-46) of an empty bank; `null`
 * for a query the contract rejects; `undefined` when the path is not a Stage 09 read.
 * The stubbed employee holds every view permission, so every API-40 field is present.
 */
function emptyFigures(path: string, query: URLSearchParams): object | null | undefined {
  const asOf = new Date().toISOString();
  const today = businessToday();
  if (path === '/dashboard/summary') {
    return {
      data: {
        asOf,
        totalBalanceMinor: 0,
        customers: { total: 0, byStatus: { active: 0, suspended: 0, inactive: 0 } },
        activeAccounts: 0,
        today: emptyDay(today),
      },
    };
  }
  if (path === '/dashboard/activity') {
    const days = Number(query.get('days') ?? '30');
    if (![7, 30, 90].includes(days)) return null;
    const from = new Date(Date.parse(today) - (days - 1) * DAY_MS).toISOString().slice(0, 10);
    return { data: datesBetween(from, today).map(emptyDay) };
  }
  if (path === '/dashboard/recent-transactions') return { data: [] };
  if (!path.startsWith('/reports/')) return undefined;

  const from = query.get('from') ?? '';
  const to = query.get('to') ?? '';
  if (!ISO_DATE.test(from) || !ISO_DATE.test(to) || from > to) return null;
  const dates = datesBetween(from, to);
  if (dates.length > 366) return null;
  const period = { from, to };
  switch (path) {
    case '/reports/financial':
      return {
        data: {
          period,
          deposits: zero(),
          withdrawals: zero(),
          netExternalFlowMinor: 0,
          transfers: zero(),
          daily: dates.map(emptyDay),
          currentTotalBalanceMinor: 0,
          asOf,
        },
      };
    case '/reports/customers':
      return {
        data: {
          period,
          currentByStatus: { active: 0, suspended: 0, inactive: 0 },
          newCustomers: { total: 0, daily: dates.map((date) => ({ date, count: 0 })) },
          asOf,
        },
      };
    case '/reports/accounts':
      return {
        data: {
          period,
          currentByTypeAndStatus: {
            current: { active: 0, frozen: 0, closed: 0 },
            savings: { active: 0, frozen: 0, closed: 0 },
          },
          currentBalanceByTypeMinor: { current: 0, savings: 0 },
          opened: 0,
          closed: 0,
          asOf,
        },
      };
    case '/reports/employees': {
      const pageSize = Number(query.get('pageSize') ?? '20');
      return {
        data: [],
        pagination: {
          page: Number(query.get('page') ?? '1'),
          pageSize,
          totalItems: 0,
          totalPages: 0,
        },
      };
    }
    default:
      return undefined;
  }
}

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
    // The shell asks every signed-in employee for an own pending operation (Stage 08,
    // API-52); the stubbed employee has none.
    if (path === '/transactions/operations/pending' && signedIn) {
      return route.fulfill(success({ operation: null }));
    }
    // The bank name (API-48) is read by the shell and by SET-01 (Stage 10).
    if (path === '/settings' && signedIn && route.request().method() === 'GET') {
      return route.fulfill(
        success({
          bankName: 'BankManager',
          currency: 'ILS',
          timezone: 'Asia/Jerusalem',
          updatedBy: null,
          updatedAt: '2026-12-01T08:00:00.000Z',
        }),
      );
    }
    // AUD-01 (Stage 10): two synthetic entries, one without an employee, one redacted.
    if (path === '/audit-logs' && signedIn && route.request().method() === 'GET') {
      const entries = [
        {
          id: '0000000000000000000000a1',
          employee: {
            id: STUB_USER.id,
            employeeNumber: STUB_USER.employeeNumber,
            firstName: STUB_USER.firstName,
            lastName: STUB_USER.lastName,
          },
          action: 'customer.updated',
          entityType: 'Customer',
          entityId: '0000000000000000000000c1',
          changes: { email: '[REDACTED]', firstName: { from: 'Lina', to: 'Leena' } },
          requestId: 'req-synthetic-1',
          createdAt: '2026-12-05T09:30:00.000Z',
        },
        {
          id: '0000000000000000000000a2',
          employee: null,
          action: 'auth.login.failed',
          entityType: 'Employee',
          entityId: null,
          changes: null,
          requestId: 'req-synthetic-2',
          createdAt: '2026-12-05T09:00:00.000Z',
        },
      ];
      return route.fulfill({
        status: 200,
        json: {
          success: true,
          data: entries,
          pagination: { page: 1, pageSize: 20, totalItems: 2, totalPages: 1 },
        },
      });
    }
    // DSH-01 and RPT-01 to 04 (Stage 09) read their figures on arrival: an empty bank.
    if (signedIn && route.request().method() === 'GET') {
      const figures = emptyFigures(path, new URL(route.request().url()).searchParams);
      if (figures !== undefined) {
        return route.fulfill(
          figures === null
            ? failure(400, 'VALIDATION_ERROR')
            : { status: 200, json: { success: true, ...figures } },
        );
      }
    }
    // The list pages of Stages 05 to 08 load their rows on arrival; the stubbed server
    // has none. Any other API route stays unknown.
    if (signedIn && route.request().method() === 'GET' && LIST_PATHS.has(path)) {
      const url = new URL(route.request().url());
      if (path === '/roles' && url.searchParams.get('assignable') === 'true') {
        return route.fulfill(success([]));
      }
      const pageSize = Number(url.searchParams.get('pageSize') ?? '20');
      return route.fulfill({
        status: 200,
        json: {
          success: true,
          data: [],
          pagination: { page: 1, pageSize, totalItems: 0, totalPages: 0 },
        },
      });
    }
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
