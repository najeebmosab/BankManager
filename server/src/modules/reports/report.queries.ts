/**
 * The database reads of the dashboard and the reports (BR-RPT-01 to 06, D9-03 to D9-08).
 * Sums and counts are computed by the database (`$sum` of int64) and checked here: a
 * value that is not exact answers `AGGREGATE_OUT_OF_RANGE`, never an approximation
 * (BR-LIM-03). Totals are added as `bigint` and converted once. Every movement read
 * starts with the indexed `createdAt` range; balances are a sum of `balanceMinor`
 * over accounts (closed accounts hold zero), never of movements (BR-RPT-02).
 *
 * Reads are separate queries without a transaction: the figures of one answer are read
 * at nearly the same moment, which `asOf` states (BR-RPT-04).
 */
import type { PipelineStage, Types } from 'mongoose';
import {
  BUSINESS_TIME_ZONE,
  businessDayEnd,
  businessDayStart,
  calendarDates,
} from '../../shared/business-date.js';
import { aggregateToBigInt, fromStoredMinor } from '../../shared/money.js';
import { odm } from '../../shared/odm.js';
import { ACCOUNT_STATUSES, ACCOUNT_TYPES, AccountModel } from '../accounts/account.model.js';
import type { AccountStatus, AccountType } from '../accounts/account.model.js';
import { CUSTOMER_STATUSES, CustomerModel } from '../customers/customer.model.js';
import { EmployeeModel } from '../employees/employee.model.js';
import type { EmployeeRefDto } from '../transactions/transaction.dto.js';
import { TRANSACTION_TYPES, TransactionModel } from '../transactions/transaction.model.js';
import type { TransactionType } from '../transactions/transaction.model.js';
import type {
  Activity,
  ActivityDay,
  CustomerStatusCounts,
  EmployeeActivity,
} from './report.dto.js';

/** Business dates `from..to`, both included. */
export interface Period {
  readonly from: string;
  readonly to: string;
}

/** BR-RPT-03: the UTC half-open interval from local start of `from` to that after `to`. */
export function periodRange({ from, to }: Period): { $gte: Date; $lt: Date } {
  return { $gte: businessDayStart(from), $lt: businessDayEnd(to) };
}

/** The same interval in a query filter, where operators are marked as server-built. */
export function periodFilter(field: string, period: Period): Record<string, unknown> {
  return { [field]: odm.trusted(periodRange(period)) };
}

/** The business date of a stored instant, as the database computes it (D9-03). */
const businessDateOf = (field: string) => ({
  $dateToString: { format: '%Y-%m-%d', date: field, timezone: BUSINESS_TIME_ZONE },
});

/** Exact figures before conversion. */
interface RawActivity {
  count: bigint;
  amountMinor: bigint;
}

const emptyRaw = (): RawActivity => ({ count: 0n, amountMinor: 0n });

type RawByType = Record<TransactionType, RawActivity>;

const emptyByType = (): RawByType => ({
  deposit: emptyRaw(),
  withdrawal: emptyRaw(),
  transfer: emptyRaw(),
});

function addRaw(target: RawActivity, count: unknown, amountMinor: unknown): void {
  target.count += aggregateToBigInt(count);
  target.amountMinor += aggregateToBigInt(amountMinor);
}

const toActivity = (raw: RawActivity): Activity => ({
  count: fromStoredMinor(raw.count),
  amountMinor: fromStoredMinor(raw.amountMinor),
});

/** BR-RPT-02: each type goes to its own figure; a transfer is never a deposit. */
const byTypeOf = (raw: RawByType) => ({
  deposits: toActivity(raw.deposit),
  withdrawals: toActivity(raw.withdrawal),
  transfers: toActivity(raw.transfer),
});

function requireTransactionType(value: unknown): TransactionType {
  const type = TRANSACTION_TYPES.find((candidate) => candidate === value);
  if (type === undefined) throw new Error('A transaction has an unknown type.');
  return type;
}

export interface ActivityResult {
  /** One entry per business date of the period, oldest first, zero-filled (D9-07). */
  readonly daily: ActivityDay[];
  readonly totals: ReturnType<typeof byTypeOf>;
  /** Exact sums, for figures derived from them (net external flow). */
  readonly rawTotals: RawByType;
}

/** The pipeline of the movement figures; exported for the `explain` evidence. */
export function activityPipeline(period: Period): PipelineStage[] {
  return [
    { $match: { createdAt: periodRange(period) } },
    {
      $group: {
        _id: { date: businessDateOf('$createdAt'), type: '$type' },
        count: { $sum: 1 },
        amountMinor: { $sum: '$amountMinor' },
      },
    },
  ];
}

/**
 * Movements per business date and type in the period, grouped by the database. The
 * dates are filled in by iterating calendar dates, so every date appears exactly once,
 * across daylight-saving changes too.
 */
