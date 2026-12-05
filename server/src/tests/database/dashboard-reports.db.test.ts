/**
 * The dashboard and the reports on the real replica set (Stage 09): API-40 to 46,
 * T-DOM-10 (figures from stored data, transfers apart, business dates across
 * daylight-saving changes), T-SEC-23 (dashboard permissions), OI-06 (`reports.view`),
 * T-FIN-17 (`AGGREGATE_OUT_OF_RANGE` with no partial figure), and `explain` evidence
 * that every movement read uses an index (D9-08). Movements, accounts, and customers are
 * written directly at chosen instants; all data is synthetic.
 */
import { writeFile } from 'node:fs/promises';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { z } from 'zod';
import { dashboardSummarySchema } from '../../modules/dashboard/dashboard.dto.js';
import { AccountModel } from '../../modules/accounts/account.model.js';
import { CustomerModel } from '../../modules/customers/customer.model.js';
import {
  accountReportSchema,
  activityDaySchema,
  customerReportSchema,
  employeeActivitySchema,
  financialReportSchema,
} from '../../modules/reports/report.dto.js';
import {
  activityPipeline,
  employeeActivityPipeline,
  newCustomersPipeline,
  periodFilter,
} from '../../modules/reports/report.queries.js';
import { PERMISSION_KEYS, type PermissionKey } from '../../modules/roles/permission-catalog.js';
import { transactionSchema } from '../../modules/transactions/transaction.dto.js';
import { TransactionModel } from '../../modules/transactions/transaction.model.js';
import { addCalendarDays, calendarDaysInclusive } from '../../shared/business-date.js';
import { errorOf } from '../support/auth-requests.js';
import { type AuthApp, authData, startAuthApp } from './support/auth.js';
import { codeOf, financialTools, type Teller } from './support/financial.js';
import {
  accountDocument,
  businessNumber,
  customerDocument,
  depositDocument,
  employeeDocument,
  newId,
  type ObjectId,
  transferDocument,
  withdrawalDocument,
} from './support/fixtures.js';
import { useTestDatabase } from './support/harness.js';

const data = authData(useTestDatabase());
let app: AuthApp;
const money = financialTools(data, () => app);

beforeAll(async () => {
  app = await startAuthApp();
});

afterAll(() => {
  app.close();
});

afterEach(() => {
  app.clock.reset();
});

/**
 * Stops the application clock exactly at `iso`. Sign-ins happen after this, so tokens
 * and sessions are issued at the same clock (dates are in the future, so no session
 * expires in real time during a test).
 */
function setNow(iso: string): void {
  app.clock.reset();
  app.clock.freeze();
  app.clock.advance(Date.parse(iso) - app.clock.now().getTime());
}

type MovementType = 'deposit' | 'withdrawal' | 'transfer';

/** A ledger record whose snapshots agree with its amount, as the validator requires. */
function movement(
  type: MovementType,
  amountMinor: number,
  createdAt: string,
  {
    performedBy = newId(),
    source = newId(),
    destination = newId(),
  }: { performedBy?: ObjectId; source?: ObjectId; destination?: ObjectId } = {},
) {
  const amount = BigInt(amountMinor);
  const base = { amountMinor: amount, createdAt: new Date(createdAt), performedBy };
  if (type === 'deposit') {
    return depositDocument({
      ...base,
      destinationAccountId: destination,
      balanceSnapshots: [{ accountId: destination, beforeMinor: 0n, afterMinor: amount }],
    });
  }
  if (type === 'withdrawal') {
    return withdrawalDocument({
      ...base,
      sourceAccountId: source,
      balanceSnapshots: [{ accountId: source, beforeMinor: amount, afterMinor: 0n }],
    });
  }
  return transferDocument({
    ...base,
    sourceAccountId: source,
    destinationAccountId: destination,
    balanceSnapshots: [
      { accountId: source, beforeMinor: amount, afterMinor: 0n },
      { accountId: destination, beforeMinor: 0n, afterMinor: amount },
    ],
  });
}

async function insertMovements(documents: readonly object[]): Promise<void> {
  if (documents.length > 0) await data.raw('transactions').insertMany([...documents]);
}

/** Every key that grants a figure or an endpoint here. */
const ALL_READS: readonly PermissionKey[] = [
  'dashboard.view',
  'reports.view',
  'accounts.view',
  'customers.view',
  'transactions.view',
];

const dataOf = (response: { body: unknown }) => (response.body as { data: unknown }).data;

async function read(path: string, token: string): Promise<unknown> {
  const response = await money.call('get', path, token);
  expect(response.status, `${path}: ${JSON.stringify(response.body)}`).toBe(200);
  return dataOf(response);
}

const activity = (count: number, amountMinor: number) => ({ count, amountMinor });
const NONE = activity(0, 0);
const day = (
  date: string,
  deposits = NONE,
  withdrawals = NONE,
  transfers = NONE,
): z.infer<typeof activityDaySchema> => ({ date, deposits, withdrawals, transfers });

/** The entry of `date` in a series; fails the test if it is missing. */
function entryOf<Entry extends { date: string }>(series: readonly Entry[], date: string): Entry {
  const entry = series.find((candidate) => candidate.date === date);
  if (entry === undefined) throw new Error(`The series has no entry for ${date}.`);
  return entry;
}

