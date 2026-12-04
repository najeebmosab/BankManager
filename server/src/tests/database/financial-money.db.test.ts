/**
 * Deposit, withdrawal, and transfer over HTTP on the real replica set (Stage 08):
 * T-FIN-01 to 10, 17, 21, 22, 25, 26, the error contract of 10 §6, the audit entries
 * (BR-AUD-01 to 03), and the invariants INV-01 to INV-10 after every case. Every money
 * request is registered (API-51) and then executed by key (API-25 to 27). All data is
 * synthetic.
 */
import { randomUUID } from 'node:crypto';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { inspectRoutes } from '../support/route-walker.js';
import { errorOf } from '../support/auth-requests.js';
import { buildTestApp } from '../test-app.js';
import { type AuthApp, authData, startAuthApp } from './support/auth.js';
import {
  assertLedgerUnchanged,
  codeOf,
  deposit,
  financialTools,
  MONEY_KEYS,
  operationOf,
  transactionOf,
  transfer,
  withdrawal,
} from './support/financial.js';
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

describe('T-FIN-01, 03, 05 successful movements', () => {
  it('deposits exactly, with its snapshot, ledger record, audit entry, and executed record', async () => {
    const teller = await money.teller();
    const account = await money.account(1_000n);
    const { registration, execution } = await money.move(teller, deposit(account.id, 2_550));

    expect(registration.status).toBe(201);
    expect(registration.headers['idempotent-replayed']).toBeUndefined();
    expect(operationOf(registration)).toMatchObject({ status: 'pending', amountMinor: 2_550 });
    expect(execution.status).toBe(201);
    expect(execution.headers['idempotent-replayed']).toBeUndefined();
    const transaction = transactionOf(execution);
    expect(transaction).toMatchObject({
      type: 'deposit',
      amountMinor: 2_550,
      balanceSnapshots: [{ accountId: account.id, beforeMinor: 1_000, afterMinor: 3_550 }],
    });
    expect(transaction.transactionNumber).toMatch(/^TRX-[0-9A-HJKMNP-TV-Z]{8}$/);
    expect(await money.balance(account.accountId)).toBe(3_550n);

    const [record] = await money.operations();
    expect(record).toMatchObject({ status: 'executed', rejectionCode: null });
    expect(String(record?.['transactionId'])).toBe(transaction.id);
    const audits = await money.moneyAudits();
    expect(audits).toHaveLength(1);
    expect(audits[0]).toMatchObject({
      action: 'transaction.deposit',
      entityType: 'Transaction',
      employeeId: teller.employeeId,
      changes: {
        transactionNumber: { to: transaction.transactionNumber },
        destinationAccountId: { to: account.id },
        amountMinor: { to: '2550' },
      },
    });
    // BR-AUD-03: no key or fingerprint in the audit entry.
    expect(JSON.stringify(audits)).not.toMatch(/idempotency|fingerprint/i);
    // The customer's coordination field was written, its edit version was not (08 §7).
    const customer = await data.raw('customers').findOne({ _id: account.customerId });
    expect(customer).toMatchObject({ activityVersion: 1 });
    expect(customer?.['updatedAt']).toStrictEqual(new Date('2026-01-15T10:00:00.000Z'));
  });

  it('withdraws exactly and never below zero', async () => {
    const teller = await money.teller();
    const account = await money.account(10_000n);
    const { execution } = await money.move(teller, withdrawal(account.id, 10_000));
    expect(execution.status).toBe(201);
    expect(transactionOf(execution).balanceSnapshots).toStrictEqual([
      { accountId: account.id, beforeMinor: 10_000, afterMinor: 0 },
    ]);
    expect(await money.balance(account.accountId)).toBe(0n);
    expect((await money.moneyAudits())[0]).toMatchObject({ action: 'transaction.withdrawal' });
  });

  it.each(['lower', 'higher'])(
    'transfers and conserves the total when the destination ID is %s (review H1)',
    async (order) => {
      const teller = await money.teller();
      const first = await money.account(5_000n);
      const second = await money.account(700n);
      const [source, destination] = order === 'lower' ? [second, first] : [first, second];
      const sourceBefore = await money.balance(source.accountId);
      const destinationBefore = await money.balance(destination.accountId);
      const { execution } = await money.move(teller, transfer(source.id, destination.id, 600));
      expect(execution.status).toBe(201);
      // The source snapshot comes first, whatever the write order.
      expect(transactionOf(execution).balanceSnapshots?.map((s) => s.accountId)).toStrictEqual([
        source.id,
        destination.id,
      ]);
      expect(await money.balance(source.accountId)).toBe(sourceBefore - 600n);
      expect(await money.balance(destination.accountId)).toBe(destinationBefore + 600n);
      expect((await money.moneyAudits())[0]).toMatchObject({
        action: 'transaction.transfer',
        changes: {
          sourceAccountId: { to: source.id },
          destinationAccountId: { to: destination.id },
          amountMinor: { to: '600' },
        },
      });
    },
  );

  it('allows a transfer between two accounts of the same customer (BR-FIN-07)', async () => {
    const teller = await money.teller();
    const first = await money.account(900n);
    const second = await money.account(0n, { customerId: first.customerId });
    const { execution } = await money.move(teller, transfer(first.id, second.id, 900));
    expect(execution.status).toBe(201);
    // One customer, written once.
    const customer = await data.raw('customers').findOne({ _id: first.customerId });
    expect(customer).toMatchObject({ activityVersion: 1 });
  });

  it('omits the balance snapshots for an actor without accounts.view (10 §2)', async () => {
    const teller = await money.teller(['transactions.deposit']);
    const account = await money.account();
    const { execution } = await money.move(teller, deposit(account.id, 100));
    expect(execution.status).toBe(201);
    expect(transactionOf(execution).balanceSnapshots).toBeUndefined();
    const registration = await money.register(teller.token, randomUUID(), deposit(account.id, 1));
    // Account numbers in an operation also need accounts.view.
    expect(operationOf(registration).destination).toStrictEqual({ id: account.id });
  });
});

