/**
 * The transaction runner on the real replica set. Where a commit failure is needed, it
 * is SIMULATED by replacing `commitTransaction` on a real driver session; the writes,
 * conflicts, aborts, and rollbacks are real.
 */
import type { ClientSession } from 'mongoose';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { AccountModel } from '../../modules/accounts/account.model.js';
import { CustomerModel } from '../../modules/customers/customer.model.js';
import { EmployeeModel } from '../../modules/employees/employee.model.js';
import {
  IdentifierGenerationError,
  insertWithIdentifier,
  runTransactionWithIdentifier,
} from '../../shared/identifiers.js';
import { mongo, odm } from '../../shared/odm.js';
import {
  hasErrorLabel,
  runInTransaction,
  type SessionProvider,
  TransactionError,
} from '../../shared/transaction-runner.js';
import { customerDocument, employeeDocument } from './support/fixtures.js';
import { documentCounts, rawCollection, useTestDatabase } from './support/harness.js';
import { balanceOf, BusinessRejection, createFundedAccount, withdraw } from './support/ledger.js';

const database = useTestDatabase();

beforeEach(async () => {
  await database.clean();
});

const noDelay = () => Promise.resolve();
const ledgerCounts = async () => {
  const { transactions, auditLogs } = await documentCounts(database.owner());
  return { transactions, auditLogs };
};

/** Real sessions, with an optional change applied to each one as it is created. */
function realSessions(prepare: (session: ClientSession) => void = () => undefined) {
  const sessions: ClientSession[] = [];
  const provider: SessionProvider<ClientSession> = {
    startSession: async () => {
      const session = await odm.connection.startSession();
      prepare(session);
      sessions.push(session);
      return session;
    },
  };
  return { provider, sessions };
}

function labelled(label: string): Error {
  const error = new mongo.MongoError('simulated');
  error.addErrorLabel(label);
  return error;
}

/** SIMULATED commit failures on a real session. `commitFirst` really commits first. */
function failingCommits(failures: number, label: string, commitFirst: boolean) {
  const counter = { commits: 0 };
  const wrapped = realSessions((session) => {
    const commit = session.commitTransaction.bind(session);
    const abort = session.abortTransaction.bind(session);
    vi.spyOn(session, 'commitTransaction').mockImplementation(async () => {
      counter.commits += 1;
      if (counter.commits > failures) {
        await commit();
        return;
      }
      if (commitFirst) await commit();
      // A transient failure means the server aborted the transaction.
      else if (label === 'TransientTransactionError') await abort();
      throw labelled(label);
    });
  });
  return { ...wrapped, counter };
}

