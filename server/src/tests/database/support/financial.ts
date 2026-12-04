/**
 * Stage 08 helpers: synthetic customers and accounts, signed-in employees with chosen
 * permissions, the financial endpoints over HTTP, the service with test seams, and the
 * financial invariants INV-01 to INV-10 of the architecture review (§7). All data is
 * synthetic.
 */
import { randomUUID } from 'node:crypto';
import type { ClientSession } from 'mongoose';
import request, { type Response } from 'supertest';
import { expect } from 'vitest';
import type { AuthenticatedActor } from '../../../modules/auth/identity.js';
import { EmployeeModel } from '../../../modules/employees/employee.model.js';
import type { PermissionKey } from '../../../modules/roles/permission-catalog.js';
import { readRoleAuthority } from '../../../modules/roles/role.authority-reader.js';
import {
  createFinancialService,
  type FinancialSeams,
} from '../../../modules/transactions/financial.service.js';
import { mongo, odm } from '../../../shared/odm.js';
import type { SessionProvider } from '../../../shared/transaction-runner.js';
import { errorOf } from '../../support/auth-requests.js';
import { administrationTools, SECRET_FIELDS } from './administration.js';
import type { AuthApp, authData } from './auth.js';
import { accountDocument, customerDocument, type ObjectId } from './fixtures.js';

type Data = ReturnType<typeof authData>;

export const MONEY_KEYS: readonly PermissionKey[] = [
  'customers.view',
  'accounts.view',
  'transactions.view',
  'transactions.deposit',
  'transactions.withdraw',
  'transactions.transfer',
];

/** Fields no financial answer may carry (10 §2, BR-AUD-03). */
export const FINANCIAL_SECRETS = /idempotencyKey|requestFingerprint|performedBy"?:"?[0-9a-f]{24}/;

export interface Teller {
  readonly id: string;
  readonly employeeId: ObjectId;
  readonly token: string;
  readonly sessionId: string;
  readonly roleId: ObjectId;
  readonly email: string;
}

