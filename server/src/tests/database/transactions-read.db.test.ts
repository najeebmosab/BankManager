/**
 * The ledger read endpoints on the real replica set (Stage 08): API-15, API-23, API-24,
 * T-SEC-22 (nested permissions), T-DOM-11 (pagination, filters, sorts, deterministic
 * order), T-FIN-18 (history and snapshots consistent), the Transaction DTO (10 §2,
 * OI-07), and `explain` evidence for API-15, 23 and the pending-operation lookup
 * (E8-05). All data is synthetic.
 */
import { randomUUID } from 'node:crypto';
import { writeFile } from 'node:fs/promises';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import type { PermissionKey } from '../../modules/roles/permission-catalog.js';
import { FinancialOperationModel } from '../../modules/transactions/financial-operation.model.js';
import { TRANSACTION_PROJECTION } from '../../modules/transactions/transaction.dto.js';
import { TransactionModel } from '../../modules/transactions/transaction.model.js';
import {
  customerTransactionQuerySchema,
  transactionListQuerySchema,
} from '../../modules/transactions/transaction.schemas.js';
import {
  customerTransactionFilter,
  transactionListFilter,
  transactionSort,
} from '../../modules/transactions/transaction.service.js';
import { errorOf } from '../support/auth-requests.js';
import { type AuthApp, authData, startAuthApp } from './support/auth.js';
import {
  codeOf,
  deposit,
  financialTools,
  transactionOf,
  transfer,
  withdrawal,
} from './support/financial.js';
import { businessNumber, depositDocument, newId, type ObjectId } from './support/fixtures.js';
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

interface Page {
  data: {
    id: string;
    transactionNumber: string;
    type: string;
    amountMinor: number;
    createdAt: string;
    source?: { id: string; accountNumber: string };
    destination?: { id: string; accountNumber: string };
    balanceSnapshots?: unknown[];
    performedBy: { id: string };
  }[];
  pagination: { page: number; pageSize: number; totalItems: number; totalPages: number };
}
const pageOf = (response: { body: unknown }) => response.body as Page;

const TRANSACTION_KEYS = [
  'amountMinor',
  'balanceSnapshots',
  'createdAt',
  'currency',
  'description',
  'destination',
  'id',
  'performedBy',
  'transactionNumber',
  'type',
];