describe('T-FIN-02, 17, 21, 23 amounts', () => {
  it.each([0, -1, 1.5, '100', 2 ** 53, Number.NaN, null])(
    'refuses %s at registration and execution, storing nothing',
    async (amountMinor) => {
      const teller = await money.teller();
      const account = await money.account(1_000n);
      const before = await money.state();
      const body = { destinationAccountId: account.id, amountMinor, description: 'Synthetic' };
      const key = randomUUID();
      expect(
        codeOf(await money.register(teller.token, key, { operation: 'deposit', ...body })),
      ).toBe('VALIDATION_ERROR');
      expect(codeOf(await money.execute(teller.token, 'deposit', key, body))).toBe(
        'VALIDATION_ERROR',
      );
      expect(await money.state()).toStrictEqual(before);
      expect(await money.operations()).toHaveLength(0);
    },
  );

  it('accepts exactly 100,000,000 agorot and refuses one more with AMOUNT_EXCEEDS_LIMIT (T-FIN-21)', async () => {
    const teller = await money.teller();
    const account = await money.account();
    const over = await money.register(teller.token, randomUUID(), deposit(account.id, 100_000_001));
    expect(over.status).toBe(422);
    expect(errorOf(over)).toMatchObject({
      code: 'AMOUNT_EXCEEDS_LIMIT',
      message: 'The amount exceeds the transaction limit.',
    });
    expect(await money.operations()).toHaveLength(0);
    const { execution } = await money.move(teller, deposit(account.id, 100_000_000));
    expect(execution.status).toBe(201);
    expect(await money.balance(account.accountId)).toBe(100_000_000n);
  });

  it('refuses an over-limit amount at execution as well, before any lookup', async () => {
    const teller = await money.teller();
    const account = await money.account();
    const response = await money.execute(teller.token, 'deposit', randomUUID(), {
      destinationAccountId: account.id,
      amountMinor: 100_000_001,
      description: 'Synthetic',
    });
    expect(codeOf(response)).toBe('AMOUNT_EXCEEDS_LIMIT');
  });

  it('accepts a destination of exactly 1,000,000,000 and rejects the whole transfer above it (T-FIN-22)', async () => {
    const teller = await money.teller();
    const full = await money.account(999_999_000n);
    const source = await money.account(5_000n);
    const exact = await money.move(teller, transfer(source.id, full.id, 1_000));
    expect(exact.execution.status).toBe(201);
    expect(await money.balance(full.accountId)).toBe(1_000_000_000n);

    const before = await money.state();
    const above = await money.move(teller, transfer(source.id, full.id, 1));
    expect(above.execution.status).toBe(422);
    expect(errorOf(above.execution)).toMatchObject({
      code: 'BALANCE_LIMIT_EXCEEDED',
      message: 'The operation would take the account above its balance limit.',
    });
    // The whole operation is refused: the source kept its money (INV-06).
    expect(await money.state()).toStrictEqual(before);
    const deposited = await money.move(teller, deposit(full.id, 1));
    expect(codeOf(deposited.execution)).toBe('BALANCE_LIMIT_EXCEEDED');
  });

  it('normalizes the description (NFC, trimmed) and refuses one that is empty or too long', async () => {
    const teller = await money.teller();
    const account = await money.account();
    const composed = await money.register(teller.token, randomUUID(), {
      ...deposit(account.id, 5),
      description: '  Café  ',
    });
    expect(operationOf(composed)).toMatchObject({ description: 'Café' });
    await money.cancelById(teller.token, operationOf(composed).id);
    for (const description of ['   ', 'x'.repeat(201)]) {
      const refused = await money.register(teller.token, randomUUID(), {
        ...deposit(account.id, 5),
        description,
      });
      expect(codeOf(refused)).toBe('VALIDATION_ERROR');
    }
  });

  it('refuses unknown fields, a currency, a balance, or a status in the body', async () => {
    const teller = await money.teller();
    const account = await money.account();
    for (const extra of [{ currency: 'ILS' }, { balanceMinor: 5 }, { status: 'executed' }]) {
      const response = await money.register(teller.token, randomUUID(), {
        ...deposit(account.id, 5),
        ...extra,
      });
      expect(codeOf(response)).toBe('VALIDATION_ERROR');
    }
    expect(await money.operations()).toHaveLength(0);
  });
});

