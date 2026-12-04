/**
 * Test doubles for the administration pages: the real application routes, session, and
 * transport, with a scripted API matched by method and path. All data is synthetic.
 */
import { render, screen, within } from '@testing-library/react';
import { createMemoryRouter, parsePath } from 'react-router';
import { RouterProvider } from 'react-router/dom';
import { vi } from 'vitest';
import { AppProviders } from '@/app/AppProviders';
import { createQueryClient } from '@/app/query-client';
import { routes } from '@/app/routes';
import { SessionProvider } from '@/features/auth/SessionProvider';
import { PERMISSION_KEYS, type PermissionKey } from '@/lib/permissions';
import { createTestSession, credentials, fakeApi, ok, syntheticUser } from '@/test/session';

/** A 24-character hexadecimal identifier. */
export const id = (n: number) => n.toString(16).padStart(24, '0');

export const SELF_ID = id(1);

export interface ScriptedRequest {
  method: string;
  path: string;
  query: URLSearchParams;
  body: unknown;
  /** As sent, including Authorization and Idempotency-Key. */
  headers: Headers;
}

type Handler = (request: ScriptedRequest) => Response | Promise<Response>;

export function employeeDto(n: number, overrides: Record<string, unknown> = {}) {
  return {
    id: id(n),
    employeeNumber: `EMP-${String(n).padStart(6, '0')}`,
    firstName: `First${String(n)}`,
    lastName: `Sample${String(n)}`,
    email: `employee${String(n)}@bank.example`,
    phone: '+972500000000',
    role: { id: id(100), name: 'Teller' },
    status: 'active',
    activationPending: false,
    lastLoginAt: null,
    createdAt: '2026-11-01T09:00:00.000Z',
    updatedAt: '2026-11-01T09:00:00.000Z',
    allowedActions: ['update', 'changeStatus', 'assignRole'],
    ...overrides,
  };
}

export function roleDto(n: number, overrides: Record<string, unknown> = {}) {
  return {
    id: id(n),
    name: `Role ${String(n)}`,
    description: 'A synthetic role.',
    permissionKeys: ['customers.view', 'accounts.view'],
    isSystemRole: false,
    assignedEmployeeCount: 0,
    createdAt: '2026-11-01T09:00:00.000Z',
    updatedAt: '2026-11-01T09:00:00.000Z',
    allowedActions: ['update', 'delete'],
    ...overrides,
  };
}

const MODULES: Record<string, string> = {
  customers: 'Customers',
  accounts: 'Accounts',
  transactions: 'Transactions',
  employees: 'Employees',
  roles: 'Roles',
};

/** The 26 permissions of API-35, in catalogue order. */
export const CATALOG = PERMISSION_KEYS.map((key) => {
  const [area = '', action = ''] = key.split('.');
  return {
    key,
    name: `${area} ${action}`,
    module: MODULES[area] ?? 'System',
    description: `Allows ${action} on ${area}.`,
  };
});

/** A list page; `pagination` overrides the single-page default. */
export const list = (
  data: readonly unknown[],
  pagination: { page: number; pageSize: number; totalItems: number; totalPages: number } = {
    page: 1,
    pageSize: 20,
    totalItems: data.length,
    totalPages: 1,
  },
) => new Response(JSON.stringify({ success: true, data, pagination }), { status: 200 });

/**
 * A signed-in session holding `permissions`, and an API answering `METHOD /path`
 * regardless of the query string. Unscripted calls answer 404 ROUTE_NOT_FOUND.
 */
export function adminApi(
  permissions: readonly PermissionKey[] = PERMISSION_KEYS,
  handlers: Record<string, Handler> = {},
) {
  const user = syntheticUser({ id: SELF_ID, permissions });
  const base = fakeApi({ 'POST /auth/refresh': () => credentials('access-1', user) });
  const scripted = new Map(Object.entries(handlers));
  const requests: ScriptedRequest[] = [];

  const fetchImpl: typeof fetch = async (input, init) => {
    if (typeof input !== 'string') throw new Error('The transport sends string addresses.');
    const url = new URL(input, 'http://client.test');
    const method = init?.method ?? 'GET';
    const path = url.pathname.replace('/api/v1', '');
    const handler = scripted.get(`${method} ${path}`);
    if (!handler) return base.fetch(input, init);
    const body: unknown = typeof init?.body === 'string' ? JSON.parse(init.body) : undefined;
    const request = {
      method,
      path,
      query: url.searchParams,
      body,
      headers: new Headers(init?.headers),
    };
    requests.push(request);
    return handler(request);
  };

  return {
    api: { ...base, fetch: fetchImpl },
    requests,
    on(route: string, handler: Handler) {
      scripted.set(route, handler);
    },
    /** Requests of one route, in order. */
    sent: (route: string) => requests.filter(({ method, path }) => `${method} ${path}` === route),
  };
}

export type AdminApi = ReturnType<typeof adminApi>;

/** `state` is the history entry's state, for example the employee a dialog shows. */
export function renderAdmin(path: string, admin: AdminApi, state?: unknown) {
  const entry = state === undefined ? path : { ...parsePath(path), state };
  const router = createMemoryRouter(routes, { initialEntries: [entry] });
  render(
    <AppProviders queryClient={createQueryClient()}>
      <SessionProvider controller={createTestSession(admin.api)}>
        <RouterProvider router={router} />
      </SessionProvider>
    </AppProviders>,
  );
  return router;
}

/**
 * The pages load with their routes. Loading them once before the tests keeps a slow
 * first import out of the time a test waits for the page.
 */
export async function preloadPages(): Promise<void> {
  await Promise.all([
    import('@/features/employees/EmployeesPage'),
    import('@/features/roles/RolesPage'),
  ]);
}

/** Radix measures elements; jsdom has no layout. */
export function stubLayout() {
  vi.stubGlobal(
    'ResizeObserver',
    class {
      observe = vi.fn();
      unobserve = vi.fn();
      disconnect = vi.fn();
    },
  );
  vi.spyOn(window, 'scrollTo').mockImplementation(() => undefined);
}

/** The desktop table, not the record list that holds the same rows. */
export const table = (name: string) => screen.getByRole('table', { name });

export const rowOf = (tableName: string, text: string) => {
  const row = within(table(tableName))
    .getAllByRole('row')
    .find((candidate) => candidate.textContent.includes(text));
  if (!row) throw new Error(`No row contains ${text}.`);
  return row;
};

/** A response that never arrives: the state while a request is pending. */
export const pending = (): Promise<Response> => new Promise<Response>(() => undefined);

export { ok };