export async function activityByDate(period: Period): Promise<ActivityResult> {
  const rows = await TransactionModel.aggregate<{
    _id: { date: unknown; type: unknown };
    count: unknown;
    amountMinor: unknown;
  }>(activityPipeline(period));
  const dates = calendarDates(period.from, period.to);
  const byDate = new Map(dates.map((date) => [date, emptyByType()]));
  const totals = emptyByType();
  for (const row of rows) {
    const day = typeof row._id.date === 'string' ? byDate.get(row._id.date) : undefined;
    if (day === undefined) throw new Error('A movement lies outside the period read.');
    const type = requireTransactionType(row._id.type);
    addRaw(day[type], row.count, row.amountMinor);
    addRaw(totals[type], row.count, row.amountMinor);
  }
  return {
    daily: dates.map((date) => ({ date, ...byTypeOf(byDate.get(date) ?? emptyByType()) })),
    totals: byTypeOf(totals),
    rawTotals: totals,
  };
}

/** Net external flow (deposits minus withdrawals), computed exactly (BR-LIM-03). */
export function netExternalFlowMinor(raw: RawByType): number {
  return fromStoredMinor(raw.deposit.amountMinor - raw.withdrawal.amountMinor);
}

type StockGrid = Record<AccountType, Record<AccountStatus, RawActivity>>;

/** The current accounts: count and balance sum per type and status. */
export interface AccountStock {
  readonly grid: StockGrid;
  readonly totalBalanceMinor: bigint;
  readonly activeAccounts: bigint;
}

function requireMember<Value extends string>(
  values: readonly Value[],
  value: unknown,
  name: string,
): Value {
  const found = values.find((candidate) => candidate === value);
  if (found === undefined) throw new Error(`An account has an unknown ${name}.`);
  return found;
}

/**
 * The current stock of accounts, grouped by the database: a bounded scan of `accounts`
 * (D9-08). Balances are summed from `balanceMinor`; a closed account holds zero.
 */
export async function accountStock(): Promise<AccountStock> {
  const rows = await AccountModel.aggregate<{
    _id: { accountType: unknown; status: unknown };
    count: unknown;
    balanceMinor: unknown;
  }>([
    {
      $group: {
        _id: { accountType: '$accountType', status: '$status' },
        count: { $sum: 1 },
        balanceMinor: { $sum: '$balanceMinor' },
      },
    },
  ]);
  const row = (): Record<AccountStatus, RawActivity> => ({
    active: emptyRaw(),
    frozen: emptyRaw(),
    closed: emptyRaw(),
  });
  const grid: StockGrid = { current: row(), savings: row() };
  let totalBalanceMinor = 0n;
  let activeAccounts = 0n;
  for (const entry of rows) {
    const type = requireMember(ACCOUNT_TYPES, entry._id.accountType, 'type');
    const status = requireMember(ACCOUNT_STATUSES, entry._id.status, 'status');
    const cell = grid[type][status];
    addRaw(cell, entry.count, entry.balanceMinor);
    totalBalanceMinor += aggregateToBigInt(entry.balanceMinor);
    if (status === 'active') activeAccounts += aggregateToBigInt(entry.count);
  }
  return { grid, totalBalanceMinor, activeAccounts };
}

/** Every customer, counted per status by the database. */
export async function customerStatusCounts(): Promise<{
  readonly total: number;
  readonly byStatus: CustomerStatusCounts;
}> {
  const rows = await CustomerModel.aggregate<{ _id: unknown; count: unknown }>([
    { $group: { _id: '$status', count: { $sum: 1 } } },
  ]);
  const counts = { active: 0n, suspended: 0n, inactive: 0n };
  for (const row of rows) {
    const status = CUSTOMER_STATUSES.find((candidate) => candidate === row._id);
    if (status === undefined) throw new Error('A customer has an unknown status.');
    counts[status] += aggregateToBigInt(row.count);
  }
  return {
    total: fromStoredMinor(counts.active + counts.suspended + counts.inactive),
    byStatus: {
      active: fromStoredMinor(counts.active),
      suspended: fromStoredMinor(counts.suspended),
      inactive: fromStoredMinor(counts.inactive),
    },
  };
}

/** The pipeline of the new customers; exported for the `explain` evidence. */
export function newCustomersPipeline(period: Period): PipelineStage[] {
  return [
    { $match: { createdAt: periodRange(period) } },
    { $group: { _id: businessDateOf('$createdAt'), count: { $sum: 1 } } },
  ];
}

