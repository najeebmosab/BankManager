/**
 * Index usage of the API-16 and API-22 queries (08 §4.2, §4.3), on the real replica set
 * with 20,000 synthetic accounts and 5,000 synthetic movements. The plans are written to
 * the file named by ACCOUNT_EXPLAIN_OUT when it is set (Stage 07 evidence). Only facts
 * that the existing indexes guarantee are asserted; no index was added or changed.
 */
import { writeFile } from 'node:fs/promises';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { ACCOUNT_PROJECTION } from '../../modules/accounts/account.dto.js';
import { AccountModel } from '../../modules/accounts/account.model.js';
import {
  accountHistoryQuerySchema,
  accountListQuerySchema,
} from '../../modules/accounts/account.schemas.js';
import {
  accountHistoryFilter,
  accountListFilter,
  accountListSort,
} from '../../modules/accounts/account.service.js';
import { TRANSACTION_PROJECTION } from '../../modules/transactions/transaction.dto.js';
import { TransactionModel } from '../../modules/transactions/transaction.model.js';
import { type AuthApp, authData, startAuthApp } from './support/auth.js';
import {
  accountDocument,
  businessNumber,
  depositDocument,
  newId,
  type ObjectId,
} from './support/fixtures.js';
import { useTestDatabase } from './support/harness.js';

const ACCOUNTS = 20_000;
const MOVEMENTS = 5_000;
const CUSTOMERS = 4_000;

const data = authData(useTestDatabase());
let app: AuthApp;
let customerIds: ObjectId[] = [];
let busyAccount: ObjectId;

interface PlanSummary {
  readonly name: string;
  readonly query: Record<string, string>;
  readonly plan: string;
  readonly nReturned: number;
  readonly totalKeysExamined: number;
  readonly totalDocsExamined: number;
  readonly executionTimeMillis: number;
}

const evidence: PlanSummary[] = [];

/** A compact plan tree: stage names with their index, outermost first. */
function describePlan(node: unknown): string {
  if (typeof node !== 'object' || node === null) return '';
  const stage = node as {
    stage?: string;
    indexName?: string;
    inputStage?: unknown;
    inputStages?: unknown[];
    queryPlan?: unknown;
  };
  if (stage.queryPlan !== undefined) return describePlan(stage.queryPlan);
  const label = stage.indexName === undefined ? stage.stage : `${stage.stage}(${stage.indexName})`;
  const children = [
    ...(stage.inputStage === undefined ? [] : [stage.inputStage]),
    ...(stage.inputStages ?? []),
  ]
    .map(describePlan)
    .filter((child) => child !== '');
  if (children.length === 0) return label ?? '';
  return `${label ?? '?'} <- ${children.length === 1 ? children[0] : `[${children.join(' | ')}]`}`;
}

interface Explained {
  queryPlanner: { winningPlan: unknown };
  executionStats: {
    nReturned: number;
    totalKeysExamined: number;
    totalDocsExamined: number;
    executionTimeMillis: number;
  };
}

function summarize(name: string, query: Record<string, string>, explained: Explained) {
  const summary: PlanSummary = {
    name,
    query,
    plan: describePlan(explained.queryPlanner.winningPlan),
    nReturned: explained.executionStats.nReturned,
    totalKeysExamined: explained.executionStats.totalKeysExamined,
    totalDocsExamined: explained.executionStats.totalDocsExamined,
    executionTimeMillis: explained.executionStats.executionTimeMillis,
  };
  evidence.push(summary);
  return summary;
}

async function explainList(name: string, query: Record<string, string>): Promise<PlanSummary> {
  const parsed = accountListQuerySchema.parse(query);
  const explained = (await AccountModel.find(accountListFilter(parsed), ACCOUNT_PROJECTION)
    .sort(accountListSort(parsed))
    .skip((parsed.page - 1) * parsed.pageSize)
    .limit(parsed.pageSize)
    .explain('executionStats')) as unknown as Explained;
  return summarize(name, query, explained);
}

async function explainHistory(name: string, query: Record<string, string>): Promise<PlanSummary> {
  const parsed = accountHistoryQuerySchema.parse(query);
  const explained = (await TransactionModel.find(
    accountHistoryFilter(busyAccount, parsed),
    TRANSACTION_PROJECTION,
  )
    .sort(accountListSort(parsed))
    .skip((parsed.page - 1) * parsed.pageSize)
    .limit(parsed.pageSize)
    .explain('executionStats')) as unknown as Explained;
  return summarize(name, query, explained);
}

