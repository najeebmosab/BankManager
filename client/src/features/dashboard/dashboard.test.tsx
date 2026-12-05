/**
 * DSH-01 Overview through the real routes, session, and transport: BR-RPT-05 (T-SEC-23)
 * display and requests, independent blocks and their states, the range in the address
 * (D9-11), and the refresh after a completed transaction (D9-12). All data is synthetic.
 */
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { PERMISSION_KEYS, type PermissionKey } from '@/lib/permissions';
import { ok } from '@/test/session';
import {
  failure,
  moneyApi,
  moneyTransactionDto,
  operationDto,
  preloadTransactionPages,
  renderApp,
  reviewWithdrawal,
  stubLayout,
  TELLER,
} from '@/features/transactions/testing/transaction-test-kit';
import {
  activityDto,
  emptyActivityDto,
  outOfRange,
  summaryDto,
} from './testing/dashboard-test-kit';

const SUMMARY = 'GET /dashboard/summary';
const ACTIVITY = 'GET /dashboard/activity';
const RECENT = 'GET /dashboard/recent-transactions';

beforeAll(async () => {
  await Promise.all([preloadTransactionPages(), import('./DashboardPage')]);
});

beforeEach(() => {
  stubLayout();
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

type Handlers = Parameters<typeof moneyApi>[1];

/** The overview for `permissions`; the summary carries only what the server would send. */
function dashboardApi(permissions: readonly PermissionKey[], handlers: Handlers = {}) {
  return moneyApi(permissions, {
    [SUMMARY]: () => ok(summaryDto()),
    [ACTIVITY]: ({ query }) => ok(activityDto(Number(query.get('days') ?? '30'))),
    [RECENT]: () =>
      ok([
        moneyTransactionDto(),
        moneyTransactionDto({
          id: '0000000000000000000002a1',
          transactionNumber: 'TXN-TEST0002',
          type: 'transfer',
          destination: { id: '000000000000000000000102', accountNumber: 'ACC-TEST0002' },
          amountMinor: 5_000,
        }),
      ]),
    ...handlers,
  });
}

const overview = () => screen.findByRole('heading', { level: 1, name: 'Overview' });
const region = (name: string) => screen.getByRole('region', { name });
const quickActions = () => screen.queryByRole('navigation', { name: 'Quick actions' });

describe('DSH-01 permissions (BR-RPT-05, T-SEC-23)', () => {
  it('shows every block with every permission and sends each request once', async () => {
    const admin = dashboardApi(PERMISSION_KEYS);
    renderApp('/', admin);
    await overview();

    expect(
      await screen.findByText('Figures as of 05 Dec 2026, 14:30 (Asia/Jerusalem)'),
    ).toBeVisible();
    const current = await screen.findByRole('region', { name: 'Current figures' });
    expect(within(current).getByText('₪806,355.58')).toBeVisible();
    expect(within(current).getByText('26')).toBeVisible();
    expect(within(current).getByText('32')).toBeVisible();
    expect(region("Today's activity")).toBeVisible();
    expect(
      await screen.findByRole('img', { name: /Daily transaction amounts, last 30 days/ }),
    ).toBeInTheDocument();
    expect(region('Customers by status')).toBeVisible();
    expect(await screen.findByRole('table', { name: 'Recent transactions' })).toBeVisible();
    // Landmark names are unique (axe landmark-unique; found by the visual QA run).
    expect(screen.getAllByRole('region', { name: 'Recent transactions' })).toHaveLength(1);

    const actions = quickActions();
    if (!actions) throw new Error('No quick actions.');
    expect(
      within(actions)
        .getAllByRole('button')
        .map((button) => button.textContent),
    ).toEqual(['Deposit', 'Withdraw', 'Transfer', 'New customer', 'Open account']);

    expect(admin.sent(SUMMARY)).toHaveLength(1);
    expect(admin.sent(ACTIVITY).map(({ query }) => query.get('days'))).toEqual(['30']);
    expect(admin.sent(RECENT).map(({ query }) => query.get('limit'))).toEqual(['10']);
  });

  it('sends neither the activity nor the recent request without transactions.view', async () => {
    const admin = dashboardApi(['dashboard.view', 'customers.view', 'customers.create'], {
      [SUMMARY]: () =>
        ok({
          asOf: '2026-12-05T12:30:00.000Z',
          customers: { total: 3, byStatus: { active: 2, suspended: 1, inactive: 0 } },
        }),
    });
    renderApp('/', admin);
    await overview();

    const current = await screen.findByRole('region', { name: 'Current figures' });
    expect(within(current).getByText('Customers')).toBeVisible();
    expect(screen.queryByText('Total customer balances')).not.toBeInTheDocument();
    expect(screen.queryByText('Active accounts')).not.toBeInTheDocument();
    expect(screen.queryByRole('region', { name: "Today's activity" })).not.toBeInTheDocument();
    expect(screen.queryByRole('region', { name: 'Transaction activity' })).not.toBeInTheDocument();
    expect(screen.queryByRole('table', { name: 'Recent transactions' })).not.toBeInTheDocument();
    expect(region('Customers by status')).toBeVisible();
    // Only the action this role may use.
    expect(
      within(quickActions() ?? document.body)
        .getAllByRole('button')
        .map((button) => button.textContent),
    ).toEqual(['New customer']);

    await waitFor(() => {
      expect(admin.sent(SUMMARY)).toHaveLength(1);
    });
    expect(admin.sent(ACTIVITY)).toHaveLength(0);
    expect(admin.sent(RECENT)).toHaveLength(0);
  });

  it.each<[string, PermissionKey[], string[]]>([
    ['a money permission without accounts.view', ['transactions.deposit'], []],
    ['accounts.view with deposit only', ['transactions.deposit', 'accounts.view'], ['Deposit']],
    ['accounts.create without customers.view', ['accounts.create'], []],
    [
      'accounts.create with customers.view',
      ['accounts.create', 'customers.view'],
      ['Open account'],
    ],
    ['customers.create', ['customers.create'], ['New customer']],
  ])('offers quick actions by permission: %s', async (_case, extra, expected) => {
    const admin = dashboardApi(['dashboard.view', ...extra], {
      [SUMMARY]: () => ok({ asOf: '2026-12-05T12:30:00.000Z' }),
    });
    renderApp('/', admin);
    await overview();

    const actions = quickActions();
    if (expected.length === 0) {
      expect(actions).toBeNull();
      return;
    }
    if (!actions) throw new Error('No quick actions.');
    expect(
      within(actions)
        .getAllByRole('button')
        .map((button) => button.textContent),
    ).toEqual(expected);
  });

  it('opens the existing dialogs from the quick actions', async () => {
    renderApp('/', dashboardApi(PERMISSION_KEYS));
    await overview();
    const actions = quickActions();
    if (!actions) throw new Error('No quick actions.');

    await userEvent.click(within(actions).getByRole('button', { name: 'Transfer' }));
    expect(await screen.findByRole('dialog', { name: 'New transfer' })).toBeVisible();
    await userEvent.keyboard('{Escape}');
    await waitFor(() => {
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    });

    await userEvent.click(within(actions).getByRole('button', { name: 'New customer' }));
    expect(await screen.findByRole('dialog', { name: 'Add customer' })).toBeVisible();
    await userEvent.keyboard('{Escape}');
    await waitFor(() => {
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    });

    await userEvent.click(within(actions).getByRole('button', { name: 'Open account' }));
    expect(await screen.findByRole('dialog', { name: 'Open account' })).toBeVisible();
  });

  it('renders no card for a field absent from the summary', async () => {
    const admin = dashboardApi(['dashboard.view', 'accounts.view'], {
      [SUMMARY]: () => ok({ asOf: '2026-12-05T12:30:00.000Z', activeAccounts: 5 }),
    });
    renderApp('/', admin);
    await overview();

    const current = await screen.findByRole('region', { name: 'Current figures' });
    expect(within(current).getByText('Active accounts')).toBeVisible();
    expect(within(current).getByText('5')).toBeVisible();
    expect(within(current).queryByText('Customers')).not.toBeInTheDocument();
    expect(screen.queryByText('Total customer balances')).not.toBeInTheDocument();
    expect(screen.queryByRole('region', { name: 'Customers by status' })).not.toBeInTheDocument();
  });

  it('explains a role with no figures', async () => {
    renderApp(
      '/',
      dashboardApi(['dashboard.view'], {
        [SUMMARY]: () => ok({ asOf: '2026-12-05T12:30:00.000Z' }),
      }),
    );
    expect(await screen.findByText('Nothing to summarize for your role')).toBeVisible();
  });
});

describe('DSH-01 figures', () => {
  it('shows transfers apart from deposits and withdrawals', async () => {
    renderApp('/', dashboardApi(TELLER.concat('dashboard.view')));
    const today = await screen.findByRole('region', { name: "Today's activity" });

    const card = (label: string) => {
      const title = within(today).getByText(label);
      const root = title.closest('div.rounded-card');
      if (!(root instanceof HTMLElement)) throw new Error(`No card ${label}.`);
      return root;
    };
    expect(card('Deposits today')).toHaveTextContent('₪7,691.50');
    expect(card('Deposits today')).toHaveTextContent('3 deposits');
    expect(card('Withdrawals today')).toHaveTextContent('₪6,911.42');
    expect(card('Withdrawals today')).toHaveTextContent('2 withdrawals');
    expect(card('Transfers today')).toHaveTextContent('₪12,500.00');
    expect(card('Transfers today')).toHaveTextContent('4 transfers · between internal accounts');
  });

  it('lists every chart value in its table alternative', async () => {
    const series = activityDto(7, (index) => (index + 1) * 10_000);
    renderApp('/?days=7', dashboardApi(PERMISSION_KEYS, { [ACTIVITY]: () => ok(series) }));
    await screen.findByRole('img', { name: /last 7 days/ });

    await userEvent.click(screen.getByText('View as table'));
    const table = screen.getByRole('table', { name: 'Daily transaction amounts, last 7 days' });
    const rows = within(table).getAllByRole('row');
    // A header row and one row per business date, oldest first.
    expect(rows).toHaveLength(8);
    expect(rows[1]).toHaveTextContent('29 Nov 2026');
    expect(rows[7]).toHaveTextContent('05 Dec 2026');
    for (const [index, day] of series.entries()) {
      const row = rows[index + 1];
      if (!row) throw new Error('A row is missing.');
      const cells = within(row)
        .getAllByRole('cell')
        .map((cell) => cell.textContent);
      const money = (minor: number) =>
        `₪${(minor / 100).toLocaleString('en-US', { minimumFractionDigits: 2 })}`;
      expect(cells).toEqual([
        money(day.deposits.amountMinor),
        money(day.withdrawals.amountMinor),
        money(day.transfers.amountMinor),
      ]);
    }
  });

  it('opens a recent transaction over the list and returns to the overview', async () => {
    const admin = dashboardApi(PERMISSION_KEYS, {
      'GET /transactions/0000000000000000000002a1': () =>
        ok(
          moneyTransactionDto({
            id: '0000000000000000000002a1',
            transactionNumber: 'TXN-TEST0002',
          }),
        ),
      'GET /transactions/000000000000000000000200': () => ok(moneyTransactionDto()),
    });
    const { router } = renderApp('/?days=7', admin);
    const table = await screen.findByRole('table', { name: 'Recent transactions' });
    expect(within(table).getByText('to ACC-TEST0002')).toBeVisible();
    expect(screen.getByRole('link', { name: 'View all transactions' })).toHaveAttribute(
      'href',
      '/transactions',
    );

    await userEvent.click(within(table).getByRole('link', { name: /TXN-TEST0001/ }));
    const details = await screen.findByRole('dialog', { name: /TXN-TEST0001/ });
    expect(router.state.location.pathname).toBe('/transactions/000000000000000000000200');

    await userEvent.click(within(details).getByRole('button', { name: 'Close' }));
    await waitFor(() => {
      expect(`${router.state.location.pathname}${router.state.location.search}`).toBe('/?days=7');
    });
  });
});

describe('DSH-01 states', () => {
  it('shows zero figures and explained empty blocks', async () => {
    const zero = { count: 0, amountMinor: 0 };
    renderApp(
      '/',
      dashboardApi(PERMISSION_KEYS, {
        [SUMMARY]: () =>
          ok(
            summaryDto({
              totalBalanceMinor: 0,
              activeAccounts: 0,
              customers: { total: 0, byStatus: { active: 0, suspended: 0, inactive: 0 } },
              today: { date: '2026-12-05', deposits: zero, withdrawals: zero, transfers: zero },
            }),
          ),
        [ACTIVITY]: () => ok(emptyActivityDto(30)),
        [RECENT]: () => ok([]),
      }),
    );

    expect(await screen.findByText('No activity in this period')).toBeVisible();
    expect(await screen.findByText('No transactions yet')).toBeVisible();
    expect(screen.getByText('No customers yet.')).toBeVisible();
    expect(within(region('Current figures')).getByText('₪0.00')).toBeVisible();
    expect(within(region("Today's activity")).getAllByText('₪0.00')).toHaveLength(3);
  });

  it('shows one error with a retry when nothing could be loaded', async () => {
    const admin = dashboardApi(PERMISSION_KEYS, {
      [SUMMARY]: () => failure(500, 'INTERNAL_ERROR', 'req-summary-1'),
      [ACTIVITY]: () => failure(500, 'INTERNAL_ERROR'),
      [RECENT]: () => failure(500, 'INTERNAL_ERROR'),
    });
    renderApp('/', admin);

    expect(
      await screen.findByRole(
        'heading',
        { name: 'The overview could not be loaded' },
        { timeout: 4000 },
      ),
    ).toBeVisible();
    expect(screen.getByText('req-summary-1')).toBeVisible();
    const before = admin.sent(SUMMARY).length;

    admin.on(SUMMARY, () => ok(summaryDto()));
    await userEvent.click(screen.getByRole('button', { name: 'Try again' }));
    expect(await screen.findByRole('region', { name: 'Current figures' })).toBeVisible();
    expect(admin.sent(SUMMARY).length).toBe(before + 1);
  });

  it('keeps the other blocks usable when the activity fails (partial error)', async () => {
    renderApp(
      '/',
      dashboardApi(PERMISSION_KEYS, {
        [ACTIVITY]: () => failure(500, 'INTERNAL_ERROR', 'req-activity-1'),
      }),
    );

    expect(
      await screen.findByRole(
        'heading',
        { name: 'Activity could not be loaded' },
        { timeout: 4000 },
      ),
    ).toBeVisible();
    expect(screen.getByText('req-activity-1')).toBeVisible();
    expect(region('Current figures')).toBeVisible();
    expect(await screen.findByRole('table', { name: 'Recent transactions' })).toBeVisible();
    expect(screen.queryByText('The overview could not be loaded')).not.toBeInTheDocument();
  });

  it('shows no figure when the summary is out of range', async () => {
    renderApp('/', dashboardApi(PERMISSION_KEYS, { [SUMMARY]: () => outOfRange('req-range-9') }));

    const alert = await screen.findByRole('alert');
    expect(alert).toHaveTextContent('Summary figures cannot be calculated');
    expect(alert).toHaveTextContent('Request ID req-range-9.');
    expect(screen.queryByRole('region', { name: 'Current figures' })).not.toBeInTheDocument();
    expect(screen.queryByRole('region', { name: "Today's activity" })).not.toBeInTheDocument();
    expect(screen.queryByRole('region', { name: 'Customers by status' })).not.toBeInTheDocument();
    expect(screen.queryByText('₪806,355.58')).not.toBeInTheDocument();
    // The activity is a separate request and stays usable.
    expect(await screen.findByRole('img', { name: /last 30 days/ })).toBeInTheDocument();
  });
});

describe('DSH-01 range in the address (D9-11)', () => {
  it.each([
    ['/?days=7', '7'],
    ['/?days=90', '90'],
    ['/?days=15', '30'],
    ['/?days=abc', '30'],
    ['/', '30'],
  ])('reads %s as %s days', async (path, days) => {
    const admin = dashboardApi(PERMISSION_KEYS);
    renderApp(path, admin);
    const tabs = await screen.findByRole('navigation', { name: 'Activity range' });

    expect(within(tabs).getByRole('link', { name: `${days} days` })).toHaveAttribute(
      'aria-current',
      'page',
    );
    await waitFor(() => {
      expect(admin.sent(ACTIVITY).map(({ query }) => query.get('days'))).toEqual([days]);
    });
  });

  it('changes the range through the address', async () => {
    const admin = dashboardApi(PERMISSION_KEYS);
    const { router } = renderApp('/', admin);
    const tabs = await screen.findByRole('navigation', { name: 'Activity range' });

    await userEvent.click(within(tabs).getByRole('link', { name: '90 days' }));
    expect(await screen.findByRole('img', { name: /last 90 days/ })).toBeInTheDocument();
    expect(router.state.location.search).toBe('?days=90');
    expect(admin.sent(ACTIVITY).map(({ query }) => query.get('days'))).toEqual(['30', '90']);
    expect(admin.sent(SUMMARY)).toHaveLength(1);
  });
});

describe('DSH-01 refresh after a transaction (D9-12)', () => {
  it('reads the figures again after a completed withdrawal', async () => {
    const admin = dashboardApi(TELLER.concat('dashboard.view'), {
      'POST /transactions/operations': () => ok(operationDto('pending'), 201),
      'POST /transactions/withdraw': () => ok(moneyTransactionDto(), 201),
    });
    renderApp('/', admin);
    await screen.findByRole('region', { name: 'Current figures' });
    await screen.findByRole('table', { name: 'Recent transactions' });
    expect(admin.sent(SUMMARY)).toHaveLength(1);

    await userEvent.click(screen.getByRole('button', { name: 'Withdraw' }));
    const dialog = await screen.findByRole('dialog', { name: 'New withdrawal' });
    await within(dialog).findByRole('textbox', { name: 'Description' });
    const review = await reviewWithdrawal(dialog);
    await userEvent.click(within(review).getByRole('button', { name: 'Withdraw ₪1,250.00' }));
    await screen.findByRole('dialog', { name: 'Withdrawal completed' });

    await waitFor(() => {
      expect(admin.sent(SUMMARY)).toHaveLength(2);
    });
    await waitFor(() => {
      expect(admin.sent(ACTIVITY)).toHaveLength(2);
      expect(admin.sent(RECENT)).toHaveLength(2);
    });
  });
});
