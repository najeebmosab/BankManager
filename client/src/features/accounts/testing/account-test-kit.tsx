/**
 * Test doubles for the account pages: the real application routes, session, and
 * transport, with a scripted API (the administration test kit). All data is synthetic.
 */
import { render, screen, within } from '@testing-library/react';
import { createMemoryRouter } from 'react-router';
import { RouterProvider } from 'react-router/dom';
import { AppProviders } from '@/app/AppProviders';
import { createQueryClient } from '@/app/query-client';
import { RequireSession } from '@/features/auth/RequireSession';
import { SessionProvider } from '@/features/auth/SessionProvider';
import {
  type adminApi,
  customerDetailDto,
  id,
} from '@/features/customers/testing/customer-test-kit';
import { PermissionContext, type PermissionKey } from '@/lib/permissions';
import { createTestSession } from '@/test/session';
import { OpenAccountDialog } from '../OpenAccountDialog';

export {
  adminApi,
  customerDetailDto,
  customerListDto,
  id,
  list,
  pending,
  queryKeysText,
  renderCustomers as renderApp,
  stubLayout,
} from '@/features/customers/testing/customer-test-kit';

/** Account identifiers start at 0x100, so they never equal a customer identifier. */
export const accountId = (n: number) => id(0x100 + n);

/** A synthetic account of customer 7, as an actor holding customers.view receives it. */
export function accountDto(n: number, overrides: Record<string, unknown> = {}) {
  const holder = customerDetailDto(7);
  return {
    id: accountId(n),
    accountNumber: `ACC-TEST${String(n).padStart(4, '0')}`,
    customerId: holder.id,
    customer: {
      id: holder.id,
      customerNumber: holder.customerNumber,
      firstName: holder.firstName,
      lastName: holder.lastName,
    },
    accountType: 'savings',
    balanceMinor: 125_000,
    currency: 'ILS',
    status: 'active',
    createdAt: '2026-11-12T09:00:00.000Z',
    updatedAt: '2026-11-26T08:26:00.000Z',
    closedAt: null,
    ...overrides,
  };
}

/** The same account for an actor without customers.view: no customer summary. */
export function accountWithoutCustomerDto(n: number, overrides: Record<string, unknown> = {}) {
  return Object.fromEntries(
    Object.entries(accountDto(n, overrides)).filter(([key]) => key !== 'customer'),
  );
}

/** A mutation answer to an actor without accounts.view (D7-04). */
export function accountAcknowledgementDto(n: number, overrides: Record<string, unknown> = {}) {
  const account = accountDto(n, overrides);
  return {
    id: account.id,
    accountNumber: account.accountNumber,
    status: account.status,
    updatedAt: account.updatedAt,
  };
}

/** A synthetic transfer from account `from` to account `to`. */
export function transactionDto(n: number, overrides: Record<string, unknown> = {}) {
  return {
    id: id(0x200 + n),
    transactionNumber: `TXN-TEST${String(n).padStart(4, '0')}`,
    type: 'transfer',
    source: { id: accountId(1), accountNumber: 'ACC-TEST0001' },
    destination: { id: accountId(2), accountNumber: 'ACC-TEST0002' },
    amountMinor: 5_000,
    currency: 'ILS',
    description: 'Synthetic transfer',
    balanceSnapshots: [],
    performedBy: {
      id: id(1),
      employeeNumber: 'EMP-000001',
      firstName: 'First1',
      lastName: 'Sample1',
    },
    createdAt: '2026-11-20T10:00:00.000Z',
    ...overrides,
  };
}

export async function preloadAccountPages(): Promise<void> {
  await Promise.all([
    import('@/features/accounts/AccountsPage'),
    import('@/features/accounts/AccountDetailsPage'),
    import('@/features/customers/CustomerProfilePage'),
  ]);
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

/** The texts of the page header's buttons. */
export function headerButtons(): (string | null)[] {
  const heading = screen.getByRole('heading', { level: 1 });
  const header = heading.closest('header');
  if (!header) throw new Error('The page header is missing.');
  return within(header)
    .queryAllByRole('button')
    .map((button) => button.textContent);
}

/**
 * ACC-D1 alone, for an actor no account page would admit (for example one holding
 * `accounts.create` and `customers.view` without `accounts.view`).
 */
export function renderOpenAccountDialog(
  admin: ReturnType<typeof adminApi>,
  permissions: readonly PermissionKey[],
) {
  const granted = new Set(permissions);
  const router = createMemoryRouter(
    [
      {
        path: '/',
        element: (
          <RequireSession anonymous={null}>
            <PermissionContext value={granted}>
              <OpenAccountDialog onOpenChange={() => undefined} onOpened={() => undefined} />
            </PermissionContext>
          </RequireSession>
        ),
      },
    ],
    { initialEntries: ['/'] },
  );
  render(
    <AppProviders queryClient={createQueryClient()}>
      <SessionProvider controller={createTestSession(admin.api)}>
        <RouterProvider router={router} />
      </SessionProvider>
    </AppProviders>,
  );
}
