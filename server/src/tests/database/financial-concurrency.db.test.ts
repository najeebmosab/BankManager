/**
 * Financial concurrency, rollback, and unknown outcomes on the real replica set
 * (Stage 08): T-FIN-11 to 16, 19, 24, review findings H1 and H2, T-OPS-03, and the
 * invariants INV-01 to INV-10 after every case. Orderings are fixed with the service's
 * test checkpoint (E8-10) and gates; nothing relies on timing. All data is synthetic.
 */
import { randomUUID } from 'node:crypto';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { AccountModel } from '../../modules/accounts/account.model.js';
import { createAccountService } from '../../modules/accounts/account.service.js';
import {
  nextUpdatedAt,
  replaceCustomerStatus,
} from '../../modules/customers/customer.coordination.js';
import {
  type ExecutionStep,
  FinancialIntegrityError,
} from '../../modules/transactions/financial.service.js';
import { odm, Types } from '../../shared/odm.js';
import { MAX_BODY_ATTEMPTS, runInTransaction } from '../../shared/transaction-runner.js';
import { type AuthApp, authData, startAuthApp } from './support/auth.js';
import { createGate, settle, type Settled } from './support/coordination.js';
import {
  codeOf,
  deposit,
  financialTools,
  type OperationRequest,
  operationOf,
  transfer,
  unknownCommit,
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

const codeOfSettled = (result: Settled<unknown>) =>
  result.ok ? 'OK' : ((result.error as { code?: string }).code ?? String(result.error));

/** Registers over HTTP and returns the key and the record ID. */
async function registered(token: string, body: OperationRequest, key = randomUUID()) {
  const response = await money.register(token, key, body);
  expect(response.status).toBe(201);
  return { key, id: operationOf(response).id, body };
}

describe('T-FIN-11 concurrent duplicates execute once', () => {
  it('executes one of five simultaneous duplicates; the others replay it', async () => {
    const teller = await money.teller();
    const account = await money.account(1_000n);
    const { key, body } = await registered(teller.token, withdrawal(account.id, 1_000));
    const requester = await money.requester(teller);
    const service = money.service();
    const results = await Promise.all(
      Array.from({ length: 5 }, () =>
        settle(service.executeByKey(requester, key, body, 'request-dup')),
      ),
    );
    // The first execution drained the account: no duplicate answers INSUFFICIENT_BALANCE.
    // The five share one session, which each writes, so a duplicate may run out of
    // attempts before the winner commits: it answers the non-final 409, never a
    // rejection, and its retry with the same key replays (BR-IDM-06, 07).
    const codes = results.map(codeOfSettled);
    for (const code of codes) expect(['OK', 'CONCURRENT_MODIFICATION']).toContain(code);
    const answers = results.flatMap((result) => (result.ok ? [result.value] : []));
    expect(answers.filter((answer) => !answer.replayed).length).toBeLessThanOrEqual(1);
    for (const result of results) {
      if (result.ok) continue;
      answers.push(await service.executeByKey(requester, key, body, 'request-retry'));
    }
    expect(answers).toHaveLength(5);
    expect(new Set(answers.map((answer) => answer.transaction.id)).size).toBe(1);
    expect(answers.filter((answer) => !answer.replayed)).toHaveLength(1);
    expect(await money.ledger()).toHaveLength(1);
    expect(await money.balance(account.accountId)).toBe(0n);
  });

  it('executes once when four sessions of the employee execute the same key at once', async () => {
    const teller = await money.teller();
    const account = await money.account(1_000n);
    const { key, body } = await registered(teller.token, withdrawal(account.id, 600));
    const requesters = await Promise.all(
      [teller, ...(await Promise.all([1, 2, 3].map(() => money.secondSession(teller))))].map(
        (session) => money.requester(session),
      ),
    );
    const service = money.service();
    const results = await Promise.all(
      requesters.map((requester) =>
        settle(service.executeByKey(requester, key, body, 'request-sessions')),
      ),
    );
    // Separate sessions do not serialize on the session document: the record write and
    // the ledger index decide; the losers replay or answer the non-final conflict.
    for (const result of results) {
      expect(['OK', 'CONCURRENT_MODIFICATION']).toContain(codeOfSettled(result));
    }
    const answers = results.flatMap((result) => (result.ok ? [result.value] : []));
    expect(answers.length).toBeGreaterThanOrEqual(1);
    expect(answers.filter((answer) => !answer.replayed).length).toBeLessThanOrEqual(1);
    expect(await money.ledger()).toHaveLength(1);
    expect(await money.balance(account.accountId)).toBe(400n);
  });

  it('executes once when the same operation is executed by key and by ID at once', async () => {
    const teller = await money.teller();
    const account = await money.account();
    const { key, id, body } = await registered(teller.token, deposit(account.id, 70));
    const requester = await money.requester(teller);
    const service = money.service();
    const [byKey, byId] = await Promise.all([
      settle(service.executeByKey(requester, key, body, 'request-key')),
      settle(service.executeById(requester, new Types.ObjectId(id), 'request-id')),
    ]);
    expect([codeOfSettled(byKey), codeOfSettled(byId)]).toStrictEqual(['OK', 'OK']);
    expect(await money.ledger()).toHaveLength(1);
    expect(await money.balance(account.accountId)).toBe(70n);
  });
});

describe('T-FIN-12, 13 concurrent movements never overdraw or lose updates', () => {
  it('lets only covered withdrawals of eight employees through, never below zero', async () => {
    const account = await money.account(1_000n);
    const tellers = await Promise.all(Array.from({ length: 8 }, () => money.teller()));
    const prepared: {
      requester: Awaited<ReturnType<typeof money.requester>>;
      key: string;
      id: string;
      body: OperationRequest;
    }[] = [];
    for (const teller of tellers) {
      prepared.push({
        requester: await money.requester(teller),
        ...(await registered(teller.token, withdrawal(account.id, 300))),
      });
    }
    const service = money.service();
    const results = await Promise.all(
      prepared.map(({ requester, key, body }) =>
        settle(service.executeByKey(requester, key, body, 'request-load')),
      ),
    );
    const codes = results.map(codeOfSettled);
    // At most 3 × 300 fit into 1,000; every other request is a definitive rejection, or
    // a non-final conflict after 5 attempts that leaves the record pending.
    for (const code of codes) {
      expect(['OK', 'INSUFFICIENT_BALANCE', 'CONCURRENT_MODIFICATION']).toContain(code);
    }
    const succeeded = codes.filter((code) => code === 'OK').length;
    expect(succeeded).toBeGreaterThanOrEqual(1);
    expect(succeeded).toBeLessThanOrEqual(3);
    if (!codes.includes('CONCURRENT_MODIFICATION')) expect(succeeded).toBe(3);
    expect(await money.balance(account.accountId)).toBe(1_000n - 300n * BigInt(succeeded));
    const records = await money.operations();
    for (const [index, code] of codes.entries()) {
      const record = records.find((entry) => String(entry['_id']) === prepared[index]?.id);
      const expected =
        code === 'OK' ? 'executed' : code === 'INSUFFICIENT_BALANCE' ? 'rejected' : 'pending';
      expect(record?.['status']).toBe(expected);
    }
  });

  it('applies opposing transfers between two accounts with bounded retries', async () => {
    const first = await money.account(10_000n);
    const second = await money.account(10_000n);
    const tellers = await Promise.all(Array.from({ length: 6 }, () => money.teller()));
    const attempts: number[] = [];
    const service = money.service({
      checkpoint: (step: ExecutionStep, attempt: number) => {
        if (step === 'record') attempts.push(attempt);
        return Promise.resolve();
      },
    });
    const jobs = [];
    for (const [index, teller] of tellers.entries()) {
      const body =
        index % 2 === 0 ? transfer(first.id, second.id, 700) : transfer(second.id, first.id, 300);
      const { key } = await registered(teller.token, body);
      jobs.push({ requester: await money.requester(teller), key, body });
    }
    const results = await Promise.all(
      jobs.map(({ requester, key, body }) =>
        settle(service.executeByKey(requester, key, body, 'request-opposing')),
      ),
    );
    const succeeded = results.filter((result) => result.ok).length;
    expect(succeeded).toBeGreaterThanOrEqual(1);
    expect(
      succeeded + results.filter((r) => codeOfSettled(r) === 'CONCURRENT_MODIFICATION').length,
    ).toBe(6);
    // Every conflicted operation is still pending and then executes exactly once by ID.
    for (const [index, result] of results.entries()) {
      if (result.ok) continue;
      const job = jobs[index];
      if (job === undefined) throw new Error('No job.');
      await expect(
        service.executeByKey(job.requester, job.key, job.body, 'request-again'),
      ).resolves.toMatchObject({ replayed: false });
    }
    expect(await money.ledger()).toHaveLength(6);
    expect(Math.max(...attempts)).toBeLessThanOrEqual(MAX_BODY_ATTEMPTS);
    const total = (await money.balance(first.accountId)) + (await money.balance(second.accountId));
    expect(total).toBe(20_000n);
    // Three transfers of 700 one way and three of 300 back: a net move of 1,200.
    expect(await money.balance(first.accountId)).toBe(8_800n);
  });
});

/**
 * Holds an execution after its decision (all reads done, nothing written), runs
 * `competitor` to commit, then releases it. The execution's writes then conflict with
 * the committed change and its body runs again on current data.
 */
async function raceAfterDecision<T>(
  start: (checkpoint: (step: ExecutionStep, attempt: number) => Promise<void>) => Promise<T>,
  competitor: () => Promise<unknown>,
) {
  const decided = createGate();
  const release = createGate();
  const steps: string[] = [];
  const execution = settle(
    start(async (step, attempt) => {
      steps.push(`${step}:${String(attempt)}`);
      if (step === 'decided' && attempt === 1) {
        decided.open();
        await release.opened;
      }
    }),
  );
  await Promise.race([decided.opened, execution]);
  const competition = await settle(competitor());
  release.open();
  return { execution: await execution, competition, steps };
}

describe('T-FIN-14, 15 status changes race money movements (BR-CON-01, 03)', () => {
  it('rejects a withdrawal whose account is frozen after its reads (T-FIN-14)', async () => {
    const teller = await money.teller();
    const manager = await money.teller(['accounts.freeze', 'accounts.view']);
    const account = await money.account(1_000n);
    const { key, body } = await registered(teller.token, withdrawal(account.id, 100));
    const requester = await money.requester(teller);
    const freezer = await money.requester(manager);
    const { execution, competition, steps } = await raceAfterDecision(
      (checkpoint) =>
        money.service({ checkpoint }).executeByKey(requester, key, body, 'request-race'),
      () =>
        createAccountService({ now: app.clock.now }).changeStatus(
          freezer,
          account.accountId,
          'freeze',
          'request-freeze',
        ),
    );
    expect(competition.ok).toBe(true);
    expect(codeOfSettled(execution)).toBe('ACCOUNT_NOT_ACTIVE');
    // The first attempt wrote the customer, then its account write conflicted with the
    // committed freeze and was aborted; the second decided again on current data.
    expect(steps).toStrictEqual(['decided:1', 'customers:1', 'rejected:2']);
    expect(await money.balance(account.accountId)).toBe(1_000n);
    expect(await money.operations()).toMatchObject([
      { status: 'rejected', rejectionCode: 'ACCOUNT_NOT_ACTIVE' },
    ]);
    // INV-11: the frozen account gained no ledger record.
    expect(await money.ledger()).toHaveLength(0);
  });

  it('rejects a deposit whose customer is suspended after its reads (T-FIN-15)', async () => {
    const teller = await money.teller();
    const account = await money.account(0n);
    const { key, body } = await registered(teller.token, deposit(account.id, 100));
    const requester = await money.requester(teller);
    const { execution, competition } = await raceAfterDecision(
      (checkpoint) =>
        money.service({ checkpoint }).executeByKey(requester, key, body, 'request-race'),
      () =>
        runInTransaction(odm.connection, async (session) => {
          const customer = await data.raw('customers').findOne({ _id: account.customerId });
          const updatedAt = nextUpdatedAt(customer?.['updatedAt'] as Date, app.clock.now());
          return replaceCustomerStatus(
            account.customerId,
            'active',
            'suspended',
            session,
            updatedAt,
          );
        }),
    );
    expect(competition).toMatchObject({ ok: true, value: true });
    expect(codeOfSettled(execution)).toBe('CUSTOMER_NOT_ACTIVE');
    expect(await money.balance(account.accountId)).toBe(0n);
    expect(await money.ledger()).toHaveLength(0);
  });

  it('lets a freeze after a committed withdrawal succeed (the other order)', async () => {
    const teller = await money.teller();
    const account = await money.account(1_000n);
    const { execution } = await money.move(teller, withdrawal(account.id, 100));
    expect(execution.status).toBe(201);
    const manager = await money.teller(['accounts.freeze', 'accounts.view']);
    const frozen = await money.call('post', `/accounts/${account.id}/freeze`, manager.token);
    expect(frozen.status).toBe(200);
    expect(await money.balance(account.accountId)).toBe(900n);
  });

  it('serializes a movement against a concurrent close: closure only at zero', async () => {
    const teller = await money.teller();
    const manager = await money.teller(['accounts.close', 'accounts.view']);
    const account = await money.account(500n);
    const { key, body } = await registered(teller.token, withdrawal(account.id, 500));
    const requester = await money.requester(teller);
    const closer = await money.requester(manager);
    const { execution, competition } = await raceAfterDecision(
      (checkpoint) =>
        money.service({ checkpoint }).executeByKey(requester, key, body, 'request-race'),
      () =>
        createAccountService({ now: app.clock.now }).changeStatus(
          closer,
          account.accountId,
          'close',
          'request-close',
        ),
    );
    // The balance was not zero when the close ran, so it was refused; the withdrawal
    // then committed.
    expect(codeOfSettled(competition)).toBe('ACCOUNT_BALANCE_NOT_ZERO');
    expect(codeOfSettled(execution)).toBe('OK');
    expect(await money.balance(account.accountId)).toBe(0n);
  });
});

describe('T-FIN-16 a failure at any write boundary rolls everything back (H1)', () => {
  const STEPS: readonly ExecutionStep[] = [
    'decided',
    'customers',
    'accounts',
    'ledger',
    'audit',
    'record',
  ];

  it.each(STEPS)(
    'leaves balances, customers, ledger, audit, and the record unchanged after a failure at %s',
    async (failAt) => {
      const teller = await money.teller();
      const first = await money.account(5_000n);
      const second = await money.account(100n);
      // Destination ID lower than the source: the credit is written first (review H1).
      const [source, destination] = first.id < second.id ? [second, first] : [first, second];
      const { key, id, body } = await registered(
        teller.token,
        transfer(source.id, destination.id, 50),
      );
      const before = await money.state();
      const requester = await money.requester(teller);
      const failing = money.service({
        checkpoint: (step) =>
          step === failAt ? Promise.reject(new Error('injected failure')) : Promise.resolve(),
      });
      await expect(failing.executeByKey(requester, key, body, 'request-fault')).rejects.toThrow(
        'injected failure',
      );
      // Sessions are written by the live check; nothing else changed.
      expect(await money.state()).toStrictEqual(before);
      expect(await money.operations()).toMatchObject([{ status: 'pending' }]);

      // The same operation then executes exactly once.
      const executed = await money.executeById(teller.token, id);
      expect(executed.status).toBe(201);
      expect(await money.ledger()).toHaveLength(1);
      const total =
        (await money.balance(source.accountId)) + (await money.balance(destination.accountId));
      expect(total).toBe(5_100n);
    },
  );

  it.each(['transfer', 'withdrawal'] as const)(
    'aborts everything when a conditional %s write misses after the decision (H1)',
    async (kind) => {
      const teller = await money.teller();
      const first = await money.account(5_000n);
      const second = await money.account(100n);
      const [lower, higher] = first.id < second.id ? [first, second] : [second, first];
      // For a transfer, the lower account is written first and succeeds; the higher one
      // is frozen inside the same transaction just before, so its write misses.
      const body =
        kind === 'transfer' ? transfer(higher.id, lower.id, 50) : withdrawal(higher.id, 50);
      const { key, id } = await registered(teller.token, body);
      const before = await money.state();
      const requester = await money.requester(teller);
      const sabotaged = money.service({
        checkpoint: async (step, _attempt, session) => {
          if (step !== 'customers') return;
          await AccountModel.collection.updateOne(
            { _id: higher.accountId },
            { $set: { status: 'frozen' } },
            { session },
          );
        },
      });
      await expect(
        sabotaged.executeByKey(requester, key, body, 'request-h1'),
      ).rejects.toBeInstanceOf(FinancialIntegrityError);
      // Nothing committed: not the first balance write, not the freeze, not a rejection.
      expect(await money.state()).toStrictEqual(before);
      expect(await money.operations()).toMatchObject([{ status: 'pending' }]);
      // The operation then executes once, normally.
      expect((await money.executeById(teller.token, id)).status).toBe(201);
      expect(await money.ledger()).toHaveLength(1);
    },
  );

  it('rolls a definitive rejection back when a failure follows its record write', async () => {
    const teller = await money.teller();
    const account = await money.account(10n);
    const { key, body } = await registered(teller.token, withdrawal(account.id, 50));
    const before = await money.state();
    const requester = await money.requester(teller);
    const failing = money.service({
      checkpoint: (step) =>
        step === 'rejected' ? Promise.reject(new Error('injected failure')) : Promise.resolve(),
    });
    await expect(failing.executeByKey(requester, key, body, 'request-fault')).rejects.toThrow(
      'injected failure',
    );
    expect(await money.state()).toStrictEqual(before);
    expect(await money.operations()).toMatchObject([{ status: 'pending' }]);
  });

  it('rolls everything back when the audit entry is refused (BR-AUD-01)', async () => {
    const teller = await money.teller();
    const account = await money.account(1_000n);
    const { key, body } = await registered(teller.token, withdrawal(account.id, 10));
    const before = await money.state();
    const requester = await money.requester(teller);
    // A request identifier the audit writer refuses makes the audit write fail.
    await expect(
      money.service().executeByKey(requester, key, body, 'not a valid id!'),
    ).rejects.toMatchObject({ name: 'AuditWriteError' });
    expect(await money.state()).toStrictEqual(before);
    expect(await money.operations()).toMatchObject([{ status: 'pending' }]);
  });
});

describe('T-FIN-24 unknown commit outcomes (BR-CON-06, S17)', () => {
  it('reports an unknown outcome after a commit that took effect; a retry replays it', async () => {
    const teller = await money.teller();
    const account = await money.account(1_000n);
    const { key, body } = await registered(teller.token, withdrawal(account.id, 250));
    const requester = await money.requester(teller);
    const lost = money.service({
      sessions: unknownCommit({ committed: true, failures: Infinity }),
    });
    await expect(lost.executeByKey(requester, key, body, 'request-unknown')).rejects.toMatchObject({
      code: 'TRANSACTION_OUTCOME_UNKNOWN',
    });
    // The client retries with the same key: the committed movement is replayed.
    const retry = await money.execute(teller.token, 'withdraw', key, {
      sourceAccountId: account.id,
      amountMinor: 250,
      description: 'Synthetic withdrawal',
    });
    expect(retry.status).toBe(201);
    expect(retry.headers['idempotent-replayed']).toBe('true');
    expect(await money.ledger()).toHaveLength(1);
    expect(await money.balance(account.accountId)).toBe(750n);
  });

  it('reports an unknown outcome when nothing committed; the retry executes once', async () => {
    const teller = await money.teller();
    const account = await money.account(1_000n);
    const { key, id, body } = await registered(teller.token, withdrawal(account.id, 250));
    const requester = await money.requester(teller);
    const lost = money.service({
      sessions: unknownCommit({ committed: false, failures: Infinity }),
    });
    await expect(lost.executeByKey(requester, key, body, 'request-unknown')).rejects.toMatchObject({
      code: 'TRANSACTION_OUTCOME_UNKNOWN',
    });
    // Never treated as failure: the record is still pending and listed for recovery.
    expect(await money.pending(teller.token)).toMatchObject({ id, status: 'pending' });
    const retry = await money.executeById(teller.token, id);
    expect(retry.status).toBe(201);
    expect(retry.headers['idempotent-replayed']).toBeUndefined();
    expect(await money.ledger()).toHaveLength(1);
    expect(await money.balance(account.accountId)).toBe(750n);
  });

  it('commits once when two commit answers are lost and the third arrives', async () => {
    const teller = await money.teller();
    const account = await money.account(1_000n);
    const { key, body } = await registered(teller.token, withdrawal(account.id, 1));
    const requester = await money.requester(teller);
    const flaky = money.service({ sessions: unknownCommit({ committed: false, failures: 2 }) });
    const answer = await flaky.executeByKey(requester, key, body, 'request-flaky');
    expect(answer.replayed).toBe(false);
    expect(await money.ledger()).toHaveLength(1);
  });

  it('reports an unknown registration outcome; the retry of the same key answers the record', async () => {
    const teller = await money.teller();
    const account = await money.account();
    const requester = await money.requester(teller);
    const key = randomUUID();
    const lost = money.service({
      sessions: unknownCommit({ committed: true, failures: Infinity }),
    });
    await expect(lost.register(requester, key, deposit(account.id, 10))).rejects.toMatchObject({
      code: 'TRANSACTION_OUTCOME_UNKNOWN',
    });
    const retry = await money.register(teller.token, key, deposit(account.id, 10));
    expect(retry.status).toBe(201);
    expect(retry.headers['idempotent-replayed']).toBe('true');
    expect(await money.operations()).toHaveLength(1);
    // Registration moves no money (R1).
    expect(await money.ledger()).toHaveLength(0);
  });
});

describe('T-OPS-03 execution and cancellation race: exactly one terminal state', () => {
  /** The cancellation comes from a second session of the owner (another device). */
  async function heldExecution(holdAt: ExecutionStep) {
    const teller = await money.teller();
    const account = await money.account(1_000n);
    const { key, id, body } = await registered(teller.token, withdrawal(account.id, 100));
    const requester = await money.requester(teller);
    const other = await money.requester(await money.secondSession(teller));
    const held = createGate();
    const release = createGate();
    const execution = settle(
      money
        .service({
          checkpoint: async (step, attempt) => {
            if (step === holdAt && attempt === 1) {
              held.open();
              await release.opened;
            }
          },
        })
        .executeByKey(requester, key, body, 'request-held'),
    );
    await Promise.race([held.opened, execution]);
    const cancel = () =>
      money.service().cancelById(other, new Types.ObjectId(id), 'request-cancel');
    return { account, execution, release, cancel };
  }

  it.each(['decided', 'customers', 'accounts', 'ledger', 'audit'] as const)(
    'a cancellation committed while the execution is held at %s wins; nothing moves',
    async (holdAt) => {
      const { account, execution, release, cancel } = await heldExecution(holdAt);
      // The record is not written yet: the cancellation commits.
      await expect(cancel()).resolves.toMatchObject({ status: 'cancelled' });
      release.open();
      // The execution's record write conflicts; it runs again and finds the cancellation.
      expect(codeOfSettled(await execution)).toBe('OPERATION_CANCELLED');
      expect(await money.operations()).toMatchObject([{ status: 'cancelled' }]);
      expect(await money.ledger()).toHaveLength(0);
      expect(await money.balance(account.accountId)).toBe(1_000n);
    },
  );

  it('an execution that already wrote the record wins; the cancellation answers it unchanged', async () => {
    const { account, execution, release, cancel } = await heldExecution('record');
    const cancellation = settle(cancel());
    release.open();
    expect(codeOfSettled(await execution)).toBe('OK');
    // The cancellation conflicted with the uncommitted record write, ran again, and
    // found the execution: it never reverses it.
    expect(await cancellation).toMatchObject({ ok: true, value: { status: 'executed' } });
    expect(await money.operations()).toMatchObject([{ status: 'executed' }]);
    expect(await money.ledger()).toHaveLength(1);
    expect(await money.balance(account.accountId)).toBe(900n);
  });
});

describe('H2: a lost registration answer never moves money by itself', () => {
  it('a late retry from the first browser after acting on a second one creates no second movement', async () => {
    const teller = await money.teller();
    const account = await money.account(1_000n);
    const requester = await money.requester(teller);
    const lostKey = randomUUID();
    // Browser A: the registration committed, its answer was lost.
    const lost = money.service({
      sessions: unknownCommit({ committed: true, failures: Infinity }),
    });
    await expect(
      lost.register(requester, lostKey, withdrawal(account.id, 400)),
    ).rejects.toMatchObject({
      code: 'TRANSACTION_OUTCOME_UNKNOWN',
    });
    // Browser B (another device): the employee sees the pending operation and executes it.
    const seen = await money.pending(teller.token);
    expect(seen).toMatchObject({ status: 'pending', amountMinor: 400 });
    expect((await money.executeById(teller.token, seen?.id ?? '')).status).toBe(201);
    // Browser A retries its registration later: the executed record is answered, never a
    // new intent, and the client must not execute on its own (R8, client test T-OPS-11).
    const retry = await money.register(teller.token, lostKey, withdrawal(account.id, 400));
    expect(operationOf(retry)).toMatchObject({ status: 'executed' });
    // Even an explicit execution of that key replays.
    const replay = await money.execute(teller.token, 'withdraw', lostKey, {
      sourceAccountId: account.id,
      amountMinor: 400,
      description: 'Synthetic withdrawal',
    });
    expect(replay.headers['idempotent-replayed']).toBe('true');
    expect(await money.ledger()).toHaveLength(1);
    expect(await money.balance(account.accountId)).toBe(600n);
  });

  it('a registration that never arrived is defeated by a cancellation of its key (R7)', async () => {
    const teller = await money.teller();
    const account = await money.account(1_000n);
    const key = randomUUID();
    const cancelled = await money.cancelByKey(teller.token, key);
    expect(cancelled.status).toBe(200);
    expect(operationOf(cancelled)).toMatchObject({ status: 'cancelled', operation: null });
    // The delayed registration arrives afterwards and is refused (S18, T-OPS-09, 10).
    const late = await money.register(teller.token, key, withdrawal(account.id, 400));
    expect(codeOf(late)).toBe('OPERATION_CANCELLED');
    const execution = await money.execute(teller.token, 'withdraw', key, {
      sourceAccountId: account.id,
      amountMinor: 400,
      description: 'Synthetic withdrawal',
    });
    expect(codeOf(execution)).toBe('OPERATION_CANCELLED');
    expect(await money.ledger()).toHaveLength(0);
    expect(await money.pending(teller.token)).toBeNull();
  });

  it('a registration and a cancellation of the same key at once leave one record, never executed', async () => {
    const teller = await money.teller();
    const account = await money.account(1_000n);
    const requester = await money.requester(teller);
    const key = randomUUID();
    const service = money.service();
    const [registration, cancellation] = await Promise.all([
      settle(service.register(requester, key, withdrawal(account.id, 5))),
      settle(service.cancelByKey(requester, key, 'request-cancel-key')),
    ]);
    expect(cancellation.ok).toBe(true);
    const records = await money.operations();
    expect(records).toHaveLength(1);
    expect(records[0]?.['status']).toBe('cancelled');
    // A registration that committed first answers the record as it was then (pending);
    // the cancellation then closed it. Otherwise the tombstone refused it.
    if (registration.ok)
      expect(['pending', 'cancelled']).toContain(registration.value.operation.status);
    else expect(codeOfSettled(registration)).toBe('OPERATION_CANCELLED');
  });
});

describe('T-FIN-19 reconciliation after mixed concurrent load', () => {
  it('keeps INV-01 to INV-10 after concurrent deposits, withdrawals, and transfers', async () => {
    const accounts = await Promise.all(
      [5_000n, 3_000n, 0n, 10_000n].map((balance) => money.account(balance)),
    );
    const tellers = await Promise.all(Array.from({ length: 6 }, () => money.teller()));
    const plans: OperationRequest[][] = [
      [
        deposit(accounts[2]?.id ?? '', 400),
        transfer(accounts[0]?.id ?? '', accounts[1]?.id ?? '', 900),
      ],
      [withdrawal(accounts[3]?.id ?? '', 2_500), deposit(accounts[0]?.id ?? '', 75)],
      [
        transfer(accounts[1]?.id ?? '', accounts[0]?.id ?? '', 1_200),
        withdrawal(accounts[2]?.id ?? '', 50),
      ],
      [
        transfer(accounts[3]?.id ?? '', accounts[2]?.id ?? '', 3_000),
        withdrawal(accounts[1]?.id ?? '', 9_000),
      ],
      [
        deposit(accounts[1]?.id ?? '', 1),
        transfer(accounts[2]?.id ?? '', accounts[3]?.id ?? '', 200),
      ],
      [withdrawal(accounts[0]?.id ?? '', 4_000), deposit(accounts[3]?.id ?? '', 999)],
    ];
    const service = money.service();
    const outcomes: string[] = [];
    await Promise.all(
      tellers.map(async (teller, index) => {
        const requester = await money.requester(teller);
        for (const body of plans[index] ?? []) {
          const { key } = await registered(teller.token, body);
          const result = await settle(service.executeByKey(requester, key, body, 'request-mix'));
          outcomes.push(codeOfSettled(result));
          if (!result.ok && codeOfSettled(result) === 'CONCURRENT_MODIFICATION') {
            // Non-final: the employee cancels before the next operation (FD-02).
            await money.cancelByKey(teller.token, key);
          }
        }
      }),
    );
    // Every answer is a success, a definitive rejection, or a non-final conflict; never
    // an integrity failure or another error. The afterEach hook checks the invariants.
    expect(outcomes).toHaveLength(12);
    for (const outcome of outcomes) {
      expect([
        'OK',
        'INSUFFICIENT_BALANCE',
        'BALANCE_LIMIT_EXCEEDED',
        'CONCURRENT_MODIFICATION',
      ]).toContain(outcome);
    }
    expect(outcomes.filter((outcome) => outcome === 'OK').length).toBeGreaterThanOrEqual(4);
    expect((await money.ledger()).length).toBe(outcomes.filter((o) => o === 'OK').length);
  });
});