export function financialTools(data: Data, app: () => AuthApp) {
  const admin = administrationTools(data, app);
  /** Opening balances written directly (no ledger record), for INV-02 and INV-05. */
  const openings = new Map<string, bigint>();

  async function call(
    method: 'get' | 'post',
    path: string,
    token: string,
    options: { body?: object; key?: string } = {},
  ): Promise<Response> {
    let pending = request(app().server)
      [method](`/api/v1${path}`)
      .set('Authorization', `Bearer ${token}`);
    if (options.key !== undefined) pending = pending.set('Idempotency-Key', options.key);
    const response = await (options.body === undefined ? pending : pending.send(options.body));
    expect(response.text, `${method.toUpperCase()} ${path}`).not.toMatch(SECRET_FIELDS);
    expect(response.text, `${method.toUpperCase()} ${path}`).not.toMatch(FINANCIAL_SECRETS);
    if (options.key !== undefined && options.key.length > 8) {
      expect(response.text, 'the key is never echoed').not.toContain(options.key);
    }
    return response;
  }

  return {
    admin,
    openings,
    call,

    /** An active customer (or the given status) with an account of this balance. */
    async account(
      balanceMinor = 0n,
      {
        status = 'active',
        customerStatus = 'active',
        customerId,
      }: {
        status?: 'active' | 'frozen' | 'closed';
        customerStatus?: 'active' | 'suspended' | 'inactive';
        customerId?: ObjectId;
      } = {},
    ) {
      let owner = customerId;
      if (owner === undefined) {
        const customer = customerDocument({ status: customerStatus });
        await data.raw('customers').insertOne(customer);
        owner = customer._id;
      }
      const account = accountDocument({
        customerId: owner,
        balanceMinor,
        status,
        closedAt: status === 'closed' ? new Date('2026-02-01T10:00:00.000Z') : null,
      });
      await data.raw('accounts').insertOne(account);
      openings.set(account._id.toHexString(), balanceMinor);
      return { accountId: account._id, customerId: owner, id: account._id.toHexString() };
    },

    async teller(keys: readonly PermissionKey[] = MONEY_KEYS): Promise<Teller> {
      const actor = await admin.actorWith(keys);
      return {
        id: actor.id,
        employeeId: actor.employee._id,
        token: actor.token,
        sessionId: actor.sessionId,
        roleId: actor.role._id,
        email: actor.employee.email,
      };
    },

    /** The requester as the authentication middleware loads it (for service calls). */
    async requester(teller: Teller): Promise<AuthenticatedActor> {
      const employee = await EmployeeModel.findById(teller.employeeId).lean();
      if (employee === null) throw new Error('The test employee is missing.');
      const authority = await readRoleAuthority(employee.roleId);
      return {
        sessionId: teller.sessionId,
        employee,
        authority,
        permissions: new Set(authority.permissions),
      };
    },

    /** The same employee signed in again (another browser or device): a new session. */
    async secondSession(teller: Teller): Promise<Teller> {
      const { accessToken, sessionId } = await app().signIn(teller.email);
      return { ...teller, token: accessToken, sessionId };
    },

    service(seams: FinancialSeams = {}) {
      return createFinancialService({ now: app().clock.now }, seams);
    },

    async setPermissions(teller: Teller, keys: readonly PermissionKey[]): Promise<void> {
      await data
        .raw('roles')
        .updateOne({ _id: teller.roleId }, { $set: { permissionIds: data.ids(keys) } });
    },

    register(token: string, key: string, body: object) {
      return call('post', '/transactions/operations', token, { key, body });
    },

    execute(
      token: string,
      operation: 'deposit' | 'withdraw' | 'transfer',
      key: string,
      body: object,
    ) {
      return call('post', `/transactions/${operation}`, token, { key, body });
    },

    executeById(token: string, id: string) {
      return call('post', `/transactions/operations/${id}/execute`, token);
    },

    cancelById(token: string, id: string) {
      return call('post', `/transactions/operations/${id}/cancel`, token);
    },

    cancelByKey(token: string, key: string) {
      return call('post', '/transactions/operations/cancel', token, { key });
    },

    async pending(token: string) {
      const response = await call('get', '/transactions/operations/pending', token);
      expect(response.status).toBe(200);
      return (response.body as { data: { operation: OperationBody | null } }).data.operation;
    },

    /** Registers and executes through the endpoints the dialogs use; returns both answers. */
    async move(
      teller: Teller,
      body: OperationRequest,
      key: string = randomUUID(),
    ): Promise<{ registration: Response; execution: Response; key: string }> {
      const registration = await this.register(teller.token, key, body);
      const { operation, ...payload } = body;
      const path = operation === 'withdrawal' ? 'withdraw' : operation;
      const execution = await this.execute(teller.token, path, key, payload);
      return { registration, execution, key };
    },

    balance: async (accountId: ObjectId) => {
      const account = await data.raw('accounts').findOne({ _id: accountId });
      return account?.['balanceMinor'] as bigint;
    },

    operations: () => data.raw('financialOperations').find().toArray(),
    ledger: () => data.raw('transactions').find().toArray(),
    moneyAudits: () =>
      data
        .raw('auditLogs')
        .find({ action: odm.trusted({ $regex: '^transaction\\.' }) })
        .toArray(),

    /** Everything a money request may change, for "nothing changed" comparisons (INV-06). */
    async state() {
      const read = (name: string) =>
        data
          .raw(name)
          .find({}, { sort: { _id: 1 } })
          .toArray();
      return {
        accounts: await read('accounts'),
        customers: await read('customers'),
        transactions: await read('transactions'),
        auditLogs: await read('auditLogs'),
      };
    },

    /** INV-01 to INV-05 and INV-07 to INV-09 over the whole test database. */
    async invariants(): Promise<void> {
      await assertInvariants(data, openings);
    },
  };
}

export type FinancialTools = ReturnType<typeof financialTools>;

export type OperationRequest =
  | { operation: 'deposit'; destinationAccountId: string; amountMinor: number; description: string }
  | { operation: 'withdrawal'; sourceAccountId: string; amountMinor: number; description: string }
  | {
      operation: 'transfer';
      sourceAccountId: string;
      destinationAccountId: string;
      amountMinor: number;
      description: string;
    };

export interface OperationBody {
  id: string;
  operation: string | null;
  status: string;
  amountMinor: number | null;
  source?: { id: string; accountNumber?: string };
  destination?: { id: string; accountNumber?: string };
  transaction?: { id: string; transactionNumber: string };
  rejectionCode?: string;
  resolvedAt: string | null;
}

export interface TransactionBody {
  id: string;
  transactionNumber: string;
  type: string;
  amountMinor: number;
  balanceSnapshots?: { accountId: string; beforeMinor: number; afterMinor: number }[];
}