describe('T-DOM-10 exact figures from stored data (API-43, 44, 45)', () => {
  let reader: Teller;
  const PERIOD = 'from=2027-01-10&to=2027-01-12';

  beforeEach(async () => {
    await data.reset();
    setNow('2027-01-20T10:00:00.000Z');
    reader = await money.teller(ALL_READS);
    // Winter time (UTC+2): a business date begins at 22:00 UTC of the day before.
    await insertMovements([
      movement('deposit', 1_000, '2027-01-10T08:00:00.000Z'),
      movement('deposit', 2_500, '2027-01-10T09:00:00.000Z'),
      movement('withdrawal', 400, '2027-01-10T10:00:00.000Z'),
      movement('transfer', 7_000, '2027-01-10T11:00:00.000Z'),
      // 23:59:59.999 local on 11 January, then 00:00 local on 12 January.
      movement('deposit', 300, '2027-01-11T21:59:59.999Z'),
      movement('withdrawal', 200, '2027-01-11T22:00:00.000Z'),
      movement('transfer', 50, '2027-01-12T12:00:00.000Z'),
      // Outside the period: the last instant of 9 January and the first of 13 January.
      movement('deposit', 9_999, '2027-01-09T21:59:59.999Z'),
      movement('deposit', 8_888, '2027-01-12T22:00:00.000Z'),
    ]);
    // Balances deliberately unrelated to the movements: the total is a stock.
    await data.raw('accounts').insertMany([
      accountDocument({
        balanceMinor: 10_000n,
        createdAt: new Date('2027-01-10T10:00:00.000Z'),
      }),
      accountDocument({
        accountType: 'savings',
        status: 'frozen',
        balanceMinor: 5_000n,
        createdAt: new Date('2026-05-01T10:00:00.000Z'),
      }),
      accountDocument({
        status: 'closed',
        balanceMinor: 0n,
        createdAt: new Date('2026-02-01T10:00:00.000Z'),
        closedAt: new Date('2027-01-12T21:59:59.999Z'),
      }),
      accountDocument({
        accountType: 'savings',
        balanceMinor: 123n,
        createdAt: new Date('2027-01-12T22:00:00.000Z'),
      }),
      accountDocument({
        accountType: 'savings',
        status: 'closed',
        balanceMinor: 0n,
        createdAt: new Date('2026-01-01T10:00:00.000Z'),
        closedAt: new Date('2027-01-09T21:59:59.999Z'),
      }),
    ]);
    await data.raw('customers').insertMany([
      customerDocument({ createdAt: new Date('2027-01-10T08:00:00.000Z') }),
      customerDocument({ createdAt: new Date('2027-01-11T21:59:59.999Z') }),
      customerDocument({ createdAt: new Date('2026-06-01T08:00:00.000Z') }),
      customerDocument({
        status: 'suspended',
        createdAt: new Date('2027-01-11T22:00:00.000Z'),
      }),
      customerDocument({ status: 'inactive', createdAt: new Date('2027-01-13T10:00:00.000Z') }),
      customerDocument({ status: 'inactive', createdAt: new Date('2026-01-01T10:00:00.000Z') }),
    ]);
  });

  it('reports deposits, withdrawals, net flow, and transfers apart (API-43, BR-RPT-02)', async () => {
    const report = financialReportSchema.parse(
      await read(`/reports/financial?${PERIOD}`, reader.token),
    );
    expect(report).toStrictEqual({
      period: { from: '2027-01-10', to: '2027-01-12' },
      deposits: activity(3, 3_800),
      withdrawals: activity(2, 600),
      netExternalFlowMinor: 3_200,
      transfers: activity(2, 7_050),
      daily: [
        day('2027-01-10', activity(2, 3_500), activity(1, 400), activity(1, 7_000)),
        day('2027-01-11', activity(1, 300)),
        day('2027-01-12', NONE, activity(1, 200), activity(1, 50)),
      ],
      currentTotalBalanceMinor: 15_123,
      asOf: '2027-01-20T10:00:00.000Z',
    });
  });

  it('answers a negative net external flow exactly', async () => {
    const report = financialReportSchema.parse(
      await read('/reports/financial?from=2027-01-12&to=2027-01-12', reader.token),
    );
    expect(report.netExternalFlowMinor).toBe(-200);
    expect(report.transfers).toStrictEqual(activity(1, 50));
  });

  it('counts customers by status now and new customers per business date (API-44)', async () => {
    const report = customerReportSchema.parse(
      await read(`/reports/customers?${PERIOD}`, reader.token),
    );
    expect(report).toStrictEqual({
      period: { from: '2027-01-10', to: '2027-01-12' },
      currentByStatus: { active: 3, suspended: 1, inactive: 2 },
      newCustomers: {
        total: 3,
        daily: [
          { date: '2027-01-10', count: 1 },
          { date: '2027-01-11', count: 1 },
          { date: '2027-01-12', count: 1 },
        ],
      },
      asOf: '2027-01-20T10:00:00.000Z',
    });
  });

  it('counts accounts by type and status, balances by type, opened and closed (API-45)', async () => {
    const report = accountReportSchema.parse(
      await read(`/reports/accounts?${PERIOD}`, reader.token),
    );
    expect(report).toStrictEqual({
      period: { from: '2027-01-10', to: '2027-01-12' },
      currentByTypeAndStatus: {
        current: { active: 1, frozen: 0, closed: 1 },
        savings: { active: 1, frozen: 1, closed: 1 },
      },
      currentBalanceByTypeMinor: { current: 10_000, savings: 5_123 },
      opened: 1,
      closed: 1,
      asOf: '2027-01-20T10:00:00.000Z',
    });
  });

  it('shows the same stock on the dashboard (API-40)', async () => {
    const summary = dashboardSummarySchema.parse(await read('/dashboard/summary', reader.token));
    expect(summary).toStrictEqual({
      asOf: '2027-01-20T10:00:00.000Z',
      totalBalanceMinor: 15_123,
      customers: { total: 6, byStatus: { active: 3, suspended: 1, inactive: 2 } },
      activeAccounts: 2,
      today: day('2027-01-20'),
    });
  });

  it('changes no stored document', async () => {
    const before = await money.state();
    for (const path of [
      '/dashboard/summary',
      '/dashboard/activity',
      `/reports/financial?${PERIOD}`,
      `/reports/customers?${PERIOD}`,
      `/reports/accounts?${PERIOD}`,
    ]) {
      expect(codeOf(await money.call('get', path, reader.token)), path).toBe('OK');
    }
    expect(await money.state()).toStrictEqual(before);
  });
});