describe('T-FIN-04, 06, 07, 08, 26 definitive rejections (R4)', () => {
  it('rejects an insufficient balance without a figure, closes the record, and moves nothing', async () => {
    const teller = await money.teller();
    const account = await money.account(499n);
    const before = await money.state();
    const { execution, key } = await money.move(teller, withdrawal(account.id, 500));
    expect(execution.status).toBe(422);
    expect(errorOf(execution)).toMatchObject({
      code: 'INSUFFICIENT_BALANCE',
      message: 'Insufficient account balance.',
    });
    expect(execution.text).not.toMatch(/499|500/);
    expect(await money.state()).toStrictEqual(before);
    expect(await money.operations()).toMatchObject([
      { status: 'rejected', rejectionCode: 'INSUFFICIENT_BALANCE', transactionId: null },
    ]);
    // The rejection is final for this key, even after the account is funded (amended
    // BR-IDM-03); a new key works.
    await money.move(await money.teller(), deposit(account.id, 1_000));
    const again = await money.execute(teller.token, 'withdraw', key, {
      sourceAccountId: account.id,
      amountMinor: 500,
      description: 'Synthetic withdrawal',
    });
    expect(codeOf(again)).toBe('INSUFFICIENT_BALANCE');
    const fresh = await money.move(teller, withdrawal(account.id, 500));
    expect(fresh.execution.status).toBe(201);
  });

  it('refuses a transfer to the same account before anything is stored (T-FIN-06)', async () => {
    const teller = await money.teller();
    const account = await money.account(1_000n);
    const response = await money.register(
      teller.token,
      randomUUID(),
      transfer(account.id, account.id, 5),
    );
    expect(response.status).toBe(422);
    expect(errorOf(response)).toMatchObject({ code: 'SAME_ACCOUNT_TRANSFER' });
    expect(await money.operations()).toHaveLength(0);
  });

  it.each([
    ['frozen', 'active', 'ACCOUNT_NOT_ACTIVE'],
    ['closed', 'active', 'ACCOUNT_NOT_ACTIVE'],
    ['active', 'suspended', 'CUSTOMER_NOT_ACTIVE'],
    ['active', 'inactive', 'CUSTOMER_NOT_ACTIVE'],
  ] as const)(
    'rejects every operation and side for an account %s of a customer %s (T-FIN-07, 08, 26)',
    async (status, customerStatus, code) => {
      const teller = await money.teller();
      const blocked = await money.account(0n, { status, customerStatus });
      const healthy = await money.account(10_000n);
      const requests = [
        deposit(blocked.id, 100),
        withdrawal(blocked.id, 100),
        transfer(blocked.id, healthy.id, 100),
        transfer(healthy.id, blocked.id, 100),
      ];
      for (const body of requests) {
        const before = await money.state();
        const { execution } = await money.move(teller, body);
        expect(codeOf(execution), JSON.stringify(body)).toBe(code);
        expect(await money.state()).toStrictEqual(before);
      }
      const records = await money.operations();
      expect(records.every((record) => record['status'] === 'rejected')).toBe(true);
      expect(records.every((record) => record['rejectionCode'] === code)).toBe(true);
    },
  );

  it('rejects an unknown account with ACCOUNT_NOT_FOUND and closes the record', async () => {
    const teller = await money.teller();
    const { execution } = await money.move(teller, deposit('0123456789abcdef01234567', 100));
    expect(execution.status).toBe(404);
    expect(errorOf(execution)).toMatchObject({ code: 'ACCOUNT_NOT_FOUND' });
    expect(await money.operations()).toMatchObject([
      { status: 'rejected', rejectionCode: 'ACCOUNT_NOT_FOUND' },
    ]);
  });

  it('decides in a fixed order: account existence, status, customer, funds, limit', async () => {
    const teller = await money.teller();
    const frozenPoor = await money.account(0n, { status: 'frozen', customerStatus: 'suspended' });
    const { execution } = await money.move(teller, withdrawal(frozenPoor.id, 100));
    expect(codeOf(execution)).toBe('ACCOUNT_NOT_ACTIVE');
    const suspendedPoor = await money.account(0n, { customerStatus: 'suspended' });
    const second = await money.move(teller, withdrawal(suspendedPoor.id, 100));
    expect(codeOf(second.execution)).toBe('CUSTOMER_NOT_ACTIVE');
  });
});

