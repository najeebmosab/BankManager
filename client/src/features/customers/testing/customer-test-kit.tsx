/**
 * Test doubles for the customer pages: the real application routes, session, and
 * transport, with a scripted API (the administration test kit). All data is synthetic.
 */
import type { QueryClient } from '@tanstack/react-query';
import { fireEvent, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createMemoryRouter } from 'react-router';
import { RouterProvider } from 'react-router/dom';
import { AppProviders } from '@/app/AppProviders';
import { createQueryClient } from '@/app/query-client';
import { routes } from '@/app/routes';
import { RequireSession } from '@/features/auth/RequireSession';
import { SessionProvider } from '@/features/auth/SessionProvider';
import { type AdminApi, id } from '@/features/employees/testing/admin-test-kit';
import { PermissionContext, type PermissionKey } from '@/lib/permissions';
import { createTestSession } from '@/test/session';
import { AddCustomerHarness } from './AddCustomerHarness';

export {
  adminApi,
  id,
  list,
  pending,
  stubLayout,
} from '@/features/employees/testing/admin-test-kit';

/** A synthetic customer, detail form. National IDs are synthetic nine-digit values. */
export function customerDetailDto(n: number, overrides: Record<string, unknown> = {}) {
  return {
    id: id(n),
    customerNumber: `CUS-TEST${String(n).padStart(4, '0')}`,
    firstName: `Given${String(n)}`,
    lastName: `Family${String(n)}`,
    nationalId: `90000${String(n).padStart(4, '0')}`,
    email: `customer${String(n)}@example.test`,
    phone: '+972500000100',
    dateOfBirth: '1964-02-17',
    address: `${String(n)} Test Avenue, Sample City`,
    status: 'active',
    createdAt: '2026-10-23T09:00:00.000Z',
    updatedAt: '2026-11-11T10:05:00.000Z',
    ...overrides,
  };
}

/** The list form: masked national ID, no address, no date of birth. */
export function customerListDto(n: number, overrides: Record<string, unknown> = {}) {
  const detail = customerDetailDto(n);
  return {
    id: detail.id,
    customerNumber: detail.customerNumber,
    firstName: detail.firstName,
    lastName: detail.lastName,
    nationalId: `*****${detail.nationalId.slice(-4)}`,
    email: detail.email,
    phone: detail.phone,
    status: detail.status,
    createdAt: detail.createdAt,
    updatedAt: detail.updatedAt,
    ...overrides,
  };
}

/** A mutation answer to an actor without customers.view: no personal information (P6-04). */
export function customerAcknowledgementDto(n: number, overrides: Record<string, unknown> = {}) {
  const detail = customerDetailDto(n);
  return {
    id: detail.id,
    customerNumber: detail.customerNumber,
    status: detail.status,
    updatedAt: detail.updatedAt,
    ...overrides,
  };
}

export async function preloadCustomerPages(): Promise<void> {
  await Promise.all([
    import('@/features/customers/CustomersPage'),
    import('@/features/customers/CustomerProfilePage'),
  ]);
}

/** The application at `path`, with access to its query cache. */
export function renderCustomers(path: string, admin: AdminApi) {
  const queryClient = createQueryClient();
  const router = createMemoryRouter(routes, { initialEntries: [path] });
  render(
    <AppProviders queryClient={queryClient}>
      <SessionProvider controller={createTestSession(admin.api)}>
        <RouterProvider router={router} />
      </SessionProvider>
    </AppProviders>,
  );
  return { router, queryClient };
}

/**
 * CUS-D1 alone, for an actor the customer list would refuse (for example one holding
 * `customers.create` without `customers.view`).
 */
export function renderAddDialog(
  admin: AdminApi,
  permissions: readonly PermissionKey[],
): { router: ReturnType<typeof createMemoryRouter>; queryClient: QueryClient } {
  const queryClient = createQueryClient();
  const granted = new Set(permissions);
  const router = createMemoryRouter(
    [
      {
        path: '/',
        element: (
          <RequireSession anonymous={null}>
            <PermissionContext value={granted}>
              <AddCustomerHarness />
            </PermissionContext>
          </RequireSession>
        ),
      },
      { path: '/customers/:id', element: <h1>Customer profile route</h1> },
    ],
    { initialEntries: ['/'] },
  );
  render(
    <AppProviders queryClient={queryClient}>
      <SessionProvider controller={createTestSession(admin.api)}>
        <RouterProvider router={router} />
      </SessionProvider>
    </AppProviders>,
  );
  return { router, queryClient };
}

/** Every query key of the cache, as text. */
export const queryKeysText = (queryClient: QueryClient) =>
  JSON.stringify(
    queryClient
      .getQueryCache()
      .getAll()
      .map((query) => query.queryKey),
  );

export const NEW_CUSTOMER = {
  firstName: 'Layla',
  lastName: 'Haddad',
  nationalId: '123456789',
  dateOfBirth: '1990-05-17',
  email: 'layla.haddad@example.test',
  phone: '+972500000100',
  address: '27 Test Avenue, Sample City',
};

const FORM_LABELS = {
  firstName: 'First name',
  lastName: 'Last name',
  nationalId: 'National ID',
  dateOfBirth: 'Date of birth',
  email: 'Email',
  phone: 'Phone',
  address: 'Address',
} as const;

const FORM_FIELDS = [
  'firstName',
  'lastName',
  'nationalId',
  'dateOfBirth',
  'email',
  'phone',
  'address',
] as const;

/** Types values into an open CUS-D1 or CUS-D2; only the given fields change. */
export async function fillCustomerForm(
  dialog: HTMLElement,
  values: Partial<typeof NEW_CUSTOMER> = NEW_CUSTOMER,
) {
  for (const field of FORM_FIELDS) {
    const value = values[field];
    if (value === undefined) continue;
    const control = within(dialog).getByLabelText(FORM_LABELS[field]);
    if (field === 'dateOfBirth') {
      // A date control takes its value whole.
      fireEvent.change(control, { target: { value } });
      continue;
    }
    await userEvent.clear(control);
    if (value !== '') await userEvent.type(control, value);
  }
}

/** The desktop table, not the record list that holds the same rows. */
export const table = () => screen.getByRole('table', { name: 'Customers' });