describe('T-DB-07 commit and rollback', () => {
  it('commits balance, ledger, audit, and coordination writes together', async () => {
    const funded = await createFundedAccount(1_000n);
    const { provider, sessions } = realSessions();

    await runInTransaction(provider, (session) =>
      withdraw({ ...funded, amountMinor: 400 }, session),
    );

    expect(await balanceOf(funded.accountId)).toBe(600n);
    expect(await ledgerCounts()).toStrictEqual({ transactions: 1, auditLogs: 1 });
    expect(await rawCollection(database.owner(), 'transactions').findOne()).toMatchObject({
      amountMinor: 400n,
      balanceSnapshots: [{ beforeMinor: 1_000n, afterMinor: 600n }],
    });
    expect(sessions.map((session) => session.hasEnded)).toStrictEqual([true]);
  });

  it('is invisible outside the transaction until the commit', async () => {
    const funded = await createFundedAccount(1_000n);
    await runInTransaction(odm.connection, async (session) => {
      await withdraw({ ...funded, amountMinor: 400 }, session);
      expect(await balanceOf(funded.accountId)).toBe(1_000n);
      expect(await ledgerCounts()).toStrictEqual({ transactions: 0, auditLogs: 0 });
    });
    expect(await balanceOf(funded.accountId)).toBe(600n);
  });

  async function expectNothingChanged(accountId: Parameters<typeof balanceOf>[0]) {
    const account = await AccountModel.findById(accountId).lean().orFail();
    expect(account).toMatchObject({ balanceMinor: 1_000n, version: 0 });
    expect(
      await rawCollection(database.owner(), 'customers').distinct('activityVersion'),
    ).toStrictEqual([0]);
    expect(await ledgerCounts()).toStrictEqual({ transactions: 0, auditLogs: 0 });
  }

  it('rolls back every write when the audit entry fails application validation', async () => {
    const funded = await createFundedAccount(1_000n);
    let attempts = 0;
    await expect(
      runInTransaction(odm.connection, (session, attempt) => {
        attempts = attempt;
        return withdraw({ ...funded, amountMinor: 400, auditRequestId: 'bad id' }, session);
      }),
    ).rejects.toMatchObject({ name: 'ValidationError' });
    expect(attempts).toBe(1);
    await expectNothingChanged(funded.accountId);
  });

  it('rolls back every write when the database rejects a later write', async () => {
    const funded = await createFundedAccount(1_000n);
    await expect(
      runInTransaction(odm.connection, async (session) => {
        await withdraw({ ...funded, amountMinor: 400 }, session);
        await AccountModel.updateOne(
          { _id: funded.accountId },
          { $inc: { balanceMinor: -10_000n } },
          { session },
        );
      }),
    ).rejects.toMatchObject({ code: 121 });
    await expectNothingChanged(funded.accountId);
  });

  it('propagates a business error unchanged, once, and ends the session', async () => {
    const funded = await createFundedAccount(1_000n);
    const rejection = new BusinessRejection('INSUFFICIENT_BALANCE');
    const { provider, sessions } = realSessions();
    let attempts = 0;
    await expect(
      runInTransaction(provider, async (session, attempt) => {
        attempts = attempt;
        await withdraw({ ...funded, amountMinor: 400 }, session);
        throw rejection;
      }),
    ).rejects.toBe(rejection);
    expect(attempts).toBe(1);
    expect(sessions.map((session) => session.hasEnded)).toStrictEqual([true]);
    await expectNothingChanged(funded.accountId);
  });

  it('refuses a nested transaction and rolls the outer one back', async () => {
    const funded = await createFundedAccount(1_000n);
    await expect(
      runInTransaction(odm.connection, async (session) => {
        await withdraw({ ...funded, amountMinor: 400 }, session);
        await runInTransaction(odm.connection, () => Promise.resolve());
      }),
    ).rejects.toThrow('Nested transactions are not supported.');
    await expectNothingChanged(funded.accountId);
  });

  it('does not retry a duplicate key', async () => {
    const existing = await EmployeeModel.create(employeeDocument());
    let attempts = 0;
    await expect(
      runInTransaction(odm.connection, async (session, attempt) => {
        attempts = attempt;
        await EmployeeModel.create([employeeDocument({ email: existing.email })], { session });
      }),
    ).rejects.toMatchObject({ code: 11_000 });
    expect(attempts).toBe(1);
  });
});