describe('BR-RPT-03 business dates across daylight-saving changes (D9-03)', () => {
  let reader: Teller;

  beforeEach(async () => {
    await data.reset();
    setNow('2027-01-20T10:00:00.000Z');
    reader = await money.teller(ALL_READS);
  });

  it('places movements on the right date in summer time (UTC+3)', async () => {
    await insertMovements([
      movement('deposit', 1, '2027-07-14T20:59:59.999Z'),
      movement('deposit', 2, '2027-07-14T21:00:00.000Z'),
    ]);
    const first = financialReportSchema.parse(
      await read('/reports/financial?from=2027-07-14&to=2027-07-14', reader.token),
    );
    const second = financialReportSchema.parse(
      await read('/reports/financial?from=2027-07-15&to=2027-07-15', reader.token),
    );
    expect(first.daily).toStrictEqual([day('2027-07-14', activity(1, 1))]);
    expect(second.daily).toStrictEqual([day('2027-07-15', activity(1, 2))]);
  });

  it('places movements on the right date on and around both 2026 change days', async () => {
    const points: [string, number][] = [
      // Spring forward on Friday 27 March 2026 at 02:00 local (UTC+2 to UTC+3).
      ['2026-03-26T21:59:59.999Z', 1], // 26 March 23:59:59.999 (UTC+2)
      ['2026-03-26T22:00:00.000Z', 2], // 27 March 00:00 (UTC+2)
      ['2026-03-27T20:59:59.999Z', 3], // 27 March 23:59:59.999 (UTC+3): a 23-hour day
      ['2026-03-27T21:00:00.000Z', 4], // 28 March 00:00 (UTC+3)
      // Fall back on Sunday 25 October 2026 at 02:00 local (UTC+3 to UTC+2).
      ['2026-10-24T20:59:59.999Z', 5], // 24 October 23:59:59.999 (UTC+3)
      ['2026-10-24T21:00:00.000Z', 6], // 25 October 00:00 (UTC+3)
      ['2026-10-25T21:59:59.999Z', 7], // 25 October 23:59:59.999 (UTC+2): a 25-hour day
      ['2026-10-25T22:00:00.000Z', 8], // 26 October 00:00 (UTC+2)
    ];
    await insertMovements(points.map(([at, amount]) => movement('deposit', amount, at)));

    const whole = financialReportSchema.parse(
      await read('/reports/financial?from=2026-03-26&to=2026-10-26', reader.token),
    );
    expect(whole.daily).toHaveLength(calendarDaysInclusive('2026-03-26', '2026-10-26'));
    expect(whole.daily.map((entry) => entry.date)).toStrictEqual(
      whole.daily.map((_, index) => addCalendarDays('2026-03-26', index)),
    );
    const expected: Record<string, ReturnType<typeof activity>> = {
      '2026-03-26': activity(1, 1),
      '2026-03-27': activity(2, 5),
      '2026-03-28': activity(1, 4),
      '2026-10-24': activity(1, 5),
      '2026-10-25': activity(2, 13),
      '2026-10-26': activity(1, 8),
    };
    for (const entry of whole.daily) {
      expect(entry, entry.date).toStrictEqual(day(entry.date, expected[entry.date] ?? NONE));
    }
    expect(whole.deposits).toStrictEqual(activity(8, 36));

    const spring = financialReportSchema.parse(
      await read('/reports/financial?from=2026-03-27&to=2026-03-27', reader.token),
    );
    expect(spring.deposits).toStrictEqual(activity(2, 5));
    const autumn = financialReportSchema.parse(
      await read('/reports/financial?from=2026-10-25&to=2026-10-25', reader.token),
    );
    expect(autumn.deposits).toStrictEqual(activity(2, 13));
  });
});

describe('API-40 and 41: today and the activity series from the clock', () => {
  beforeEach(async () => {
    await data.reset();
  });

  it('reads today and 7, 30, 90 dates ending today, the day after spring forward 2027', async () => {
    // 13:00 in Jerusalem on Saturday 27 March 2027 (summer time since 26 March).
    setNow('2027-03-27T10:00:00.000Z');
    const reader = await money.teller(ALL_READS);
    await insertMovements([
      movement('deposit', 11, '2027-03-26T21:00:00.000Z'), // 27 March 00:00 (UTC+3)
      movement('transfer', 55, '2027-03-27T09:00:00.000Z'), // 27 March
      movement('deposit', 22, '2027-03-26T20:59:59.999Z'), // 26 March 23:59:59.999
      movement('withdrawal', 44, '2027-03-25T22:00:00.000Z'), // 26 March 00:00 (UTC+2)
      movement('deposit', 33, '2027-03-25T21:59:59.999Z'), // 25 March 23:59:59.999
      movement('deposit', 66, '2027-02-25T10:00:00.000Z'), // 25 February: before 30 dates
      movement('deposit', 77, '2026-12-27T22:00:00.000Z'), // 28 December 00:00: first of 90
      movement('deposit', 88, '2026-12-27T21:59:59.999Z'), // 27 December: before 90 dates
    ]);

    const summary = dashboardSummarySchema.parse(await read('/dashboard/summary', reader.token));
    expect(summary.today).toStrictEqual(day('2027-03-27', activity(1, 11), NONE, activity(1, 55)));

    const series = async (days?: number) =>
      z
        .array(activityDaySchema)
        .parse(
          await read(
            `/dashboard/activity${days === undefined ? '' : `?days=${String(days)}`}`,
            reader.token,
          ),
        );
    const week = await series(7);
    expect(week).toStrictEqual([
      day('2027-03-21'),
      day('2027-03-22'),
      day('2027-03-23'),
      day('2027-03-24'),
      day('2027-03-25', activity(1, 33)),
      day('2027-03-26', activity(1, 22), activity(1, 44)),
      day('2027-03-27', activity(1, 11), NONE, activity(1, 55)),
    ]);

    const month = await series();
    expect(month).toHaveLength(30);
    expect(month[0]?.date).toBe('2027-02-26');
    expect(month.at(-1)?.date).toBe('2027-03-27');
    expect(await series(30)).toStrictEqual(month);
    const deposits = (entries: typeof month) =>
      entries.reduce((total, entry) => total + entry.deposits.amountMinor, 0);
    expect(deposits(month)).toBe(11 + 22 + 33);

    const quarter = await series(90);
    expect(quarter).toHaveLength(90);
    expect(quarter[0]).toStrictEqual(day('2026-12-28', activity(1, 77)));
    expect(entryOf(quarter, '2027-02-25').deposits).toStrictEqual(activity(1, 66));
    expect(deposits(quarter)).toBe(11 + 22 + 33 + 66 + 77);
    // Consecutive dates, each exactly once, across the change of 26 March.
    expect(quarter.map((entry) => entry.date)).toStrictEqual(
      quarter.map((_, index) => addCalendarDays('2026-12-28', index)),
    );
  });

  it('reads today on the evening of the fall-back day 2027', async () => {
    // 23:15 in Jerusalem on Sunday 31 October 2027 (winter time since 02:00).
    setNow('2027-10-31T21:15:00.000Z');
    const reader = await money.teller(ALL_READS);
    await insertMovements([
      movement('deposit', 1, '2027-10-30T20:59:59.999Z'), // 30 October 23:59:59.999 (UTC+3)
      movement('deposit', 2, '2027-10-30T21:00:00.000Z'), // 31 October 00:00 (UTC+3)
      movement('withdrawal', 3, '2027-10-31T21:10:00.000Z'), // 31 October 23:10 (UTC+2)
    ]);
    const summary = dashboardSummarySchema.parse(await read('/dashboard/summary', reader.token));
    expect(summary.today).toStrictEqual(day('2027-10-31', activity(1, 2), activity(1, 3)));
    const week = z
      .array(activityDaySchema)
      .parse(await read('/dashboard/activity?days=7', reader.token));
    expect(week.at(-2)).toStrictEqual(day('2027-10-30', activity(1, 1)));
    expect(week.at(-1)).toStrictEqual(day('2027-10-31', activity(1, 2), activity(1, 3)));
  });
});