beforeAll(async () => {
  app = await startAuthApp();
  await data.reset();
  customerIds = Array.from({ length: CUSTOMERS }, () => newId());
  const start = Date.parse('2025-01-01T08:00:00.000Z');
  const accounts = Array.from({ length: ACCOUNTS }, (_, n) => {
    const status = n % 10 === 0 ? 'frozen' : n % 7 === 0 ? 'closed' : 'active';
    return accountDocument({
      accountNumber: businessNumber('ACC', 10_000_000 + n),
      customerId: customerIds[n % CUSTOMERS],
      accountType: n % 3 === 0 ? 'savings' : 'current',
      status,
      balanceMinor: status === 'closed' ? 0n : BigInt((n * 7919) % 1_000_000),
      closedAt: status === 'closed' ? new Date(start + n * 26 * 60_000 + 1) : null,
      createdAt: new Date(start + n * 26 * 60_000),
      updatedAt: new Date(start + n * 26 * 60_000),
    });
  });
  for (let index = 0; index < accounts.length; index += 5_000) {
    await data.raw('accounts').insertMany(accounts.slice(index, index + 5_000));
  }
  busyAccount = accounts[1]?._id ?? newId();
  // One account in every 25 movements; the others spread over many accounts.
  const movements = Array.from({ length: MOVEMENTS }, (_, n) => {
    const destination =
      n % 25 === 0 ? busyAccount : (accounts[(n * 13) % ACCOUNTS]?._id ?? newId());
    return depositDocument({
      destinationAccountId: destination,
      balanceSnapshots: [{ accountId: destination, beforeMinor: 0n, afterMinor: 500n }],
      createdAt: new Date(start + n * 60 * 60_000),
    });
  });
  await data.raw('transactions').insertMany(movements);
}, 120_000);

afterAll(async () => {
  const target = process.env['ACCOUNT_EXPLAIN_OUT'];
  if (target !== undefined && target !== '') {
    await writeFile(
      target,
      `${JSON.stringify({ accounts: ACCOUNTS, movements: MOVEMENTS, plans: evidence }, null, 2)}\n`,
    );
  }
  await data.reset();
  app.close();
});

describe('API-16 query plans with 20,000 accounts', () => {
  it('reads the default page from the createdAt index without sorting in memory', async () => {
    const first = await explainList('default, first page', {});
    expect(first.plan).toContain('createdAt_id');
    expect(first.plan).not.toMatch(/\bSORT\b|COLLSCAN/);
    expect(first.totalDocsExamined).toBe(20);
    const deep = await explainList('default, page 50', { page: '50' });
    expect(deep.plan).not.toMatch(/\bSORT\b|COLLSCAN/);
    expect(deep.totalKeysExamined).toBeLessThanOrEqual(1_000);
  });

  it('sorts by the unique number and by balance through their indexes (D7-08)', async () => {
    for (const order of ['asc', 'desc'] as const) {
      const byNumber = await explainList(`sort accountNumber ${order}`, {
        sort: 'accountNumber',
        order,
      });
      expect(byNumber.plan).toContain('accountNumber_unique');
      expect(byNumber.plan).not.toMatch(/\bSORT\b|COLLSCAN/);
      expect(byNumber.totalDocsExamined).toBe(20);
      const byBalance = await explainList(`sort balanceMinor ${order}`, {
        sort: 'balanceMinor',
        order,
      });
      expect(byBalance.plan).toContain('balanceMinor_id');
      expect(byBalance.plan).not.toMatch(/\bSORT\b|COLLSCAN/);
      expect(byBalance.totalDocsExamined).toBe(20);
    }
  });

  it('finds a number prefix through the unique number index', async () => {
    const prefix = await explainList('search number prefix', { search: 'acc-1000012' });
    expect(prefix.plan).toContain('accountNumber_unique');
    expect(prefix.plan).not.toMatch(/COLLSCAN/);
    expect(prefix.nReturned).toBe(10);
    expect(prefix.totalKeysExamined).toBeLessThanOrEqual(11);
  });

  it('filters by customer, and by status with type, through indexes', async () => {
    const customer = await explainList('one customer', {
      customerId: (customerIds[7] ?? newId()).toString(),
    });
    expect(customer.plan).not.toMatch(/COLLSCAN/);
    expect(customer.nReturned).toBe(5);
    expect(customer.totalDocsExamined).toBeLessThanOrEqual(5);
    const statusAndType = await explainList('status active and type savings', {
      status: 'active',
      accountType: 'savings',
    });
    expect(statusAndType.plan).toContain('status_accountType_createdAt_id');
    expect(statusAndType.plan).not.toMatch(/\bSORT\b|COLLSCAN/);
    // Recorded only: with one of status and type, the plan may sort in memory.
    await explainList('status frozen', { status: 'frozen' });
    await explainList('type current', { accountType: 'current' });
    await explainList('status frozen, page 50', { status: 'frozen', page: '50' });
    await explainList('type savings, sort balanceMinor', {
      accountType: 'savings',
      sort: 'balanceMinor',
    });
  });
});

describe('API-22 query plans with 5,000 movements', () => {
  it('reads one account’s movements through the account indexes', async () => {
    const history = await explainHistory('history, default', {});
    expect(history.plan).not.toMatch(/COLLSCAN/);
    expect(history.nReturned).toBe(20);
    expect(history.totalDocsExamined).toBeLessThanOrEqual(200);
    await explainHistory('history, sort amountMinor', { sort: 'amountMinor' });
    await explainHistory('history, sort amountMinor, page 10', { sort: 'amountMinor', page: '10' });
    await explainHistory('history, type and range', {
      type: 'deposit',
      from: '2025-02-01',
      to: '2025-03-31',
    });
  });
});