describe('T-DB-07 real write conflicts', () => {
  async function holdingWrite(balance = 1_000n) {
    const funded = await createFundedAccount(balance);
    const blocker = await odm.connection.startSession();
    blocker.startTransaction();
    await AccountModel.updateOne(
      { _id: funded.accountId },
      { $inc: { version: 1 } },
      { session: blocker },
    );
    return { funded, blocker };
  }

  it('labels a conflict as transient and reruns the whole body', async () => {
    const { funded, blocker } = await holdingWrite();
    const seen: unknown[] = [];
    const attempts: number[] = [];
    try {
      await runInTransaction(
        odm.connection,
        async (session, attempt) => {
          attempts.push(attempt);
          try {
            return await withdraw({ ...funded, amountMinor: 400 }, session);
          } catch (error) {
            seen.push(error);
            throw error;
          }
        },
        {
          delay: async () => {
            if (blocker.inTransaction()) await blocker.commitTransaction();
          },
        },
      );
    } finally {
      await blocker.endSession();
    }
    expect(attempts).toStrictEqual([1, 2]);
    expect(seen).toHaveLength(1);
    expect(hasErrorLabel(seen[0], 'TransientTransactionError')).toBe(true);
    expect(await balanceOf(funded.accountId)).toBe(600n);
    // The customer write of the failed attempt was rolled back.
    expect((await CustomerModel.findById(funded.customerId).orFail()).activityVersion).toBe(1);
    expect(await ledgerCounts()).toStrictEqual({ transactions: 1, auditLogs: 1 });
  });

  it('stops after exactly 5 body attempts with CONCURRENT_MODIFICATION', async () => {
    const { funded, blocker } = await holdingWrite();
    const { provider, sessions } = realSessions();
    let attempts = 0;
    let pauses = 0;
    let failure: unknown;
    try {
      failure = await runInTransaction(
        provider,
        (session) => {
          attempts += 1;
          return withdraw({ ...funded, amountMinor: 400 }, session);
        },
        {
          delay: () => {
            pauses += 1;
            return Promise.resolve();
          },
        },
      ).catch((error: unknown) => error);
    } finally {
      await blocker.abortTransaction();
      await blocker.endSession();
    }
    expect(failure).toBeInstanceOf(TransactionError);
    expect(failure).toMatchObject({ code: 'CONCURRENT_MODIFICATION' });
    expect(attempts).toBe(5);
    expect(pauses).toBe(4);
    expect(sessions.map((session) => session.hasEnded)).toStrictEqual([true]);
    expect(await balanceOf(funded.accountId)).toBe(1_000n);
    expect(await ledgerCounts()).toStrictEqual({ transactions: 0, auditLogs: 0 });
  });
});

describe('T-DB-07 commit failures (simulated on a real session)', () => {
  async function run(failures: number, label: string, commitFirst: boolean) {
    const funded = await createFundedAccount(1_000n);
    const simulation = failingCommits(failures, label, commitFirst);
    let bodies = 0;
    const outcome = await runInTransaction(
      simulation.provider,
      (session) => {
        bodies += 1;
        return withdraw({ ...funded, amountMinor: 400 }, session);
      },
      { delay: noDelay },
    ).then(
      () => 'committed',
      (error: unknown) => (error instanceof TransactionError ? error.code : 'other'),
    );
    expect(simulation.sessions.map((session) => session.hasEnded)).toStrictEqual([true]);
    return {
      outcome,
      bodies,
      commits: simulation.counter.commits,
      balance: await balanceOf(funded.accountId),
      ...(await ledgerCounts()),
    };
  }

  const once = { balance: 600n, transactions: 1, auditLogs: 1 };
  const never = { balance: 1_000n, transactions: 0, auditLogs: 0 };

  it.each([1, 2])('resends only the commit after %d lost acknowledgements', async (failures) => {
    await expect(run(failures, 'UnknownTransactionCommitResult', true)).resolves.toStrictEqual({
      outcome: 'committed',
      bodies: 1,
      commits: failures + 1,
      ...once,
    });
  });

  it('reports an unknown outcome after 3 commit calls although the data is there', async () => {
    await expect(run(3, 'UnknownTransactionCommitResult', true)).resolves.toStrictEqual({
      outcome: 'TRANSACTION_OUTCOME_UNKNOWN',
      bodies: 1,
      commits: 3,
      ...once,
    });
  });

  it('reports an unknown outcome and never reruns the body when nothing arrived', async () => {
    await expect(run(99, 'UnknownTransactionCommitResult', false)).resolves.toStrictEqual({
      outcome: 'TRANSACTION_OUTCOME_UNKNOWN',
      bodies: 1,
      commits: 3,
      ...never,
    });
  });

  it('commits once when the commit call itself was lost twice', async () => {
    await expect(run(2, 'UnknownTransactionCommitResult', false)).resolves.toStrictEqual({
      outcome: 'committed',
      bodies: 1,
      commits: 3,
      ...once,
    });
  });

  it('reruns the body after a transient commit failure, with one effect', async () => {
    await expect(run(1, 'TransientTransactionError', false)).resolves.toStrictEqual({
      outcome: 'committed',
      bodies: 2,
      commits: 2,
      ...once,
    });
  });

  it('gives up after 5 transient commit failures with no effect', async () => {
    await expect(run(99, 'TransientTransactionError', false)).resolves.toStrictEqual({
      outcome: 'CONCURRENT_MODIFICATION',
      bodies: 5,
      commits: 5,
      ...never,
    });
  });
});

