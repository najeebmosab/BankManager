/**
 * The financial operation record on the real replica set (Stage 08, FD-01 to FD-04):
 * T-OPS-01, 02, 04 to 10, 12 to 14, the strict one-pending rule (FD-02), the owner-only
 * access rule (FD-03), the permission matrix of API-51 to 55, and the database
 * validator of the tenth collection. All data is synthetic.
 */
import { randomUUID } from 'node:crypto';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import {
  FinancialOperationModel,
  OperationTransitionViolation,
} from '../../modules/transactions/financial-operation.model.js';
import { Types } from '../../shared/odm.js';
import { errorOf } from '../support/auth-requests.js';
import { type AuthApp, authData, startAuthApp } from './support/auth.js';
import { settle } from './support/coordination.js';
import {
  codeOf,
  deposit,
  financialTools,
  operationOf,
  transfer,
  withdrawal,
} from './support/financial.js';
import { newId, operationDocument } from './support/fixtures.js';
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

beforeEach(async () => {
  await data.reset();
  money.openings.clear();
  app.clock.reset();
});

afterEach(async () => {
  await money.invariants();
});

const OPERATION_KEYS = [
  'amountMinor',
  'createdAt',
  'currency',
  'description',
  'destination',
  'id',
  'operation',
  'resolvedAt',
  'status',
];

describe('T-OPS-01 registration (API-51)', () => {
  it('stores the payload and answers the operation without the key or fingerprint', async () => {
    const teller = await money.teller();
    const account = await money.account();
    const key = randomUUID();
    const response = await money.register(teller.token, key, deposit(account.id, 1_234));
    expect(response.status).toBe(201);
    const body = operationOf(response);
    expect(Object.keys(body).sort()).toStrictEqual(OPERATION_KEYS);
    expect(body).toMatchObject({
      operation: 'deposit',
      amountMinor: 1_234,
      currency: 'ILS',
      description: 'Synthetic deposit',
      status: 'pending',
      resolvedAt: null,
    });
    const stored = await data.raw('financialOperations').findOne({});
    expect(stored).toMatchObject({
      performedBy: teller.employeeId,
      idempotencyKey: key,
      status: 'pending',
      amountMinor: 1_234n,
      transactionId: null,
    });
    expect(stored?.['requestFingerprint']).toMatch(/^[0-9a-f]{64}$/);
    // Registration moves no money and writes no audit entry (the record is its trace).
    expect(await money.ledger()).toHaveLength(0);
    expect(await money.moneyAudits()).toHaveLength(0);
    expect(await money.balance(account.accountId)).toBe(0n);
  });

  it('answers the same key and payload with the existing record, marked as a replay', async () => {
    const teller = await money.teller();
    const account = await money.account();
    const key = randomUUID();
    const first = await money.register(teller.token, key, deposit(account.id, 10));
    const second = await money.register(teller.token, key, deposit(account.id, 10));
    expect(second.status).toBe(201);
    expect(second.headers['idempotent-replayed']).toBe('true');
    expect(operationOf(second).id).toBe(operationOf(first).id);
    expect(await money.operations()).toHaveLength(1);
  });

  it('names account numbers only for an actor holding accounts.view', async () => {
    const viewer = await money.teller();
    const blind = await money.teller(['transactions.transfer']);
    const first = await money.account(100n);
    const second = await money.account();
    const seen = operationOf(
      await money.register(viewer.token, randomUUID(), transfer(first.id, second.id, 5)),
    );
    expect(seen.source?.accountNumber).toMatch(/^ACC-/);
    const hidden = operationOf(
      await money.register(blind.token, randomUUID(), transfer(first.id, second.id, 5)),
    );
    expect(hidden.source).toStrictEqual({ id: first.id });
    expect(hidden.destination).toStrictEqual({ id: second.id });
  });
});