/** New customers per business date of the period (by `createdAt`), zero-filled. */
export async function newCustomersByDate(
  period: Period,
): Promise<{ total: number; daily: { date: string; count: number }[] }> {
  const rows = await CustomerModel.aggregate<{ _id: unknown; count: unknown }>(
    newCustomersPipeline(period),
  );
  const dates = calendarDates(period.from, period.to);
  const byDate = new Map(dates.map((date) => [date, 0n]));
  let total = 0n;
  for (const row of rows) {
    const date = typeof row._id === 'string' ? row._id : '';
    const current = byDate.get(date);
    if (current === undefined) throw new Error('A customer lies outside the period read.');
    const count = aggregateToBigInt(row.count);
    byDate.set(date, current + count);
    total += count;
  }
  return {
    total: fromStoredMinor(total),
    daily: dates.map((date) => ({ date, count: fromStoredMinor(byDate.get(date) ?? 0n) })),
  };
}

/** Accounts opened (`createdAt`) and closed (`closedAt`) in the period. */
export async function accountsOpenedAndClosed(
  period: Period,
): Promise<{ opened: number; closed: number }> {
  const [opened, closed] = await Promise.all([
    AccountModel.countDocuments(periodFilter('createdAt', period)),
    AccountModel.countDocuments(periodFilter('closedAt', period)),
  ]);
  return { opened, closed };
}

export const EMPLOYEE_REPORT_SORTS = {
  lastName: 'employee.lastName',
  employeeNumber: 'employee.employeeNumber',
} as const;

export interface EmployeeActivityPage {
  readonly rows: EmployeeActivity[];
  readonly totalItems: number;
}

interface EmployeeActivityRow {
  _id: Types.ObjectId;
  activity: { type: unknown; count: unknown; amountMinor: unknown }[];
  employee?: { _id: Types.ObjectId; employeeNumber: string; firstName: string; lastName: string };
}

/** The pipeline of API-46; exported for the `explain` evidence. */
export function employeeActivityPipeline(
  period: Period,
  {
    sort,
    order,
    page,
    pageSize,
  }: {
    readonly sort: keyof typeof EMPLOYEE_REPORT_SORTS;
    readonly order: 'asc' | 'desc';
    readonly page: number;
    readonly pageSize: number;
  },
): PipelineStage[] {
  const direction = order === 'asc' ? 1 : -1;
  return [
    { $match: { createdAt: periodRange(period) } },
    {
      $group: {
        _id: { performedBy: '$performedBy', type: '$type' },
        count: { $sum: 1 },
        amountMinor: { $sum: '$amountMinor' },
      },
    },
    {
      $group: {
        _id: '$_id.performedBy',
        activity: { $push: { type: '$_id.type', count: '$count', amountMinor: '$amountMinor' } },
      },
    },
    {
      // Only the minimal identity is read (OI-06): never an email or any other field.
      $lookup: {
        from: EmployeeModel.collection.name,
        localField: '_id',
        foreignField: '_id',
        pipeline: [{ $project: { _id: 1, employeeNumber: 1, firstName: 1, lastName: 1 } }],
        as: 'employee',
      },
    },
    { $unwind: { path: '$employee', preserveNullAndEmptyArrays: true } },
    // Name order matches the employee list (lastName, firstName, _id); review S9-L1.
    {
      $sort:
        sort === 'lastName'
          ? { 'employee.lastName': direction, 'employee.firstName': direction, _id: direction }
          : { [EMPLOYEE_REPORT_SORTS[sort]]: direction, _id: direction },
    },
    {
      $facet: {
        rows: [{ $skip: (page - 1) * pageSize }, { $limit: pageSize }],
        total: [{ $count: 'totalItems' }],
      },
    },
  ];
}

function toEmployeeActivity(row: EmployeeActivityRow): EmployeeActivity {
  // Employees are never deleted, so a performer always exists; a missing one is not hidden.
  if (row.employee === undefined) throw new Error('A transaction refers to a missing employee.');
  const raw = emptyByType();
  for (const entry of row.activity) {
    addRaw(raw[requireTransactionType(entry.type)], entry.count, entry.amountMinor);
  }
  const employee: EmployeeRefDto = {
    id: row.employee._id.toString(),
    employeeNumber: row.employee.employeeNumber,
    firstName: row.employee.firstName,
    lastName: row.employee.lastName,
  };
  return { employee, ...byTypeOf(raw) };
}

/** Movements per performing employee and type in the period, one page (D9-07). */
export async function employeeActivity(
  period: Period,
  options: Parameters<typeof employeeActivityPipeline>[1],
): Promise<EmployeeActivityPage> {
  const [result] = await TransactionModel.aggregate<{
    rows: EmployeeActivityRow[];
    total: { totalItems: unknown }[];
  }>(employeeActivityPipeline(period, options));
  const totalItems = result?.total[0]?.totalItems ?? 0;
  return {
    rows: (result?.rows ?? []).map(toEmployeeActivity),
    totalItems: fromStoredMinor(aggregateToBigInt(totalItems)),
  };
}
