/**
 * D9-06, BR-RPT-05: API-40 adds each figure only with its permission and does not run
 * the query of a figure it leaves out; API-41 reads exactly `days` business dates ending
 * today. The database reads are replaced here; their results are proven in
 * `dashboard-reports.db.test.ts`.
 */
import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  type AccountStock,
  accountStock,
  type ActivityResult,
  activityByDate,
  customerStatusCounts,
} from '../reports/report.queries.js';
import { createDashboardService } from './dashboard.service.js';

vi.mock('../reports/report.queries.js', () => ({
  accountStock: vi.fn(),
  activityByDate: vi.fn(),
  customerStatusCounts: vi.fn(),
}));

const zero = () => ({ count: 0n, amountMinor: 0n });
const STOCK: AccountStock = {
  grid: {
    current: { active: zero(), frozen: zero(), closed: zero() },
    savings: { active: zero(), frozen: zero(), closed: zero() },
  },
  totalBalanceMinor: 15_123n,
  activeAccounts: 2n,
};
const none = { count: 0, amountMinor: 0 };
const ACTIVITY: ActivityResult = {
  daily: [],
  totals: { deposits: { count: 1, amountMinor: 11 }, withdrawals: none, transfers: none },
  rawTotals: { deposit: zero(), withdrawal: zero(), transfer: zero() },
};
const CUSTOMERS = { total: 3, byStatus: { active: 1, suspended: 1, inactive: 1 } };

// 10:00 UTC on 27 March 2027 is 13:00 in Jerusalem (summer time since 26 March).
const NOW = new Date('2027-03-27T10:00:00.000Z');
const service = createDashboardService({ now: () => NOW });

beforeEach(() => {
  vi.clearAllMocks();
  vi.mocked(accountStock).mockResolvedValue(STOCK);
  vi.mocked(activityByDate).mockResolvedValue(ACTIVITY);
  vi.mocked(customerStatusCounts).mockResolvedValue(CUSTOMERS);
});

describe('API-40 figures by permission (BR-RPT-05, T-SEC-23)', () => {
  const COMBINATIONS: readonly (readonly string[])[] = [
    [],
    ['accounts.view'],
    ['customers.view'],
    ['transactions.view'],
    ['accounts.view', 'customers.view'],
    ['accounts.view', 'transactions.view'],
    ['customers.view', 'transactions.view'],
    ['accounts.view', 'customers.view', 'transactions.view'],
  ];

  it.each(COMBINATIONS.map((keys) => [keys] as const))(
    'with dashboard.view and %j',
    async (keys) => {
      const summary = await service.summary(new Set(['dashboard.view', ...keys]));
      const accounts = keys.includes('accounts.view');
      const customers = keys.includes('customers.view');
      const transactions = keys.includes('transactions.view');

      expect(Object.keys(summary).sort()).toStrictEqual(
        [
          'asOf',
          ...(accounts ? ['totalBalanceMinor', 'activeAccounts'] : []),
          ...(customers ? ['customers'] : []),
          ...(transactions ? ['today'] : []),
        ].sort(),
      );
      expect(summary.asOf).toBe('2027-03-27T10:00:00.000Z');
      // A figure that is left out is never read.
      expect(vi.mocked(accountStock).mock.calls).toHaveLength(accounts ? 1 : 0);
      expect(vi.mocked(customerStatusCounts).mock.calls).toHaveLength(customers ? 1 : 0);
      expect(vi.mocked(activityByDate).mock.calls).toHaveLength(transactions ? 1 : 0);
      if (accounts) {
        expect(summary.totalBalanceMinor).toBe(15_123);
        expect(summary.activeAccounts).toBe(2);
      }
      if (customers) expect(summary.customers).toStrictEqual(CUSTOMERS);
      if (transactions) {
        expect(summary.today).toStrictEqual({ date: '2027-03-27', ...ACTIVITY.totals });
        expect(vi.mocked(activityByDate)).toHaveBeenCalledWith({
          from: '2027-03-27',
          to: '2027-03-27',
        });
      }
    },
  );

  it('ignores permissions that grant no figure', async () => {
    const summary = await service.summary(
      new Set(['dashboard.view', 'reports.view', 'transactions.deposit', 'accounts.create']),
    );
    expect(Object.keys(summary)).toStrictEqual(['asOf']);
  });
});

describe('API-41 period', () => {
  it.each([
    [7, '2027-03-21'],
    [30, '2027-02-26'],
    [90, '2026-12-28'],
  ])('reads %i business dates ending today', async (days, from) => {
    await service.activity({ days });
    expect(vi.mocked(activityByDate)).toHaveBeenCalledWith({ from, to: '2027-03-27' });
  });
});