describe('T-OPS-04, 05 at most one pending operation per employee (FD-02)', () => {
  it('refuses any second registration while one is pending, at any amount or account', async () => {
    const teller = await money.teller();
    const account = await money.account(1_000n);
    const other = await money.account(1_000n);
    const first = await money.register(teller.token, randomUUID(), deposit(account.id, 10));
    for (const body of [
      deposit(account.id, 10),
      deposit(account.id, 11),
      withdrawal(other.id, 1),
      transfer(account.id, other.id, 1),
    ]) {
      const response = await money.register(teller.token, randomUUID(), body);
      expect(response.status).toBe(409);
      expect(errorOf(response)).toMatchObject({
        code: 'UNRESOLVED_OPERATION_EXISTS',
        message: 'Resolve your unresolved financial operation before starting another.',
      });
    }
    // Resolving it (execution or cancellation) releases the employee.
    await money.executeById(teller.token, operationOf(first).id);
    expect((await money.register(teller.token, randomUUID(), deposit(account.id, 10))).status).toBe(
      201,
    );
  });

  it('blocks from every session of the employee: tabs, browsers, devices, sign-in again', async () => {
    const teller = await money.teller();
    const account = await money.account();
    await money.register(teller.token, randomUUID(), deposit(account.id, 10));
    const another = await money.secondSession(teller);
    const response = await money.register(another.token, randomUUID(), deposit(account.id, 10));
    expect(codeOf(response)).toBe('UNRESOLVED_OPERATION_EXISTS');
    // Every session lists the same server state (T-OPS-05).
    expect(await money.pending(another.token)).toMatchObject({ status: 'pending' });
    expect(await money.pending(teller.token)).toStrictEqual(await money.pending(another.token));
  });

  it('lets only one of ten concurrent registrations of one employee become pending', async () => {
    const teller = await money.teller();
    const account = await money.account();
    const sessions = [
      teller,
      ...(await Promise.all(Array.from({ length: 4 }, () => money.secondSession(teller)))),
    ];
    const requesters = await Promise.all(sessions.map((session) => money.requester(session)));
    const service = money.service();
    const results = await Promise.all(
      Array.from({ length: 10 }, (_, index) => {
        const requester = requesters[index % requesters.length];
        if (requester === undefined) throw new Error('No requester.');
        return settle(service.register(requester, randomUUID(), deposit(account.id, 10 + index)));
      }),
    );
    const codes = results.map((result) =>
      result.ok ? 'OK' : (result.error as { code?: string }).code,
    );
    expect(codes.filter((code) => code === 'OK')).toHaveLength(1);
    for (const code of codes) {
      expect(['OK', 'UNRESOLVED_OPERATION_EXISTS', 'CONCURRENT_MODIFICATION']).toContain(code);
    }
    expect(await money.operations()).toHaveLength(1);
  });

  it('does not block another employee (S10, S12)', async () => {
    const first = await money.teller();
    const second = await money.teller();
    const account = await money.account();
    await money.register(first.token, randomUUID(), deposit(account.id, 10));
    expect((await money.register(second.token, randomUUID(), deposit(account.id, 10))).status).toBe(
      201,
    );
  });

  it('enforces the rule in the database itself (partial unique index)', async () => {
    const employee = newId();
    await data.raw('financialOperations').insertOne(operationDocument({ performedBy: employee }));
    await expect(
      data.raw('financialOperations').insertOne(operationDocument({ performedBy: employee })),
    ).rejects.toMatchObject({ code: 11_000 });
    // Terminal records of the same employee are not limited.
    for (const status of ['cancelled', 'cancelled']) {
      await data
        .raw('financialOperations')
        .insertOne(operationDocument({ performedBy: employee, status, resolvedAt: new Date() }));
    }
  });
});