describe('an empty database answers zeros and zero-filled series', () => {
  it('on every endpoint', async () => {
    await data.reset();
    setNow('2027-01-20T10:00:00.000Z');
    const reader = await money.teller(ALL_READS);

    expect(
      dashboardSummarySchema.parse(await read('/dashboard/summary', reader.token)),
    ).toStrictEqual({
      asOf: '2027-01-20T10:00:00.000Z',
      totalBalanceMinor: 0,
      customers: { total: 0, byStatus: { active: 0, suspended: 0, inactive: 0 } },
      activeAccounts: 0,
      today: day('2027-01-20'),
    });
    const series = z
      .array(activityDaySchema)
      .parse(await read('/dashboard/activity', reader.token));
    expect(series).toHaveLength(30);
    expect(series.every((entry) => JSON.stringify(entry) === JSON.stringify(day(entry.date)))).toBe(
      true,
    );
    expect(await read('/dashboard/recent-transactions', reader.token)).toStrictEqual([]);

    const PERIOD = 'from=2027-01-01&to=2027-01-03';
    expect(
      financialReportSchema.parse(await read(`/reports/financial?${PERIOD}`, reader.token)),
    ).toStrictEqual({
      period: { from: '2027-01-01', to: '2027-01-03' },
      deposits: NONE,
      withdrawals: NONE,
      netExternalFlowMinor: 0,
      transfers: NONE,
      daily: [day('2027-01-01'), day('2027-01-02'), day('2027-01-03')],
      currentTotalBalanceMinor: 0,
      asOf: '2027-01-20T10:00:00.000Z',
    });
    expect(
      customerReportSchema.parse(await read(`/reports/customers?${PERIOD}`, reader.token)),
    ).toStrictEqual({
      period: { from: '2027-01-01', to: '2027-01-03' },
      currentByStatus: { active: 0, suspended: 0, inactive: 0 },
      newCustomers: {
        total: 0,
        daily: ['2027-01-01', '2027-01-02', '2027-01-03'].map((date) => ({ date, count: 0 })),
      },
      asOf: '2027-01-20T10:00:00.000Z',
    });
    expect(
      accountReportSchema.parse(await read(`/reports/accounts?${PERIOD}`, reader.token)),
    ).toStrictEqual({
      period: { from: '2027-01-01', to: '2027-01-03' },
      currentByTypeAndStatus: {
        current: { active: 0, frozen: 0, closed: 0 },
        savings: { active: 0, frozen: 0, closed: 0 },
      },
      currentBalanceByTypeMinor: { current: 0, savings: 0 },
      opened: 0,
      closed: 0,
      asOf: '2027-01-20T10:00:00.000Z',
    });
    const employees = await money.call('get', `/reports/employees?${PERIOD}`, reader.token);
    expect(employees.body).toStrictEqual({
      success: true,
      data: [],
      pagination: { page: 1, pageSize: 20, totalItems: 0, totalPages: 0 },
    });
    // A full report period of 366 dates is zero-filled too.
    const year = financialReportSchema.parse(
      await read('/reports/financial?from=2028-01-01&to=2028-12-31', reader.token),
    );
    expect(year.daily).toHaveLength(366);
    expect(year.daily.at(-1)?.date).toBe('2028-12-31');
  });
});