describe('T-FIN-09, 10 idempotency', () => {
  it('replays the original transaction with the replay header, even after a state change', async () => {
    const teller = await money.teller();
    const account = await money.account(1_000n);
    const { execution, key } = await money.move(teller, withdrawal(account.id, 400));
    const original = transactionOf(execution);
    await data
      .raw('accounts')
      .updateOne({ _id: account.accountId }, { $set: { status: 'frozen' } });

    const replay = await money.execute(teller.token, 'withdraw', key, {
      sourceAccountId: account.id,
      amountMinor: 400,
      description: 'Synthetic withdrawal',
    });
    expect(replay.status).toBe(201);
    expect(replay.headers['idempotent-replayed']).toBe('true');
    expect(transactionOf(replay)).toStrictEqual(original);
    // A repeated registration answers the executed record, not a new intent.
    const registered = await money.register(teller.token, key, withdrawal(account.id, 400));
    expect(registered.status).toBe(201);
    expect(registered.headers['idempotent-replayed']).toBe('true');
    expect(operationOf(registered)).toMatchObject({
      status: 'executed',
      transaction: { id: original.id, transactionNumber: original.transactionNumber },
    });
    expect(await money.ledger()).toHaveLength(1);
    expect(await money.balance(account.accountId)).toBe(600n);
  });

  it('requires the operation permission for a replay (BR-IDM-04)', async () => {
    const teller = await money.teller();
    const account = await money.account();
    const { key } = await money.move(teller, deposit(account.id, 100));
    await money.setPermissions(teller, ['transactions.withdraw']);
    const replay = await money.execute(teller.token, 'deposit', key, {
      destinationAccountId: account.id,
      amountMinor: 100,
      description: 'Synthetic deposit',
    });
    expect(codeOf(replay)).toBe('FORBIDDEN');
  });

  it('answers IDEMPOTENCY_KEY_CONFLICT for another payload, another operation, or another field', async () => {
    const teller = await money.teller();
    const account = await money.account(1_000n);
    const other = await money.account();
    const key = randomUUID();
    expect((await money.register(teller.token, key, deposit(account.id, 100))).status).toBe(201);
    const variants = [
      deposit(account.id, 101),
      deposit(other.id, 100),
      { ...deposit(account.id, 100), description: 'Another description' },
      withdrawal(account.id, 100),
    ];
    for (const body of variants) {
      const response = await money.register(teller.token, key, body);
      expect(codeOf(response)).toBe('IDEMPOTENCY_KEY_CONFLICT');
    }
    const executed = await money.execute(teller.token, 'deposit', key, {
      destinationAccountId: account.id,
      amountMinor: 101,
      description: 'Synthetic deposit',
    });
    expect(codeOf(executed)).toBe('IDEMPOTENCY_KEY_CONFLICT');
    // The registered operation is unchanged and still pending.
    expect(await money.operations()).toMatchObject([{ status: 'pending', amountMinor: 100n }]);
    expect(await money.ledger()).toHaveLength(0);
  });

  it('treats a key case-insensitively and keys of different employees independently', async () => {
    const first = await money.teller();
    const second = await money.teller();
    const account = await money.account();
    const key = randomUUID();
    await money.move(first, deposit(account.id, 100), key);
    const upper = await money.execute(first.token, 'deposit', key.toUpperCase(), {
      destinationAccountId: account.id,
      amountMinor: 100,
      description: 'Synthetic deposit',
    });
    expect(upper.headers['idempotent-replayed']).toBe('true');
    const { execution } = await money.move(second, deposit(account.id, 100), key);
    expect(execution.status).toBe(201);
    expect(execution.headers['idempotent-replayed']).toBeUndefined();
    expect(await money.balance(account.accountId)).toBe(200n);
  });

  it.each([
    ['missing', undefined, 'IDEMPOTENCY_KEY_REQUIRED'],
    ['empty', '', 'IDEMPOTENCY_KEY_REQUIRED'],
    ['malformed', 'not-a-uuid', 'VALIDATION_ERROR'],
  ])('refuses a %s key on every keyed endpoint', async (_label, key, code) => {
    const teller = await money.teller();
    const account = await money.account(1_000n);
    const body = { destinationAccountId: account.id, amountMinor: 5, description: 'Synthetic' };
    const answers = [
      await money.call('post', '/transactions/operations', teller.token, {
        body: { operation: 'deposit', ...body },
        ...(key === undefined ? {} : { key }),
      }),
      await money.call('post', '/transactions/deposit', teller.token, {
        body,
        ...(key === undefined ? {} : { key }),
      }),
      await money.call('post', '/transactions/operations/cancel', teller.token, {
        ...(key === undefined ? {} : { key }),
      }),
    ];
    for (const answer of answers) {
      expect(answer.status).toBe(400);
      expect(errorOf(answer).code).toBe(code);
    }
    expect(await money.operations()).toHaveLength(0);
  });

  it('refuses an execution of a key that was never registered (R2) and moves nothing', async () => {
    const teller = await money.teller();
    const account = await money.account(1_000n);
    const before = await money.state();
    const response = await money.execute(teller.token, 'withdraw', randomUUID(), {
      sourceAccountId: account.id,
      amountMinor: 5,
      description: 'Synthetic',
    });
    expect(response.status).toBe(409);
    expect(errorOf(response).code).toBe('OPERATION_NOT_REGISTERED');
    expect(await money.state()).toStrictEqual(before);
  });
});

