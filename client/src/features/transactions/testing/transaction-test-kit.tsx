/**
 * Test doubles for the financial screens: the real routes, session, and transport, with
 * a scripted API (the administration test kit). All data is synthetic.
 */
import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import {
  accountDto,
  accountId,
  adminApi,
  id,
  list,
} from '@/features/accounts/testing/account-test-kit';
import type { PermissionKey } from '@/lib/permissions';
import { ok } from '@/test/session';

export {
  accountDto,
  accountId,
  adminApi,
  id,
  list,
  pending,
  renderApp,
  stubLayout,
} from '@/features/accounts/testing/account-test-kit';

/** A teller of the default roles: every money permission, no administration. */
export const TELLER: readonly PermissionKey[] = [
  'customers.view',
  'accounts.view',
  'transactions.view',
  'transactions.deposit',
  'transactions.withdraw',
  'transactions.transfer',
];

export const OPERATION_ID = id(0x300);

export function operationDto(status: string, overrides: Record<string, unknown> = {}) {
  return {
    id: OPERATION_ID,
    operation: 'withdrawal',
    source: { id: accountId(1), accountNumber: 'ACC-TEST0001' },
    amountMinor: 125_000,
    currency: 'ILS',
    description: 'Cash withdrawal at counter',
    status,
    createdAt: '2026-12-04T10:00:00.000Z',
    resolvedAt: status === 'pending' ? null : '2026-12-04T10:00:01.000Z',
    ...overrides,
  };
}

export function moneyTransactionDto(overrides: Record<string, unknown> = {}) {
  return {
    id: id(0x200),
    transactionNumber: 'TXN-TEST0001',
    type: 'withdrawal',
    source: { id: accountId(1), accountNumber: 'ACC-TEST0001' },
    amountMinor: 125_000,
    currency: 'ILS',
    description: 'Cash withdrawal at counter',
    performedBy: {
      id: id(1),
      employeeNumber: 'EMP-000001',
      firstName: 'First1',
      lastName: 'Sample1',
    },
    createdAt: '2026-12-04T10:00:01.000Z',
    ...overrides,
  };
}

export const failure = (status: number, code: string, requestId = 'req-test-1') =>
  new Response(JSON.stringify({ success: false, error: { code, message: code, requestId } }), {
    status,
  });

/** Nothing pending, two active accounts, an empty ledger. */
export function moneyApi(
  permissions: readonly PermissionKey[] = TELLER,
  handlers: Parameters<typeof adminApi>[1] = {},
) {
  return adminApi(permissions, {
    'GET /transactions/operations/pending': () => ok({ operation: null }),
    'GET /accounts': () => list([accountDto(1), accountDto(2, { accountType: 'current' })]),
    'GET /transactions': () => list([]),
    ...handlers,
  });
}

export async function preloadTransactionPages(): Promise<void> {
  await Promise.all([
    import('@/features/transactions/TransactionsPage'),
    import('@/features/transactions/RecoveryPage'),
    import('@/features/accounts/AccountDetailsPage'),
  ]);
}

/** Opens a financial dialog from TXN-01 and waits for its details step. */
export async function startOperation(label: 'Deposit' | 'Withdraw' | 'Transfer') {
  await screen.findByRole('heading', { level: 1, name: 'Transactions' });
  const [opener] = await screen.findAllByRole('button', { name: label });
  if (!opener) throw new Error(`No ${label} button.`);
  await userEvent.click(opener);
  const title = { Deposit: 'New deposit', Withdraw: 'New withdrawal', Transfer: 'New transfer' }[
    label
  ];
  const dialog = await screen.findByRole('dialog', { name: title });
  await within(dialog).findByRole('textbox', { name: 'Description' });
  return dialog;
}

/** Fills a withdrawal of ₪1,250.00 from ACC-TEST0001 and reviews it. */
export async function reviewWithdrawal(dialog: HTMLElement, amount = '1250') {
  await userEvent.click(await within(dialog).findByRole('radio', { name: /ACC-TEST0001/ }));
  await userEvent.type(within(dialog).getByRole('textbox', { name: 'Amount' }), amount);
  await userEvent.type(
    within(dialog).getByRole('textbox', { name: 'Description' }),
    'Cash withdrawal at counter',
  );
  await userEvent.click(within(dialog).getByRole('button', { name: 'Review' }));
  return screen.findByRole('dialog', { name: 'Review withdrawal' });
}