describe('API-15, 23, 24 contents and access', () => {
  let teller: Awaited<ReturnType<typeof money.teller>>;
  let first: Awaited<ReturnType<typeof money.account>>;
  let second: Awaited<ReturnType<typeof money.account>>;
  let other: Awaited<ReturnType<typeof money.account>>;

  beforeEach(async () => {
    await data.reset();
    money.openings.clear();
    app.clock.reset();
    teller = await money.teller();
    first = await money.account();
    second = await money.account(0n, { customerId: first.customerId });
    other = await money.account();
    // Five movements one minute apart, in a known order.
    for (const body of [
      deposit(first.id, 1_000),
      deposit(second.id, 300),
      transfer(first.id, second.id, 200),
      withdrawal(second.id, 50),
      deposit(other.id, 70),
    ]) {
      const { execution } = await money.move(teller, body);
      expect(execution.status).toBe(201);
      app.clock.advance(60_000);
    }
  });

  it('lists every movement newest first, with the exact Transaction shape (API-23)', async () => {
    const response = await money.call('get', '/transactions', teller.token);
    expect(response.status).toBe(200);
    const { data: rows, pagination } = pageOf(response);
    expect(pagination).toStrictEqual({ page: 1, pageSize: 20, totalItems: 5, totalPages: 1 });
    expect(rows.map((row) => row.amountMinor)).toStrictEqual([70, 50, 200, 300, 1_000]);
    expect(Object.keys(rows[4] ?? {}).sort()).toStrictEqual(TRANSACTION_KEYS);
    expect(rows[2]?.source?.accountNumber).toMatch(/^ACC-/);
    expect(rows[0]?.performedBy).toStrictEqual({
      id: teller.id,
      employeeNumber: expect.any(String) as unknown,
      firstName: 'Synthetic',
      lastName: 'Employee',
    });
  });

  it('filters by type, account, performer, number prefix, and business dates (T-DOM-11)', async () => {
    const list = async (query: string) =>
      pageOf(await money.call('get', `/transactions?${query}`, teller.token)).data.map(
        (row) => row.amountMinor,
      );
    expect(await list('type=deposit')).toStrictEqual([70, 300, 1_000]);
    expect(await list(`accountId=${second.id}`)).toStrictEqual([50, 200, 300]);
    expect(await list(`performedBy=${teller.id}&pageSize=2`)).toStrictEqual([70, 50]);
    expect(await list(`performedBy=${newId().toHexString()}`)).toStrictEqual([]);
    const all = pageOf(await money.call('get', '/transactions', teller.token)).data;
    const number = all[3]?.transactionNumber ?? '';
    expect(await list(`search=${number.toLowerCase()}`)).toStrictEqual([300]);
    expect(await list(`search=${number.slice(0, 4)}`)).toHaveLength(5);
    expect(await list('search=.*')).toStrictEqual([]);
    expect(await list('from=2000-01-01&to=2000-01-02')).toStrictEqual([]);
    expect(await list('sort=amountMinor')).toStrictEqual([50, 70, 200, 300, 1_000]);
    expect(await list('sort=amountMinor&order=desc&page=2&pageSize=2')).toStrictEqual([200, 70]);
  });

  it('refuses unknown, repeated, malformed, or inverted parameters', async () => {
    for (const query of [
      'status=x',
      'sort=balanceMinor',
      'type=refund',
      'accountId=xyz',
      'from=2026-02-01&to=2026-01-01',
      'from=2026-02-30',
      'page=0',
      'pageSize=101',
      'type=deposit&type=withdrawal',
      'search[$ne]=1',
    ]) {
      const response = await money.call('get', `/transactions?${query}`, teller.token);
      expect(codeOf(response), query).toBe('VALIDATION_ERROR');
    }
  });

  it('views one transaction (API-24) and answers TRANSACTION_NOT_FOUND for an unknown one', async () => {
    const [row] = pageOf(await money.call('get', '/transactions', teller.token)).data;
    const one = await money.call('get', `/transactions/${row?.id ?? ''}`, teller.token);
    expect(one.status).toBe(200);
    expect(transactionOf(one)).toStrictEqual(row);
    const missing = await money.call('get', `/transactions/${newId().toHexString()}`, teller.token);
    expect(missing.status).toBe(404);
    expect(errorOf(missing)).toMatchObject({ code: 'TRANSACTION_NOT_FOUND' });
    expect(codeOf(await money.call('get', '/transactions/nope', teller.token))).toBe(
      'VALIDATION_ERROR',
    );
  });

  it('lists every movement of the customer’s accounts once, kept after closure (API-15)', async () => {
    const path = `/customers/${first.customerId.toHexString()}/transactions`;
    const rows = pageOf(await money.call('get', path, teller.token)).data;
    // The internal transfer between two accounts of the customer appears once.
    expect(rows.map((row) => row.amountMinor)).toStrictEqual([50, 200, 300, 1_000]);
    expect(
      pageOf(await money.call('get', `${path}?type=withdrawal`, teller.token)).data,
    ).toHaveLength(1);
    const unknown = await money.call(
      'get',
      `/customers/${newId().toHexString()}/transactions`,
      teller.token,
    );
    expect(errorOf(unknown)).toMatchObject({ code: 'CUSTOMER_NOT_FOUND' });
    const withoutAccounts = await money.account();
    await data.raw('accounts').deleteOne({ _id: withoutAccounts.accountId });
    const empty = await money.call(
      'get',
      `/customers/${withoutAccounts.customerId.toHexString()}/transactions`,
      teller.token,
    );
    expect(pageOf(empty)).toStrictEqual({
      success: true,
      data: [],
      pagination: { page: 1, pageSize: 20, totalItems: 0, totalPages: 0 },
    });
    expect(codeOf(await money.call('get', `${path}?search=x`, teller.token))).toBe(
      'VALIDATION_ERROR',
    );
  });

  it('omits the balance snapshots without accounts.view on every read', async () => {
    const reader = await money.teller(['transactions.view', 'customers.view']);
    const [row] = pageOf(await money.call('get', '/transactions', reader.token)).data;
    expect(row?.balanceSnapshots).toBeUndefined();
    expect(
      transactionOf(await money.call('get', `/transactions/${row?.id ?? ''}`, reader.token))
        .balanceSnapshots,
    ).toBeUndefined();
    const customerRows = pageOf(
      await money.call(
        'get',
        `/customers/${first.customerId.toHexString()}/transactions`,
        reader.token,
      ),
    ).data;
    expect(customerRows.every((entry) => entry.balanceSnapshots === undefined)).toBe(true);
  });

  it.each<[string, string, readonly PermissionKey[]]>([
    ['API-15', 'customer', ['customers.view', 'transactions.view']],
    ['API-22', 'account', ['accounts.view', 'transactions.view']],
    ['API-23', 'list', ['transactions.view']],
    ['API-24', 'one', ['transactions.view']],
  ])('%s needs exactly %s (T-SEC-22)', async (_id, target, keys) => {
    const [row] = pageOf(await money.call('get', '/transactions', teller.token)).data;
    const paths: Record<string, string> = {
      customer: `/customers/${first.customerId.toHexString()}/transactions`,
      account: `/accounts/${first.id}/transactions`,
      list: '/transactions',
      one: `/transactions/${row?.id ?? ''}`,
    };
    const path = paths[target] ?? '';
    const holder = await money.teller(keys);
    expect(codeOf(await money.call('get', path, holder.token))).toBe('OK');
    for (const key of keys) {
      const lacking = await money.teller([
        ...keys.filter((other) => other !== key),
        'transactions.deposit',
      ]);
      expect(codeOf(await money.call('get', path, lacking.token)), key).toBe('FORBIDDEN');
    }
    expect(codeOf(await money.call('get', path, 'not-a-token'))).toBe('UNAUTHENTICATED');
  });

  it('shows history and snapshots that agree with the balances (T-FIN-18)', async () => {
    const history = pageOf(
      await money.call(
        'get',
        `/accounts/${second.id}/transactions?sort=createdAt&order=asc`,
        teller.token,
      ),
    ).data;
    const balances = history.map((entry) => {
      const snapshot = (
        entry.balanceSnapshots as { accountId: string; beforeMinor: number; afterMinor: number }[]
      ).find((candidate) => candidate.accountId === second.id);
      return [snapshot?.beforeMinor, snapshot?.afterMinor];
    });
    expect(balances).toStrictEqual([
      [0, 300],
      [300, 500],
      [500, 450],
    ]);
    expect(await money.balance(second.accountId)).toBe(450n);
    await money.invariants();
  });

  it('is never changed by a read, and no read needs an idempotency key', async () => {
    const before = await money.state();
    await money.call('get', '/transactions', teller.token);
    await money.call(
      'get',
      `/customers/${first.customerId.toHexString()}/transactions`,
      teller.token,
    );
    expect(await money.state()).toStrictEqual(before);
  });
});