describe('T-FIN-25 the ledger is append-only', () => {
  it('has no route that modifies or deletes a transaction or an operation record', () => {
    const { app: built } = buildTestApp({ NODE_ENV: 'production' });
    const writes = inspectRoutes(built)
      .routes.filter(({ path }) => path.startsWith('/transactions'))
      .filter(({ method }) => method !== 'get' && method !== 'post');
    expect(writes).toStrictEqual([]);
  });

  it('keeps every earlier record unchanged through later movements (INV-10)', async () => {
    const teller = await money.teller();
    const account = await money.account(10_000n);
    await money.move(teller, withdrawal(account.id, 100));
    const earlier = await money.ledger();
    await money.move(teller, deposit(account.id, 50));
    await money.move(teller, withdrawal(account.id, 9_999));
    await assertLedgerUnchanged(data, earlier);
  });

  it('corrects a movement only with a new compensating movement (BR-FIN-09)', async () => {
    const teller = await money.teller();
    const account = await money.account();
    await money.move(teller, deposit(account.id, 300));
    await money.move(teller, {
      ...withdrawal(account.id, 300),
      description: 'Correction of a mistaken deposit',
    });
    expect(await money.ledger()).toHaveLength(2);
    expect(await money.balance(account.accountId)).toBe(0n);
  });
});

describe('the money permission of each operation', () => {
  it.each([
    ['transactions.deposit', 'deposit'],
    ['transactions.withdraw', 'withdrawal'],
    ['transactions.transfer', 'transfer'],
  ] as const)('%s alone allows exactly the %s', async (key, allowed) => {
    const teller = await money.teller([key]);
    const first = await money.account(10_000n);
    const second = await money.account(10_000n);
    const bodies = {
      deposit: deposit(first.id, 1),
      withdrawal: withdrawal(first.id, 1),
      transfer: transfer(first.id, second.id, 1),
    };
    for (const [operation, body] of Object.entries(bodies)) {
      const registration = await money.register(teller.token, randomUUID(), body);
      expect(codeOf(registration), operation).toBe(operation === allowed ? 'OK' : 'FORBIDDEN');
      if (operation === allowed) {
        await money.cancelById(teller.token, operationOf(registration).id);
      }
    }
  });

  it('refuses API-25 to 27 by route without the permission, before reading anything', async () => {
    const teller = await money.teller(MONEY_KEYS.filter((key) => !key.startsWith('transactions.')));
    for (const path of ['deposit', 'withdraw', 'transfer'] as const) {
      const response = await money.execute(teller.token, path, randomUUID(), {});
      expect(codeOf(response)).toBe('FORBIDDEN');
    }
  });
});