describe('T-SEC-23 permissions (BR-RPT-05, OI-06)', () => {
  beforeEach(async () => {
    await data.reset();
    setNow('2027-01-20T10:00:00.000Z');
    // A movement whose account and performer exist, as every stored one does.
    const account = accountDocument();
    const performer = employeeDocument();
    await data.raw('accounts').insertOne(account);
    await data.raw('employees').insertOne(performer);
    await insertMovements([
      movement('deposit', 500, '2027-01-20T08:00:00.000Z', {
        performedBy: performer._id,
        destination: account._id,
      }),
    ]);
  });

  const COMBINATIONS: readonly (readonly PermissionKey[])[] = [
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
    'API-40 with dashboard.view and %j answers only the granted figures',
    async (keys) => {
      const holder = await money.teller(['dashboard.view', ...keys]);
      const summary = await read('/dashboard/summary', holder.token);
      const expected = [
        'asOf',
        ...(keys.includes('accounts.view') ? ['totalBalanceMinor', 'activeAccounts'] : []),
        ...(keys.includes('customers.view') ? ['customers'] : []),
        ...(keys.includes('transactions.view') ? ['today'] : []),
      ];
      // Absent, not null.
      expect(Object.keys(dashboardSummarySchema.parse(summary)).sort()).toStrictEqual(
        expected.sort(),
      );
      expect(Object.keys(summary as object).sort()).toStrictEqual(expected.sort());
      expect(JSON.stringify(summary)).not.toContain('null');
    },
  );

  it('API-40 needs dashboard.view', async () => {
    const holder = await money.teller(PERMISSION_KEYS.filter((key) => key !== 'dashboard.view'));
    const response = await money.call('get', '/dashboard/summary', holder.token);
    expect(response.status).toBe(403);
    expect(errorOf(response).code).toBe('FORBIDDEN');
    expect(codeOf(await money.call('get', '/dashboard/summary', 'not-a-token'))).toBe(
      'UNAUTHENTICATED',
    );
  });

  it.each(['/dashboard/activity', '/dashboard/recent-transactions'])(
    '%s needs exactly dashboard.view and transactions.view',
    async (path) => {
      const both = await money.teller(['dashboard.view', 'transactions.view']);
      expect(codeOf(await money.call('get', path, both.token))).toBe('OK');
      const withoutTransactions = await money.teller(
        PERMISSION_KEYS.filter((key) => key !== 'transactions.view'),
      );
      expect(codeOf(await money.call('get', path, withoutTransactions.token))).toBe('FORBIDDEN');
      const withoutDashboard = await money.teller(
        PERMISSION_KEYS.filter((key) => key !== 'dashboard.view'),
      );
      expect(codeOf(await money.call('get', path, withoutDashboard.token))).toBe('FORBIDDEN');
    },
  );

  it('reports.view alone grants every report, and nothing else does', async () => {
    const only = await money.teller(['reports.view']);
    const everythingElse = await money.teller(
      PERMISSION_KEYS.filter((key) => key !== 'reports.view'),
    );
    for (const report of ['financial', 'customers', 'accounts', 'employees']) {
      const path = `/reports/${report}?from=2027-01-01&to=2027-01-31`;
      expect(codeOf(await money.call('get', path, only.token)), report).toBe('OK');
      expect(codeOf(await money.call('get', path, everythingElse.token)), report).toBe('FORBIDDEN');
      expect(codeOf(await money.call('get', path, 'not-a-token')), report).toBe('UNAUTHENTICATED');
    }
    // The dashboard is not granted by reports.view.
    expect(codeOf(await money.call('get', '/dashboard/summary', only.token))).toBe('FORBIDDEN');
  });

  it('checks permissions before validating the query', async () => {
    const holder = await money.teller(['dashboard.view']);
    expect(codeOf(await money.call('get', '/dashboard/activity?days=5', holder.token))).toBe(
      'FORBIDDEN',
    );
    expect(codeOf(await money.call('get', '/reports/financial?from=x', holder.token))).toBe(
      'FORBIDDEN',
    );
  });
});