export const deposit = (account: string, amountMinor: number): OperationRequest => ({
  operation: 'deposit',
  destinationAccountId: account,
  amountMinor,
  description: 'Synthetic deposit',
});

export const withdrawal = (account: string, amountMinor: number): OperationRequest => ({
  operation: 'withdrawal',
  sourceAccountId: account,
  amountMinor,
  description: 'Synthetic withdrawal',
});

export const transfer = (
  source: string,
  destination: string,
  amountMinor: number,
): OperationRequest => ({
  operation: 'transfer',
  sourceAccountId: source,
  destinationAccountId: destination,
  amountMinor,
  description: 'Synthetic transfer',
});

export const operationOf = (response: Response) => (response.body as { data: OperationBody }).data;
export const transactionOf = (response: Response) =>
  (response.body as { data: TransactionBody }).data;
export const codeOf = (response: Response) =>
  response.status < 300 ? 'OK' : errorOf(response).code;

/** A session provider whose commits report an unknown outcome (T-FIN-24, S17). */
export function unknownCommit(options: {
  /**
   * Whether the first commit takes effect before its answer is lost; otherwise the lost
   * calls never reached the server.
   */
  readonly committed: boolean;
  /** Commit calls that fail before one succeeds; `Infinity` for every call. */
  readonly failures: number;
}): SessionProvider<ClientSession> {
  let calls = 0;
  return {
    startSession: async () => {
      const session = await odm.connection.startSession();
      const commit = session.commitTransaction.bind(session);
      session.commitTransaction = async () => {
        calls += 1;
        if (calls > options.failures) return commit();
        if (calls === 1 && options.committed) await commit();
        const error = new mongo.MongoError('simulated lost commit answer');
        error.addErrorLabel('UnknownTransactionCommitResult');
        throw error;
      };
      return session;
    },
  };
}

// ---- Invariants ---------------------------------------------------------------------------

type Doc = Record<string, unknown>;
const id = (value: unknown) => String(value);
const big = (value: unknown) => value as bigint;

/** INV-05: the snapshot edges of one account form one trail from its opening balance. */
function assertTrail(
  accountId: string,
  opening: bigint,
  balance: bigint,
  edges: [bigint, bigint][],
) {
  const degree = new Map<bigint, number>();
  const neighbours = new Map<bigint, Set<bigint>>();
  const link = (from: bigint, to: bigint) => {
    neighbours.set(from, (neighbours.get(from) ?? new Set()).add(to));
    neighbours.set(to, (neighbours.get(to) ?? new Set()).add(from));
  };
  for (const [before, after] of edges) {
    degree.set(before, (degree.get(before) ?? 0) + 1);
    degree.set(after, (degree.get(after) ?? 0) - 1);
    link(before, after);
  }
  if (edges.length === 0) {
    expect(balance, `INV-05 ${accountId}`).toBe(opening);
    return;
  }
  for (const [value, net] of degree) {
    const expected = (value === opening ? 1 : 0) - (value === balance ? 1 : 0);
    expect(net, `INV-05 ${accountId} at ${String(value)}`).toBe(expected);
  }
  // Connected from the opening balance.
  const seen = new Set<bigint>([opening]);
  const queue = [opening];
  while (queue.length > 0) {
    const next = queue.pop();
    if (next === undefined) break;
    for (const other of neighbours.get(next) ?? []) {
      if (!seen.has(other)) {
        seen.add(other);
        queue.push(other);
      }
    }
  }
  expect(
    [...neighbours.keys()].every((value) => seen.has(value)),
    `INV-05 ${accountId}`,
  ).toBe(true);
}