describe('T-OPS-14 a duplicate-key error is resolved by a fresh lookup (review M1)', () => {
  it('answers a concurrent registration of the same key with the winner, never a second record', async () => {
    const teller = await money.teller();
    const account = await money.account();
    const requester = await money.requester(teller);
    const other = await money.requester(await money.secondSession(teller));
    const key = randomUUID();
    const service = money.service();
    const results = await Promise.all([
      settle(service.register(requester, key, deposit(account.id, 5))),
      settle(service.register(other, key, deposit(account.id, 5))),
      settle(service.register(requester, key, deposit(account.id, 6))),
    ]);
    const records = await money.operations();
    expect(records).toHaveLength(1);
    const winner = records[0];
    for (const result of results) {
      if (result.ok) expect(result.value.operation.id).toBe(String(winner?.['_id']));
      else {
        expect(['IDEMPOTENCY_KEY_CONFLICT', 'CONCURRENT_MODIFICATION']).toContain(
          (result.error as { code?: string }).code,
        );
      }
    }
  });
});

describe('T-OPS-02, 06 registration precedes execution; final rejections', () => {
  it('refuses API-25 to 27 for an unregistered key; the employee then registers it and it works', async () => {
    const teller = await money.teller();
    const account = await money.account(500n);
    const key = randomUUID();
    const body = {
      sourceAccountId: account.id,
      amountMinor: 100,
      description: 'Synthetic withdrawal',
    };
    expect(codeOf(await money.execute(teller.token, 'withdraw', key, body))).toBe(
      'OPERATION_NOT_REGISTERED',
    );
    expect(await money.operations()).toHaveLength(0);
    await money.register(teller.token, key, withdrawal(account.id, 100));
    expect((await money.execute(teller.token, 'withdraw', key, body)).status).toBe(201);
  });

  it('closes the record only for a definitive rejection; non-final answers leave it pending', async () => {
    const teller = await money.teller();
    const account = await money.account(10n);
    const { registration } = await money.move(teller, withdrawal(account.id, 100));
    const id = operationOf(registration).id;
    expect(await money.operations()).toMatchObject([
      { status: 'rejected', rejectionCode: 'INSUFFICIENT_BALANCE' },
    ]);
    // The stored rejection is replayed by key and by ID; the record never changes again.
    const resolvedAt: unknown = (await money.operations())[0]?.['resolvedAt'];
    expect(codeOf(await money.executeById(teller.token, id))).toBe('INSUFFICIENT_BALANCE');
    expect(codeOf(await money.cancelById(teller.token, id))).toBe('OK');
    expect(await money.operations()).toMatchObject([{ status: 'rejected', resolvedAt }]);
    expect(await money.pending(teller.token)).toBeNull();

    // A refusal that is not final (FORBIDDEN) keeps a new operation pending.
    const second = await money.register(teller.token, randomUUID(), deposit(account.id, 5));
    await money.setPermissions(teller, ['accounts.view']);
    expect(codeOf(await money.executeById(teller.token, operationOf(second).id))).toBe('FORBIDDEN');
    expect(await money.pending(teller.token)).toMatchObject({ status: 'pending' });
  });
});

describe('T-OPS-07 owner only (FD-03)', () => {
  it('hides, and refuses to execute or cancel, another employee’s operation: not found', async () => {
    const owner = await money.teller();
    const other = await money.teller();
    const account = await money.account(1_000n);
    const id = operationOf(
      await money.register(owner.token, randomUUID(), withdrawal(account.id, 5)),
    ).id;
    expect(await money.pending(other.token)).toBeNull();
    for (const response of [
      await money.executeById(other.token, id),
      await money.cancelById(other.token, id),
    ]) {
      expect(response.status).toBe(404);
      expect(errorOf(response)).toMatchObject({ code: 'OPERATION_NOT_FOUND' });
    }
    expect(await money.operations()).toMatchObject([{ status: 'pending' }]);
  });

  it('scopes keys to the employee: another employee’s key is never found', async () => {
    const owner = await money.teller();
    const other = await money.teller();
    const account = await money.account(1_000n);
    const key = randomUUID();
    await money.register(owner.token, key, withdrawal(account.id, 5));
    // Cancelling "that" key as another employee writes the other employee's own tombstone.
    const cancelled = await money.cancelByKey(other.token, key);
    expect(operationOf(cancelled)).toMatchObject({ status: 'cancelled', operation: null });
    expect(await money.pending(owner.token)).toMatchObject({ status: 'pending' });
    const executed = await money.execute(other.token, 'withdraw', key, {
      sourceAccountId: account.id,
      amountMinor: 5,
      description: 'Synthetic withdrawal',
    });
    expect(codeOf(executed)).toBe('OPERATION_CANCELLED');
  });

  it('answers a malformed or unknown operation ID as validation error or not found', async () => {
    const teller = await money.teller();
    expect(codeOf(await money.executeById(teller.token, 'not-an-id'))).toBe('VALIDATION_ERROR');
    expect(codeOf(await money.cancelById(teller.token, new Types.ObjectId().toHexString()))).toBe(
      'OPERATION_NOT_FOUND',
    );
  });
});