describe('API-46 employee activity (OI-06, OI-24)', () => {
  let reader: Teller;
  const PERIOD = 'from=2027-01-10&to=2027-01-12';
  /** Three performers; two share a last name, so `_id` decides their order. */
  let ids: { first: ObjectId; second: ObjectId; third: ObjectId; outside: ObjectId };

  beforeEach(async () => {
    await data.reset();
    setNow('2027-01-20T10:00:00.000Z');
    reader = await money.teller(['reports.view']);
    const [low, high] = [newId(), newId()].sort((a, b) =>
      a.toHexString().localeCompare(b.toHexString()),
    );
    if (low === undefined || high === undefined) throw new Error('Two identifiers expected.');
    // Same last name: Lior (third) has the higher _id, so only a firstName step can put it
    // before Noa (first) in ascending order (review S9-L1).
    ids = { first: low, second: newId(), third: high, outside: newId() };
    await data.raw('employees').insertMany([
      employeeDocument({
        _id: ids.first,
        employeeNumber: businessNumber('EMP', 900_003),
        firstName: 'Noa',
        lastName: 'Avni',
      }),
      employeeDocument({
        _id: ids.second,
        employeeNumber: businessNumber('EMP', 900_001),
        firstName: 'Dan',
        lastName: 'Barak',
      }),
      employeeDocument({
        _id: ids.third,
        employeeNumber: businessNumber('EMP', 900_002),
        firstName: 'Lior',
        lastName: 'Avni',
      }),
      employeeDocument({
        _id: ids.outside,
        employeeNumber: businessNumber('EMP', 900_004),
        firstName: 'Tal',
        lastName: 'Aharon',
      }),
    ]);
    await insertMovements([
      movement('deposit', 100, '2027-01-10T08:00:00.000Z', { performedBy: ids.first }),
      movement('deposit', 200, '2027-01-12T21:59:59.999Z', { performedBy: ids.first }),
      movement('transfer', 50, '2027-01-11T08:00:00.000Z', { performedBy: ids.first }),
      movement('withdrawal', 70, '2027-01-11T09:00:00.000Z', { performedBy: ids.second }),
      movement('deposit', 5, '2027-01-10T09:00:00.000Z', { performedBy: ids.third }),
      movement('withdrawal', 6, '2027-01-10T10:00:00.000Z', { performedBy: ids.third }),
      movement('transfer', 7, '2027-01-10T11:00:00.000Z', { performedBy: ids.third }),
      // Outside the period only.
      movement('deposit', 999, '2027-01-12T22:00:00.000Z', { performedBy: ids.outside }),
      movement('deposit', 999, '2027-01-09T21:59:59.999Z', { performedBy: ids.outside }),
    ]);
  });

  const page = z.strictObject({
    success: z.literal(true),
    data: z.array(employeeActivitySchema),
    pagination: z.strictObject({
      page: z.int(),
      pageSize: z.int(),
      totalItems: z.int(),
      totalPages: z.int(),
    }),
  });

  async function list(query: string) {
    const response = await money.call('get', `/reports/employees?${PERIOD}${query}`, reader.token);
    expect(response.status, JSON.stringify(response.body)).toBe(200);
    // A minimal identity only: never an email, phone, role, or status.
    expect(response.text).not.toMatch(/@example\.test|"email"|"phone"|roleId|"status"/);
    return page.parse(response.body);
  }

  it('groups movements per performer and type, for performers in the period only', async () => {
    const { data: rows, pagination } = await list('');
    expect(pagination).toStrictEqual({ page: 1, pageSize: 20, totalItems: 3, totalPages: 1 });
    expect(rows).toStrictEqual([
      {
        employee: {
          id: ids.third.toHexString(),
          employeeNumber: 'EMP-00900002',
          firstName: 'Lior',
          lastName: 'Avni',
        },
        deposits: activity(1, 5),
        withdrawals: activity(1, 6),
        transfers: activity(1, 7),
      },
      {
        employee: {
          id: ids.first.toHexString(),
          employeeNumber: 'EMP-00900003',
          firstName: 'Noa',
          lastName: 'Avni',
        },
        deposits: activity(2, 300),
        withdrawals: NONE,
        transfers: activity(1, 50),
      },
      {
        employee: {
          id: ids.second.toHexString(),
          employeeNumber: 'EMP-00900001',
          firstName: 'Dan',
          lastName: 'Barak',
        },
        deposits: NONE,
        withdrawals: activity(1, 70),
        transfers: NONE,
      },
    ]);
    for (const row of rows) {
      expect(Object.keys(row.employee).sort()).toStrictEqual([
        'employeeNumber',
        'firstName',
        'id',
        'lastName',
      ]);
    }
  });

  it('sorts by lastName (then firstName) or employeeNumber in both orders, with _id breaking ties', async () => {
    const order = async (query: string) => (await list(query)).data.map((row) => row.employee.id);
    const [first, second, third] = [
      ids.first.toHexString(),
      ids.second.toHexString(),
      ids.third.toHexString(),
    ];
    expect(await order('&sort=lastName&order=asc')).toStrictEqual([third, first, second]);
    expect(await order('&sort=lastName&order=desc')).toStrictEqual([second, first, third]);
    expect(await order('&sort=employeeNumber')).toStrictEqual([second, third, first]);
    expect(await order('&sort=employeeNumber&order=desc')).toStrictEqual([first, third, second]);
  });

  it('pages with exact totals', async () => {
    const one = await list('&pageSize=2');
    expect(one.data.map((row) => row.employee.lastName)).toStrictEqual(['Avni', 'Avni']);
    expect(one.pagination).toStrictEqual({ page: 1, pageSize: 2, totalItems: 3, totalPages: 2 });
    const two = await list('&pageSize=2&page=2');
    expect(two.data.map((row) => row.employee.lastName)).toStrictEqual(['Barak']);
    expect(two.pagination).toStrictEqual({ page: 2, pageSize: 2, totalItems: 3, totalPages: 2 });
    const beyond = await list('&pageSize=2&page=3');
    expect(beyond.data).toStrictEqual([]);
    expect(beyond.pagination.totalItems).toBe(3);
  });
});

describe('API-42 recent transactions', () => {
  let accounts: { id: ObjectId; number: string }[];
  let performer: ObjectId;

  beforeEach(async () => {
    await data.reset();
    setNow('2027-01-20T10:00:00.000Z');
    const holders = [accountDocument(), accountDocument()];
    await data.raw('accounts').insertMany(holders);
    accounts = holders.map((holder) => ({ id: holder._id, number: holder.accountNumber }));
    const employee = employeeDocument({ firstName: 'Maya', lastName: 'Cohen' });
    await data.raw('employees').insertOne(employee);
    performer = employee._id;
    const [a, b] = [accounts[0]?.id, accounts[1]?.id];
    if (a === undefined || b === undefined) throw new Error('Two accounts expected.');
    const start = Date.parse('2027-01-01T08:00:00.000Z');
    // 25 movements one hour apart with amounts 1..25, then two at the same instant.
    await insertMovements([
      ...Array.from({ length: 25 }, (_, n) =>
        movement(
          (['deposit', 'withdrawal', 'transfer'] as const)[n % 3] ?? 'deposit',
          n + 1,
          new Date(start + n * 3_600_000).toISOString(),
          {
            performedBy: performer,
            source: a,
            destination: b,
          },
        ),
      ),
    ]);
  });

  it('answers the newest first, 10 by default, 1 to 20 on request', async () => {
    const reader = await money.teller(['dashboard.view', 'transactions.view', 'accounts.view']);
    const rows = z
      .array(transactionSchema)
      .parse(await read('/dashboard/recent-transactions', reader.token));
    expect(rows.map((row) => row.amountMinor)).toStrictEqual([
      25, 24, 23, 22, 21, 20, 19, 18, 17, 16,
    ]);
    expect(rows[0]?.performedBy).toStrictEqual({
      id: performer.toHexString(),
      employeeNumber: expect.any(String) as unknown,
      firstName: 'Maya',
      lastName: 'Cohen',
    });
    expect(rows.find((row) => row.type === 'transfer')?.source?.accountNumber).toBe(
      accounts[0]?.number,
    );
    expect(rows.every((row) => row.balanceSnapshots !== undefined)).toBe(true);
    const twenty = z
      .array(transactionSchema)
      .parse(await read('/dashboard/recent-transactions?limit=20', reader.token));
    expect(twenty).toHaveLength(20);
    expect(twenty.at(-1)?.amountMinor).toBe(6);
    const one = z
      .array(transactionSchema)
      .parse(await read('/dashboard/recent-transactions?limit=1', reader.token));
    expect(one.map((row) => row.amountMinor)).toStrictEqual([25]);
  });

  it('breaks a tie of createdAt by _id, newest first', async () => {
    const reader = await money.teller(['dashboard.view', 'transactions.view']);
    const at = '2027-01-19T08:00:00.000Z';
    const [low, high] = [newId(), newId()].sort((x, y) =>
      x.toHexString().localeCompare(y.toHexString()),
    );
    const destination = accounts[1]?.id;
    if (low === undefined || high === undefined || destination === undefined) {
      throw new Error('Identifiers expected.');
    }
    await insertMovements([
      { ...movement('deposit', 1_001, at, { performedBy: performer, destination }), _id: low },
      { ...movement('deposit', 1_002, at, { performedBy: performer, destination }), _id: high },
    ]);
    const rows = z
      .array(transactionSchema)
      .parse(await read('/dashboard/recent-transactions?limit=3', reader.token));
    expect(rows.map((row) => row.id)).toStrictEqual([
      high.toHexString(),
      low.toHexString(),
      expect.any(String) as unknown,
    ]);
    expect(rows[2]?.amountMinor).toBe(25);
  });

  it('omits the balance snapshots without accounts.view (OI-07)', async () => {
    const reader = await money.teller(['dashboard.view', 'transactions.view']);
    const response = await money.call('get', '/dashboard/recent-transactions', reader.token);
    const rows = z.array(transactionSchema).parse(dataOf(response));
    expect(rows).toHaveLength(10);
    expect(rows.every((row) => row.balanceSnapshots === undefined)).toBe(true);
    expect(response.text).not.toContain('balanceSnapshots');
  });
});