export async function assertInvariants(data: Data, openings: ReadonlyMap<string, bigint>) {
  const accounts: Doc[] = await data.raw('accounts').find().toArray();
  const ledger: Doc[] = await data.raw('transactions').find().toArray();
  const operations: Doc[] = await data.raw('financialOperations').find().toArray();
  const audits: Doc[] = await data.raw('auditLogs').find({ entityType: 'Transaction' }).toArray();

  const credits = new Map<string, bigint>();
  const debits = new Map<string, bigint>();
  const edges = new Map<string, [bigint, bigint][]>();
  let deposits = 0n;
  let withdrawals = 0n;
  for (const record of ledger) {
    const amount = big(record['amountMinor']);
    const source = record['sourceAccountId'];
    const destination = record['destinationAccountId'];
    if (source !== null) debits.set(id(source), (debits.get(id(source)) ?? 0n) + amount);
    if (destination !== null) {
      credits.set(id(destination), (credits.get(id(destination)) ?? 0n) + amount);
    }
    if (record['type'] === 'deposit') deposits += amount;
    if (record['type'] === 'withdrawal') withdrawals += amount;
    const snapshots = record['balanceSnapshots'] as Doc[];
    for (const snapshot of snapshots) {
      const account = id(snapshot['accountId']);
      edges.set(account, [
        ...(edges.get(account) ?? []),
        [big(snapshot['beforeMinor']), big(snapshot['afterMinor'])],
      ]);
    }
    // INV-04: a transfer conserves the sum of its two balances.
    if (record['type'] === 'transfer') {
      const [from, to] = snapshots;
      expect(big(from?.['beforeMinor']) + big(to?.['beforeMinor']), 'INV-04').toBe(
        big(from?.['afterMinor']) + big(to?.['afterMinor']),
      );
    }
  }

  let total = 0n;
  let opened = 0n;
  for (const account of accounts) {
    const key = id(account['_id']);
    const balance = big(account['balanceMinor']);
    const opening = openings.get(key) ?? 0n;
    // INV-01
    expect(typeof balance).toBe('bigint');
    expect(balance >= 0n && balance <= 1_000_000_000n, `INV-01 ${key}`).toBe(true);
    // INV-02
    expect(balance, `INV-02 ${key}`).toBe(
      opening + (credits.get(key) ?? 0n) - (debits.get(key) ?? 0n),
    );
    assertTrail(key, opening, balance, edges.get(key) ?? []);
    total += balance;
    opened += opening;
  }
  // INV-03
  expect(total, 'INV-03').toBe(opened + deposits - withdrawals);

  // INV-07: executed ⇔ exactly one ledger record of that employee and key.
  const ledgerByKey = new Map<string, Doc[]>();
  for (const record of ledger) {
    const key = `${id(record['performedBy'])}/${String(record['idempotencyKey'])}`;
    ledgerByKey.set(key, [...(ledgerByKey.get(key) ?? []), record]);
  }
  for (const [key, records] of ledgerByKey) expect(records, `INV-07 ${key}`).toHaveLength(1);
  const executedKeys = new Set<string>();
  for (const operation of operations) {
    const key = `${id(operation['performedBy'])}/${String(operation['idempotencyKey'])}`;
    const records = ledgerByKey.get(key) ?? [];
    if (operation['status'] === 'executed') {
      executedKeys.add(key);
      expect(records, `INV-07 ${key}`).toHaveLength(1);
      expect(id(records[0]?.['_id']), `INV-07 ${key}`).toBe(id(operation['transactionId']));
    } else {
      expect(records, `INV-07 ${key} (${String(operation['status'])})`).toHaveLength(0);
    }
  }
  for (const key of ledgerByKey.keys()) {
    expect(executedKeys.has(key), `INV-07 ledger ${key} has an executed operation`).toBe(true);
  }

  // INV-08: exactly one audit entry per ledger record.
  const auditCounts = new Map<string, number>();
  for (const entry of audits) {
    auditCounts.set(id(entry['entityId']), (auditCounts.get(id(entry['entityId'])) ?? 0) + 1);
  }
  for (const record of ledger) {
    expect(auditCounts.get(id(record['_id'])), `INV-08 ${id(record['_id'])}`).toBe(1);
  }
  expect(audits).toHaveLength(ledger.length);

  // INV-09: at most one pending operation per employee.
  const pendingBy = new Map<string, number>();
  for (const operation of operations) {
    if (operation['status'] !== 'pending') continue;
    const by = id(operation['performedBy']);
    pendingBy.set(by, (pendingBy.get(by) ?? 0) + 1);
  }
  for (const [by, count] of pendingBy) expect(count, `INV-09 ${by}`).toBe(1);
}

/** INV-10: earlier ledger records are unchanged and none was removed. */
export async function assertLedgerUnchanged(data: Data, earlier: readonly Doc[]): Promise<void> {
  const now = new Map(
    (await data.raw('transactions').find().toArray()).map((record) => [id(record['_id']), record]),
  );
  for (const record of earlier) {
    expect(now.get(id(record['_id'])), 'INV-10').toStrictEqual(record);
  }
}