describe('T-CON-05 identifier collisions on the real unique index', () => {
  const taken = 'CUS-00000000';
  const insertCustomer = (customerNumber: string) =>
    CustomerModel.create(customerDocument({ customerNumber }));
  const sequence = (values: readonly string[]) => {
    let index = 0;
    return () => values[Math.min(index++, values.length - 1)] ?? taken;
  };

  beforeEach(async () => {
    await insertCustomer(taken);
  });

  it('retries a single insert with a new number', async () => {
    const created = await insertWithIdentifier(
      'CUS',
      insertCustomer,
      sequence([taken, taken, 'CUS-FREE0001']),
    );
    expect(created.customerNumber).toBe('CUS-FREE0001');
  });

  it('fails after 5 colliding inserts', async () => {
    let inserts = 0;
    await expect(
      insertWithIdentifier(
        'CUS',
        (value) => {
          inserts += 1;
          return insertCustomer(value);
        },
        () => taken,
      ),
    ).rejects.toBeInstanceOf(IdentifierGenerationError);
    expect(inserts).toBe(5);
  });

  it('reruns the whole transaction with a new number', async () => {
    const funded = await createFundedAccount(1_000n);
    const used: string[] = [];
    await runTransactionWithIdentifier(
      odm.connection,
      'CUS',
      async (session, identifier) => {
        used.push(identifier);
        await withdraw({ ...funded, amountMinor: 400 }, session);
        await CustomerModel.create([customerDocument({ customerNumber: identifier })], { session });
      },
      { generate: sequence([taken, 'CUS-FREE0002']), delay: noDelay },
    );
    expect(used).toStrictEqual([taken, 'CUS-FREE0002']);
    expect(await balanceOf(funded.accountId)).toBe(600n);
    expect(await ledgerCounts()).toStrictEqual({ transactions: 1, auditLogs: 1 });
  });

  it('stops after 5 colliding transactions and leaves nothing', async () => {
    const funded = await createFundedAccount(1_000n);
    let bodies = 0;
    await expect(
      runTransactionWithIdentifier(
        odm.connection,
        'CUS',
        async (session, identifier) => {
          bodies += 1;
          await withdraw({ ...funded, amountMinor: 400 }, session);
          await CustomerModel.create([customerDocument({ customerNumber: identifier })], {
            session,
          });
        },
        { generate: () => taken, delay: noDelay },
      ),
    ).rejects.toMatchObject({ code: 'IDENTIFIER_GENERATION_FAILED' });
    expect(bodies).toBe(5);
    expect(await balanceOf(funded.accountId)).toBe(1_000n);
    expect(await ledgerCounts()).toStrictEqual({ transactions: 0, auditLogs: 0 });
  });

  it('does not retry a collision on another unique index', async () => {
    const existing = await CustomerModel.findOne({ customerNumber: taken }).orFail();
    let bodies = 0;
    await expect(
      runTransactionWithIdentifier(odm.connection, 'CUS', async (session, identifier) => {
        bodies += 1;
        await CustomerModel.create(
          [customerDocument({ customerNumber: identifier, nationalId: existing.nationalId })],
          { session },
        );
      }),
    ).rejects.toMatchObject({ code: 11_000 });
    expect(bodies).toBe(1);
  });
});