describe('T-OPS-08 permission revoked during recovery (S13)', () => {
  it('refuses the execution but still allows the cancellation', async () => {
    const teller = await money.teller();
    const account = await money.account(1_000n);
    const id = operationOf(
      await money.register(teller.token, randomUUID(), withdrawal(account.id, 5)),
    ).id;
    await money.setPermissions(teller, []);
    expect(codeOf(await money.executeById(teller.token, id))).toBe('FORBIDDEN');
    const cancelled = await money.cancelById(teller.token, id);
    expect(cancelled.status).toBe(200);
    expect(operationOf(cancelled)).toMatchObject({ status: 'cancelled' });
    // Without accounts.view the answer carries no account number.
    expect(operationOf(cancelled).source).toStrictEqual({ id: account.id });
    expect(await money.balance(account.accountId)).toBe(1_000n);
  });

  it('refuses everything after the session is revoked', async () => {
    const teller = await money.teller();
    const account = await money.account(1_000n);
    const id = operationOf(
      await money.register(teller.token, randomUUID(), withdrawal(account.id, 5)),
    ).id;
    await data
      .raw('sessions')
      .updateOne(
        { _id: new Types.ObjectId(teller.sessionId) },
        { $set: { revokedAt: new Date(), revokedReason: 'logout' } },
      );
    expect(codeOf(await money.executeById(teller.token, id))).toBe('SESSION_REVOKED');
    expect(codeOf(await money.cancelById(teller.token, id))).toBe('SESSION_REVOKED');
    expect(await money.operations()).toMatchObject([{ status: 'pending' }]);
  });
});

describe('T-OPS-12 a deactivated employee’s pending operation stays inert (FD-03 b, S14)', () => {
  it('cannot execute while deactivated and is shown again after reactivation', async () => {
    const teller = await money.teller();
    const account = await money.account(1_000n);
    const id = operationOf(
      await money.register(teller.token, randomUUID(), withdrawal(account.id, 5)),
    ).id;
    await data
      .raw('employees')
      .updateOne({ _id: teller.employeeId }, { $set: { status: 'inactive' } });
    // No session of an inactive employee is usable: nothing can execute it.
    expect(codeOf(await money.executeById(teller.token, id))).toBe('SESSION_REVOKED');
    // Another employee cannot resolve it either.
    const supervisor = await money.teller();
    expect(codeOf(await money.cancelById(supervisor.token, id))).toBe('OPERATION_NOT_FOUND');
    expect(await money.operations()).toMatchObject([{ status: 'pending' }]);
    expect(await money.balance(account.accountId)).toBe(1_000n);

    // Reactivated: listed at the next sign-in, executes only by an explicit request.
    await data
      .raw('employees')
      .updateOne({ _id: teller.employeeId }, { $set: { status: 'active' } });
    const again = await money.secondSession(teller);
    expect(await money.pending(again.token)).toMatchObject({ id, status: 'pending' });
    expect((await money.executeById(again.token, id)).status).toBe(201);
    expect(await money.balance(account.accountId)).toBe(995n);
  });
});