describe('E8-05 query plans with 5,000 movements', () => {
  const MOVEMENTS = 5_000;
  const evidence: { name: string; plan: string; keys: number; docs: number; returned: number }[] =
    [];
  let busy: ObjectId;
  let customerAccounts: ObjectId[];
  let performer: ObjectId;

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
    const label =
      stage.indexName === undefined ? stage.stage : `${stage.stage}(${stage.indexName})`;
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
    executionStats: { nReturned: number; totalKeysExamined: number; totalDocsExamined: number };
  }

  async function explain(
    name: string,
    filter: Record<string, unknown>,
    sort: Record<string, 1 | -1>,
  ) {
    const explained = (await TransactionModel.find(filter, TRANSACTION_PROJECTION)
      .sort(sort)
      .limit(20)
      .explain('executionStats')) as unknown as Explained;
    const summary = {
      name,
      plan: describePlan(explained.queryPlanner.winningPlan),
      keys: explained.executionStats.totalKeysExamined,
      docs: explained.executionStats.totalDocsExamined,
      returned: explained.executionStats.nReturned,
    };
    evidence.push(summary);
    return summary;
  }

  beforeAll(async () => {
    await data.reset();
    busy = newId();
    performer = newId();
    customerAccounts = [newId(), newId(), newId()];
    const start = Date.parse('2025-01-01T08:00:00.000Z');
    const movements = Array.from({ length: MOVEMENTS }, (_, n) => {
      const destination =
        n % 25 === 0 ? busy : n % 40 === 1 ? (customerAccounts[n % 3] ?? busy) : newId();
      return depositDocument({
        transactionNumber: businessNumber('TRX', 20_000_000 + n),
        destinationAccountId: destination,
        balanceSnapshots: [{ accountId: destination, beforeMinor: 0n, afterMinor: 500n }],
        amountMinor: 500n,
        performedBy: n % 10 === 0 ? performer : newId(),
        createdAt: new Date(start + n * 60 * 60_000),
      });
    });
    for (let index = 0; index < movements.length; index += 2_500) {
      await data.raw('transactions').insertMany(movements.slice(index, index + 2_500));
    }
    await data.raw('financialOperations').insertOne({
      _id: newId(),
      performedBy: performer,
      idempotencyKey: randomUUID(),
      requestFingerprint: 'a'.repeat(64),
      operation: 'deposit',
      sourceAccountId: null,
      destinationAccountId: busy,
      amountMinor: 5n,
      currency: 'ILS',
      description: 'Synthetic',
      status: 'pending',
      transactionId: null,
      rejectionCode: null,
      createdAt: new Date(start),
      resolvedAt: null,
    });
  }, 120_000);

  afterAll(async () => {
    const target = process.env['TRANSACTION_EXPLAIN_OUT'];
    if (target !== undefined && target !== '') {
      await writeFile(
        target,
        `${JSON.stringify({ movements: MOVEMENTS, plans: evidence }, null, 2)}\n`,
      );
    }
    await data.reset();
  });

  it('reads the default API-23 page from the createdAt index without an in-memory sort', async () => {
    const parsed = transactionListQuerySchema.parse({});
    const plan = await explain(
      'API-23 default',
      transactionListFilter(parsed),
      transactionSort(parsed),
    );
    expect(plan.plan).toContain('createdAt_id');
    expect(plan.plan).not.toMatch(/\bSORT\b|COLLSCAN/);
    expect(plan.docs).toBe(20);
  });

  it('uses indexes for the API-23 filters', async () => {
    const run = (query: Record<string, string>) => {
      const parsed = transactionListQuerySchema.parse(query);
      return explain(
        `API-23 ${JSON.stringify(query)}`,
        transactionListFilter(parsed),
        transactionSort(parsed),
      );
    };
    const byAccount = await run({ accountId: busy.toHexString() });
    expect(byAccount.plan).not.toMatch(/COLLSCAN/);
    expect(byAccount.returned).toBe(20);
    expect(byAccount.docs).toBeLessThanOrEqual(400);
    const byNumber = await run({ search: 'TRX-2000001' });
    expect(byNumber.plan).toContain('transactionNumber_unique');
    expect(byNumber.keys).toBeLessThanOrEqual(11);
    const byPerformer = await run({ performedBy: performer.toHexString() });
    expect(byPerformer.plan).toContain('performedBy_createdAt_id');
    expect(byPerformer.plan).not.toMatch(/\bSORT\b|COLLSCAN/);
    const byType = await run({ type: 'deposit' });
    expect(byType.plan).not.toMatch(/COLLSCAN/);
    // Recorded only.
    await run({ sort: 'amountMinor' });
    await run({ from: '2025-02-01', to: '2025-03-01' });
  });

  it('uses the account indexes for API-15', async () => {
    const parsed = customerTransactionQuerySchema.parse({});
    const plan = await explain(
      'API-15 default',
      customerTransactionFilter(customerAccounts, parsed),
      transactionSort(parsed),
    );
    expect(plan.plan).not.toMatch(/COLLSCAN/);
    expect(plan.returned).toBe(20);
  });

  it('finds the pending operation of an employee through the partial unique index', async () => {
    const explained = (await FinancialOperationModel.findOne({
      performedBy: performer,
      status: 'pending',
    }).explain('executionStats')) as unknown as Explained;
    const plan = describePlan(explained.queryPlanner.winningPlan);
    evidence.push({
      name: 'API-52 pending',
      plan,
      keys: explained.executionStats.totalKeysExamined,
      docs: explained.executionStats.totalDocsExamined,
      returned: explained.executionStats.nReturned,
    });
    expect(plan).toContain('performedBy_pending_unique');
    expect(explained.executionStats.totalDocsExamined).toBe(1);
  });
});