describe('VALIDATION_ERROR for a query outside the contract', () => {
  let reader: Teller;

  beforeAll(async () => {
    await data.reset();
    reader = await money.teller(ALL_READS);
  });

  it.each<[string, string]>([
    ['/dashboard/summary?days=7', 'query'],
    ['/dashboard/activity?days=14', 'days'],
    ['/dashboard/activity?days=7&days=30', 'days'],
    ['/dashboard/activity?days=7&limit=1', 'query'],
    ['/dashboard/recent-transactions?limit=0', 'limit'],
    ['/dashboard/recent-transactions?limit=21', 'limit'],
    // The bracket is part of the name: an unknown parameter, never an operator.
    ['/dashboard/recent-transactions?limit[$gt]=1', 'query'],
    ['/reports/financial', 'from'],
    ['/reports/financial?from=2027-01-01', 'to'],
    ['/reports/financial?from=2027-02-30&to=2027-03-01', 'from'],
    ['/reports/financial?from=2027-02-02&to=2027-02-01', 'from'],
    ['/reports/financial?from=2027-01-01&to=2028-01-02', 'to'],
    ['/reports/customers?from=2027-01-01&to=2027-01-02&x=1', 'query'],
    ['/reports/accounts?from=2027-01-01&to=2027-01-02&sort=lastName', 'query'],
    ['/reports/employees?from=2027-01-01&to=2027-01-02&sort=email', 'sort'],
    ['/reports/employees?from=2027-01-01&to=2027-01-02&pageSize=101', 'pageSize'],
    ['/reports/employees?from=2027-01-01&to=2027-01-02&search=a', 'query'],
  ])('%s fails on %s', async (path, field) => {
    const response = await money.call('get', path, reader.token);
    expect(response.status).toBe(400);
    const error = errorOf(response);
    expect(error.code).toBe('VALIDATION_ERROR');
    expect(error.details?.map((detail) => detail.field)).toContain(field);
  });

  it('accepts exactly 366 dates', async () => {
    for (const report of ['financial', 'customers', 'accounts', 'employees']) {
      expect(
        codeOf(
          await money.call('get', `/reports/${report}?from=2027-01-01&to=2028-01-01`, reader.token),
        ),
        report,
      ).toBe('OK');
    }
  });
});

describe('T-FIN-17 AGGREGATE_OUT_OF_RANGE with no partial figure (BR-LIM-03, BR-RPT-06)', () => {
  /**
   * Impossible stored values, written by the owner of the disposable test database past
   * the validator (as rotation.db.test.ts does): the only way to reach an unsafe sum
   * without millions of documents.
   */
  async function insertUnchecked(collection: string, documents: object[]): Promise<void> {
    await data.raw(collection).insertMany(documents, { bypassDocumentValidation: true });
  }

  const SAFE = BigInt(Number.MAX_SAFE_INTEGER);

  beforeEach(async () => {
    await data.reset();
    setNow('2027-01-20T10:00:00.000Z');
  });

  it('answers the largest safe total, and 422 one agora above it', async () => {
    const reader = await money.teller(ALL_READS);
    await insertUnchecked('accounts', [accountDocument({ balanceMinor: SAFE })]);
    const summary = dashboardSummarySchema.parse(await read('/dashboard/summary', reader.token));
    expect(summary.totalBalanceMinor).toBe(Number.MAX_SAFE_INTEGER);

    await insertUnchecked('accounts', [accountDocument({ balanceMinor: 1n })]);
    for (const path of [
      '/dashboard/summary',
      '/reports/financial?from=2027-01-01&to=2027-01-02',
      '/reports/accounts?from=2027-01-01&to=2027-01-02',
    ]) {
      const response = await money.call('get', path, reader.token);
      expect(response.status, path).toBe(422);
      expect(errorOf(response).code, path).toBe('AGGREGATE_OUT_OF_RANGE');
      expect(response.body, path).not.toHaveProperty('data');
      expect(response.text, path).not.toMatch(/9007199254740992|totalBalanceMinor/);
    }
    // Without accounts.view the balance is not read, so the summary still answers.
    const counter = await money.teller(['dashboard.view', 'customers.view']);
    expect(codeOf(await money.call('get', '/dashboard/summary', counter.token))).toBe('OK');
  });

  it('refuses an int64 sum that overflowed to a double', async () => {
    const reader = await money.teller(ALL_READS);
    const performedBy = reader.employeeId;
    await insertUnchecked('transactions', [
      {
        ...movement('deposit', 1, '2027-01-20T08:00:00.000Z', { performedBy }),
        amountMinor: 1n << 62n,
      },
      {
        ...movement('deposit', 1, '2027-01-20T09:00:00.000Z', { performedBy }),
        amountMinor: 1n << 62n,
      },
    ]);
    const period = 'from=2027-01-20&to=2027-01-20';
    for (const path of [
      '/dashboard/summary',
      '/dashboard/activity?days=7',
      `/reports/financial?${period}`,
      `/reports/employees?${period}`,
    ]) {
      const response = await money.call('get', path, reader.token);
      expect(response.status, path).toBe(422);
      expect(errorOf(response).code, path).toBe('AGGREGATE_OUT_OF_RANGE');
      expect(response.body, path).not.toHaveProperty('data');
    }
    // A figure that does not depend on the movements is unaffected.
    const customers = await money.call('get', `/reports/customers?${period}`, reader.token);
    expect(customers.status).toBe(200);
  });
});