describe('T-OPS-09, 10, 13 cancellation (API-54, 55)', () => {
  it('cancels a pending operation with an audit entry that has no key, idempotently', async () => {
    const teller = await money.teller();
    const account = await money.account(1_000n);
    const id = operationOf(
      await money.register(teller.token, randomUUID(), withdrawal(account.id, 5)),
    ).id;
    const first = await money.cancelById(teller.token, id);
    expect(first.status).toBe(200);
    expect(operationOf(first)).toMatchObject({ id, status: 'cancelled' });
    expect(operationOf(first).resolvedAt).not.toBeNull();
    const second = await money.cancelById(teller.token, id);
    expect(operationOf(second)).toStrictEqual(operationOf(first));
    const audits = await data.raw('auditLogs').find({ action: 'transaction.cancelled' }).toArray();
    expect(audits).toHaveLength(1);
    expect(audits[0]).toMatchObject({
      entityType: 'FinancialOperation',
      employeeId: teller.employeeId,
      changes: { status: { from: 'pending', to: 'cancelled' } },
    });
    expect(String(audits[0]?.['entityId'])).toBe(id);
    expect(JSON.stringify(audits)).not.toMatch(/idempotency|fingerprint/i);
    // A delayed execution after the cancellation does nothing (S18, T-OPS-09).
    expect(codeOf(await money.executeById(teller.token, id))).toBe('OPERATION_CANCELLED');
    expect(await money.balance(account.accountId)).toBe(1_000n);
  });

  it('answers an executed operation unchanged: a cancellation never reverses money', async () => {
    const teller = await money.teller();
    const account = await money.account();
    const { registration } = await money.move(teller, deposit(account.id, 300));
    const id = operationOf(registration).id;
    const response = await money.cancelById(teller.token, id);
    expect(response.status).toBe(200);
    expect(operationOf(response)).toMatchObject({
      status: 'executed',
      transaction: { id: expect.any(String) as unknown },
    });
    expect(await money.balance(account.accountId)).toBe(300n);
    expect(await data.raw('auditLogs').countDocuments({ action: 'transaction.cancelled' })).toBe(0);
  });

  it('cancels by key: the existing record, or a tombstone for an unknown key', async () => {
    const teller = await money.teller();
    const account = await money.account();
    const key = randomUUID();
    const registered = operationOf(await money.register(teller.token, key, deposit(account.id, 9)));
    const cancelled = operationOf(await money.cancelByKey(teller.token, key));
    expect(cancelled).toMatchObject({
      id: registered.id,
      status: 'cancelled',
      operation: 'deposit',
    });

    const unknown = randomUUID();
    const tombstone = await money.cancelByKey(teller.token, unknown);
    expect(operationOf(tombstone)).toStrictEqual({
      id: expect.any(String) as unknown,
      operation: null,
      amountMinor: null,
      currency: null,
      description: null,
      status: 'cancelled',
      createdAt: expect.any(String) as unknown,
      resolvedAt: expect.any(String) as unknown,
    });
    // Idempotent: the same tombstone again.
    expect(operationOf(await money.cancelByKey(teller.token, unknown)).id).toBe(
      operationOf(tombstone).id,
    );
    expect(await data.raw('auditLogs').countDocuments({ action: 'transaction.cancelled' })).toBe(2);
  });

  it('needs only authentication: an employee without any permission cancels their own', async () => {
    const teller = await money.teller([]);
    const response = await money.cancelByKey(teller.token, randomUUID());
    expect(response.status).toBe(200);
  });
});

describe('the permission matrix of API-51 to 55', () => {
  it('requires the operation permission to register and execute, nothing to list or cancel', async () => {
    const none = await money.teller([]);
    const account = await money.account(1_000n);
    expect(codeOf(await money.register(none.token, randomUUID(), deposit(account.id, 1)))).toBe(
      'FORBIDDEN',
    );
    expect(await money.pending(none.token)).toBeNull();
    expect(codeOf(await money.cancelByKey(none.token, randomUUID()))).toBe('OK');
    expect(await money.operations()).toMatchObject([{ status: 'cancelled', operation: null }]);
  });

  it('refuses every operation endpoint without a token', async () => {
    const id = new Types.ObjectId().toHexString();
    for (const [method, path] of [
      ['post', '/transactions/operations'],
      ['get', '/transactions/operations/pending'],
      ['post', '/transactions/operations/cancel'],
      ['post', `/transactions/operations/${id}/execute`],
      ['post', `/transactions/operations/${id}/cancel`],
    ] as const) {
      expect(codeOf(await money.call(method, path, 'not-a-token'))).toBe('UNAUTHENTICATED');
    }
  });
});

