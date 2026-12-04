/**
 * TXN-03 recovery (FD-03, FD-04), the shell warning (D-07), TXN-01 and TXN-02, the
 * account page money actions (D7-10, D7-09), and permission-aware actions (T-UI-11),
 * through the real routes, session, and transport. All data is synthetic.
 */
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import type { PermissionKey } from '@/lib/permissions';
import { ok } from '@/test/session';
import {
  accountDto,
  accountId,
  failure,
  id,
  list,
  moneyApi,
  moneyTransactionDto,
  OPERATION_ID,
  operationDto,
  preloadTransactionPages,
  renderApp,
  stubLayout,
  TELLER,
} from './testing/transaction-test-kit';

beforeAll(preloadTransactionPages);

beforeEach(() => {
  stubLayout();
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

const PENDING = 'GET /transactions/operations/pending';
const EXECUTE = `POST /transactions/operations/${OPERATION_ID}/execute`;
const CANCEL = `POST /transactions/operations/${OPERATION_ID}/cancel`;

/** The pending answer changes once the operation is resolved, as on the server. */
function recoveryApi(
  permissions: readonly PermissionKey[] = TELLER,
  handlers: Parameters<typeof moneyApi>[1] = {},
) {
  let open = true;
  const admin = moneyApi(permissions, {
    [PENDING]: () => ok({ operation: open ? operationDto('pending') : null }),
    ...handlers,
  });
  return {
    admin,
    resolve: () => {
      open = false;
    },
  };
}

describe('shell warning (D-07)', () => {
  it('shows the pending operation on every page, without a dismiss control', async () => {
    const { admin } = recoveryApi();
    renderApp('/accounts', admin);
    const title = await screen.findByText('An operation has no confirmed outcome');
    const warning = title.closest('[role="status"]');
    if (!(warning instanceof HTMLElement)) throw new Error('The warning is not announced.');
    expect(warning).toHaveTextContent('Withdrawal of ₪1,250.00. Do not enter it again.');
    expect(within(warning).getByRole('link', { name: 'Resolve it' })).toHaveAttribute(
      'href',
      '/transactions/unresolved',
    );
    expect(within(warning).queryByRole('button', { name: /dismiss|close/i })).toBeNull();
  });

  it('shows nothing when nothing is pending', async () => {
    const admin = moneyApi();
    renderApp('/accounts', admin);
    await screen.findByRole('heading', { level: 1, name: 'Accounts' });
    await waitFor(() => {
      expect(admin.sent(PENDING).length).toBeGreaterThan(0);
    });
    expect(screen.queryByText('An operation has no confirmed outcome')).toBeNull();
  });
});

describe('TXN-03 recovery (FD-03, FD-04)', () => {
  it('retries only after an explicit confirmation, and reports a replayed result', async () => {
    const { admin, resolve } = recoveryApi(TELLER, {
      [EXECUTE]: () => {
        resolve();
        return new Response(JSON.stringify({ success: true, data: moneyTransactionDto() }), {
          status: 201,
          headers: { 'Idempotent-Replayed': 'true' },
        });
      },
    });
    renderApp('/transactions/unresolved', admin);
    await screen.findByRole('heading', { level: 1, name: 'Unresolved withdrawal' });
    expect(screen.getByText('Do not enter this withdrawal again')).toBeVisible();
    expect(screen.getByText('ACC-TEST0001')).toBeVisible();

    await userEvent.click(screen.getByRole('button', { name: 'Retry safely' }));
    const confirm = await screen.findByRole('alertdialog', {
      name: 'Retry the withdrawal of ₪1,250.00 now?',
    });
    expect(admin.sent(EXECUTE)).toHaveLength(0);
    await userEvent.click(within(confirm).getByRole('button', { name: 'Not now' }));
    expect(admin.sent(EXECUTE)).toHaveLength(0);

    await userEvent.click(screen.getByRole('button', { name: 'Retry safely' }));
    await userEvent.click(
      within(await screen.findByRole('alertdialog')).getByRole('button', {
        name: 'Retry withdrawal ₪1,250.00',
      }),
    );
    expect(
      await screen.findByRole('heading', { name: 'The withdrawal had been completed' }),
    ).toHaveFocus();
    expect(screen.getByText(/original transaction TXN-TEST0001/)).toBeVisible();
    expect(admin.sent(EXECUTE)).toHaveLength(1);
    expect(admin.sent(EXECUTE)[0]?.headers.has('Idempotency-Key')).toBe(false);
    await waitFor(() => {
      expect(screen.queryByText('An operation has no confirmed outcome')).toBeNull();
    });
  });

  it('cancels with a confirmation; a cancellation that lost to execution shows the transaction', async () => {
    const { admin, resolve } = recoveryApi(TELLER, {
      [CANCEL]: () => {
        resolve();
        return ok(
          operationDto('executed', {
            transaction: { id: id(0x200), transactionNumber: 'TXN-TEST0001' },
          }),
        );
      },
    });
    renderApp('/transactions/unresolved', admin);
    await userEvent.click(await screen.findByRole('button', { name: 'Cancel operation' }));
    const confirm = await screen.findByRole('alertdialog', {
      name: 'Cancel the withdrawal of ₪1,250.00?',
    });
    expect(within(confirm).getByRole('button', { name: 'Keep it pending' })).toBeVisible();
    await userEvent.click(
      within(confirm).getByRole('button', { name: 'Cancel withdrawal ₪1,250.00' }),
    );
    expect(
      await screen.findByRole('heading', { name: 'This withdrawal had already been performed' }),
    ).toBeVisible();
    expect(
      screen.getByText(/Cancelling does not reverse it\. Transaction TXN-TEST0001\./),
    ).toBeVisible();
    expect(screen.getByRole('link', { name: 'View transaction' })).toHaveAttribute(
      'href',
      `/transactions/${id(0x200)}`,
    );
  });

  it('cancels without the money permission; retry is not offered (FD-03)', async () => {
    const { admin, resolve } = recoveryApi(['customers.view'], {
      [CANCEL]: () => {
        resolve();
        return ok(operationDto('cancelled'));
      },
    });
    renderApp('/transactions/unresolved', admin);
    await screen.findByRole('heading', { level: 1, name: 'Unresolved withdrawal' });
    expect(screen.queryByRole('button', { name: 'Retry safely' })).toBeNull();
    expect(screen.getByText(/Your role no longer includes this operation/)).toBeVisible();
    // Without transactions.view, no history link.
    expect(screen.queryByRole('link', { name: /Check transaction history/ })).toBeNull();
    await userEvent.click(screen.getByRole('button', { name: 'Cancel operation' }));
    await userEvent.click(
      within(await screen.findByRole('alertdialog')).getByRole('button', {
        name: 'Cancel withdrawal ₪1,250.00',
      }),
    );
    expect(await screen.findByRole('heading', { name: 'Withdrawal cancelled' })).toBeVisible();
    expect(screen.getByText('It will never be performed. No money moved.')).toBeVisible();
  });

  it('keeps the request after a retry without a result, in amber', async () => {
    const { admin } = recoveryApi(TELLER, {
      [EXECUTE]: () => failure(429, 'RATE_LIMITED'),
    });
    renderApp('/transactions/unresolved', admin);
    await userEvent.click(await screen.findByRole('button', { name: 'Retry safely' }));
    await userEvent.click(
      within(await screen.findByRole('alertdialog')).getByRole('button', {
        name: 'Retry withdrawal ₪1,250.00',
      }),
    );
    expect(await screen.findByText('The retry was not answered with a result')).toBeVisible();
    expect(screen.getByRole('heading', { level: 1, name: 'Unresolved withdrawal' })).toBeVisible();
    expect(screen.getByRole('button', { name: 'Retry safely' })).toBeVisible();
  });

  it('says there is nothing to resolve when nothing is pending', async () => {
    renderApp('/transactions/unresolved', moneyApi());
    expect(await screen.findByRole('heading', { name: 'Nothing to resolve' })).toBeVisible();
  });
});

describe('TXN-01 and TXN-02', () => {
  it('offers each operation only with its permission and accounts.view (T-UI-11)', async () => {
    renderApp(
      '/transactions',
      moneyApi(['transactions.view', 'transactions.deposit', 'accounts.view']),
    );
    await screen.findByRole('heading', { level: 1, name: 'Transactions' });
    expect(screen.getAllByRole('button', { name: 'Deposit' }).length).toBeGreaterThan(0);
    expect(screen.queryByRole('button', { name: 'Withdraw' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Transfer' })).toBeNull();
  });

  it('offers no money action to a reader without accounts.view (T-UI-11)', async () => {
    renderApp('/transactions', moneyApi(['transactions.view', 'transactions.deposit']));
    await screen.findByRole('heading', { level: 1, name: 'Transactions' });
    expect(screen.queryByRole('button', { name: 'Deposit' })).toBeNull();
  });

  it('opens TXN-02 over the list, with snapshots only when returned', async () => {
    const transaction = moneyTransactionDto({
      balanceSnapshots: [{ accountId: accountId(1), beforeMinor: 500_000, afterMinor: 375_000 }],
    });
    const admin = moneyApi(TELLER, {
      'GET /transactions': () => list([transaction]),
      [`GET /transactions/${id(0x200)}`]: () => ok(transaction),
    });
    renderApp(`/transactions/${id(0x200)}`, admin);
    const dialog = await screen.findByRole('dialog', { name: 'Withdrawal TXN-TEST0001' });
    expect(await within(dialog).findByText('₪5,000.00 before, ₪3,750.00 after')).toBeVisible();
    expect(within(dialog).queryByRole('button', { name: /edit|delete|reverse/i })).toBeNull();
    await userEvent.click(within(dialog).getByRole('button', { name: 'Close' }));
    // The page is hidden from assistive technology until the dialog has fully closed.
    await waitFor(() => {
      expect(screen.queryByRole('dialog')).toBeNull();
      expect(screen.getByRole('heading', { level: 1, name: 'Transactions' })).toBeVisible();
    });
  });
});

describe('account page money actions (D7-10)', () => {
  it('opens a withdrawal with the account preselected', async () => {
    const admin = moneyApi(TELLER, {
      [`GET /accounts/${accountId(1)}`]: () => ok(accountDto(1)),
      [`GET /customers/${id(7)}`]: () => ok({}),
    });
    renderApp(`/accounts/${accountId(1)}`, admin);
    const withdraw = await screen.findByRole('button', { name: 'Withdraw' });
    await userEvent.click(withdraw);
    const dialog = await screen.findByRole('dialog', { name: 'New withdrawal' });
    expect(await within(dialog).findByRole('radio', { name: /ACC-TEST0001/ })).toBeChecked();
    expect(within(dialog).getByRole('textbox', { name: 'Amount' })).toHaveValue('');
  });

  it('offers no money action on a frozen account', async () => {
    const admin = moneyApi(TELLER, {
      [`GET /accounts/${accountId(1)}`]: () => ok(accountDto(1, { status: 'frozen' })),
      [`GET /customers/${id(7)}`]: () => ok({}),
    });
    renderApp(`/accounts/${accountId(1)}`, admin);
    await screen.findByText('This account is frozen');
    expect(screen.queryByRole('button', { name: 'Withdraw' })).toBeNull();
  });
});