describe('D9-08 query plans with 3,000 movements, customers, and accounts', () => {
  const COUNT = 3_000;
  const evidence: { name: string; plan: string; docsExamined: number }[] = [];

  /** `JSON.stringify` refuses bigint, which explain output may hold. */
  const textOf = (explained: unknown) =>
    JSON.stringify(explained, (_key, value: unknown) =>
      typeof value === 'bigint' ? value.toString() : value,
    );

  /** The largest `totalDocsExamined` anywhere in the output. */
  function docsExamined(node: unknown): number {
    if (typeof node !== 'object' || node === null) return 0;
    let largest = 0;
    for (const [key, value] of Object.entries(node)) {
      if (key === 'totalDocsExamined' && typeof value === 'number')
        largest = Math.max(largest, value);
      largest = Math.max(largest, docsExamined(value));
    }
    return largest;
  }

  function record(name: string, explained: unknown) {
    const text = textOf(explained);
    const indexes = [...text.matchAll(/"indexName":"([A-Za-z_]+)"/g)].map((match) => match[1]);
    const summary = {
      name,
      plan:
        [...new Set(text.match(/IXSCAN|COLLSCAN|FETCH|COUNT_SCAN/g) ?? [])].join(',') +
        ` ${[...new Set(indexes)].join(',')}`,
      docsExamined: docsExamined(explained),
    };
    evidence.push(summary);
    return { ...summary, text };
  }

  beforeAll(async () => {
    await data.reset();
    const start = Date.parse('2025-01-01T08:00:00.000Z');
    const at = (n: number) => new Date(start + n * 60 * 60_000).toISOString();
    const movements = Array.from({ length: COUNT }, (_, n) =>
      movement((['deposit', 'withdrawal', 'transfer'] as const)[n % 3] ?? 'deposit', 500, at(n)),
    );
    await insertMovements(movements);
    await data
      .raw('customers')
      .insertMany(
        Array.from({ length: COUNT }, (_, n) => customerDocument({ createdAt: new Date(at(n)) })),
      );
    await data.raw('accounts').insertMany(
      Array.from({ length: COUNT }, (_, n) =>
        n % 10 === 0
          ? accountDocument({
              status: 'closed',
              createdAt: new Date(at(n)),
              closedAt: new Date(at(n + 1)),
            })
          : accountDocument({ createdAt: new Date(at(n)) }),
      ),
    );
  }, 120_000);

  afterAll(async () => {
    const target = process.env['DASHBOARD_EXPLAIN_OUT'];
    if (target !== undefined && target !== '') {
      await writeFile(
        target,
        `${JSON.stringify({ documents: COUNT, plans: evidence }, null, 2)}\n`,
      );
    }
    await data.reset();
  });

  // 7 business dates in winter: 168 hourly movements of 3,000.
  const WEEK = { from: '2025-01-10', to: '2025-01-16' };

  it('reads the movements of a period through a createdAt index (API-40, 41, 43)', async () => {
    const plan = record(
      'activity 7 dates',
      await TransactionModel.aggregate(activityPipeline(WEEK)).explain('executionStats'),
    );
    expect(plan.text).toContain('IXSCAN');
    expect(plan.text).toMatch(/"indexName":"(createdAt_id|type_createdAt_id)"/);
    expect(plan.text).not.toContain('COLLSCAN');
    expect(plan.docsExamined).toBeLessThanOrEqual(7 * 24 + 1);
  });

  it('reads the employee report through a createdAt index (API-46)', async () => {
    const plan = record(
      'employees 7 dates',
      await TransactionModel.aggregate(
        employeeActivityPipeline(WEEK, { sort: 'lastName', order: 'asc', page: 1, pageSize: 20 }),
      ).explain('executionStats'),
    );
    expect(plan.text).toMatch(/"indexName":"(createdAt_id|type_createdAt_id)"/);
    expect(plan.text).not.toContain('COLLSCAN');
  });

  it('reads new customers and opened and closed accounts through indexes (API-44, 45)', async () => {
    const customers = record(
      'new customers 7 dates',
      await CustomerModel.aggregate(newCustomersPipeline(WEEK)).explain('executionStats'),
    );
    expect(customers.text).toContain('IXSCAN');
    expect(customers.text).not.toContain('COLLSCAN');
    const opened = record(
      'opened accounts 7 dates',
      await AccountModel.find(periodFilter('createdAt', WEEK)).explain('executionStats'),
    );
    expect(opened.text).toContain('"indexName":"createdAt_id"');
    expect(opened.text).not.toContain('COLLSCAN');
    const closed = record(
      'closed accounts 7 dates',
      await AccountModel.find(periodFilter('closedAt', WEEK)).explain('executionStats'),
    );
    expect(closed.text).toContain('"indexName":"closedAt"');
    expect(closed.text).not.toContain('COLLSCAN');
  });
});