describe('the financialOperations validator and guard rails (08 §4.10)', () => {
  // Raw records without a ledger are not real operations: removed before the invariants.
  afterEach(async () => {
    await data.raw('financialOperations').deleteMany({});
  });

  const insert = (overrides: Record<string, unknown>) =>
    data.raw('financialOperations').insertOne(operationDocument(overrides));
  const invalid = { code: 121 };

  it.each([
    ['an executed record without its transaction', { status: 'executed', resolvedAt: new Date() }],
    ['a pending record with a resolution time', { resolvedAt: new Date() }],
    ['a pending record with a transaction', { transactionId: newId() }],
    ['a rejected record without a code', { status: 'rejected', resolvedAt: new Date() }],
    ['a pending record with a rejection code', { rejectionCode: 'INSUFFICIENT_BALANCE' }],
    [
      'an unknown rejection code',
      { status: 'rejected', rejectionCode: 'FORBIDDEN', resolvedAt: new Date() },
    ],
    ['a deposit with a source', { sourceAccountId: newId() }],
    ['a withdrawal without a source', { operation: 'withdrawal', destinationAccountId: null }],
    [
      'a transfer to the same account',
      (() => {
        const same = newId();
        return { operation: 'transfer', sourceAccountId: same, destinationAccountId: same };
      })(),
    ],
    ['an amount above the limit', { amountMinor: 100_000_001n }],
    ['a zero amount', { amountMinor: 0n }],
    ['an amount as a double', { amountMinor: 5 }],
    ['another currency', { currency: 'USD' }],
    [
      'a pending tombstone',
      {
        operation: null,
        requestFingerprint: null,
        amountMinor: null,
        currency: null,
        description: null,
        destinationAccountId: null,
      },
    ],
    [
      'a tombstone with a payload',
      { operation: null, status: 'cancelled', resolvedAt: new Date() },
    ],
    ['an unknown field', { note: 'x' }],
    ['an uppercase key', { idempotencyKey: randomUUID().toUpperCase() }],
  ])('refuses %s', async (_label, overrides) => {
    await expect(insert(overrides)).rejects.toMatchObject(invalid);
  });

  it.each([
    ['a pending deposit', {}],
    ['a pending transfer', { operation: 'transfer', sourceAccountId: newId() }],
    ['an executed record', { status: 'executed', transactionId: newId(), resolvedAt: new Date() }],
    [
      'a rejected record',
      { status: 'rejected', rejectionCode: 'ACCOUNT_NOT_ACTIVE', resolvedAt: new Date() },
    ],
    [
      'a tombstone',
      {
        operation: null,
        requestFingerprint: null,
        amountMinor: null,
        currency: null,
        description: null,
        destinationAccountId: null,
        status: 'cancelled',
        resolvedAt: new Date(),
      },
    ],
  ])('accepts %s', async (_label, overrides) => {
    await expect(insert(overrides)).resolves.toBeDefined();
  });

  it('refuses through Mongoose any update not conditional on pending, and any deletion', async () => {
    await expect(
      FinancialOperationModel.updateOne({ status: 'executed' }, { $set: { status: 'pending' } }),
    ).rejects.toBeInstanceOf(OperationTransitionViolation);
    await expect(
      FinancialOperationModel.updateOne({}, { $set: { status: 'cancelled' } }),
    ).rejects.toBeInstanceOf(OperationTransitionViolation);
    await expect(FinancialOperationModel.deleteOne({})).rejects.toBeInstanceOf(
      OperationTransitionViolation,
    );
    await expect(FinancialOperationModel.deleteMany({})).rejects.toBeInstanceOf(
      OperationTransitionViolation,
    );
  });
});
