/**
 * The database foundation of idempotency (BR-IDM). The `execute` helper is test code:
 * it follows the specified order (look up, execute in one transaction, look up again)
 * with the production key parsing, fingerprint, index, and runner. The request
 * handling itself belongs to Stage 08 and is not tested here.
 */
import { randomUUID } from 'node:crypto';
import type { ClientSession } from 'mongoose';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { TransactionModel } from '../../modules/transactions/transaction.model.js';
import {
  compareFingerprint,
  isIdempotencyKeyCollision,
  parseIdempotencyKey,
  requestFingerprint,
} from '../../shared/idempotency.js';
import { mongo, odm } from '../../shared/odm.js';
import { runInTransaction, type SessionProvider } from '../../shared/transaction-runner.js';
import { createBarrier, settle } from './support/coordination.js';
import { depositDocument, newId, type ObjectId } from './support/fixtures.js';
import { documentCounts, rawCollection, useTestDatabase } from './support/harness.js';
import { balanceOf, createFundedAccount, withdraw } from './support/ledger.js';

const database = useTestDatabase();

beforeEach(async () => {
  await database.clean();
});

type Funded = Awaited<ReturnType<typeof createFundedAccount>>;

interface Request {
  readonly funded: Funded;
  readonly performedBy: ObjectId;
  readonly key: string;
  readonly amountMinor: number;
}

const lookUp = (performedBy: ObjectId, key: string) =>
  TransactionModel.findOne({ performedBy, idempotencyKey: key })
    .select('+requestFingerprint')
    .lean();

async function execute(
  request: Request,
  options: {
    beforeWrite?: () => Promise<void>;
    provider?: SessionProvider<ClientSession>;
  } = {},
): Promise<{ result: 'executed' | 'replay' | 'conflict'; id?: string }> {
  const key = parseIdempotencyKey(request.key);
  const fingerprint = requestFingerprint({
    operation: 'withdrawal',
    sourceAccountId: request.funded.accountId.toString(),
    amountMinor: request.amountMinor,
    description: 'Synthetic withdrawal',
  });
  const existing = async () => {
    const found = await lookUp(request.performedBy, key);
    if (found === null) return undefined;
    const result = compareFingerprint(found.requestFingerprint, fingerprint);
    return result === 'replay' ? { result, id: found._id.toString() } : { result };
  };

  const earlier = await existing();
  if (earlier !== undefined) return earlier;
  try {
    const id = await runInTransaction(
      options.provider ?? odm.connection,
      async (session, attempt) => {
        if (attempt === 1) await options.beforeWrite?.();
        // The production fingerprint is stored, so a later lookup compares like with like.
        const created = await withdraw(
          {
            ...request.funded,
            amountMinor: request.amountMinor,
            performedBy: request.performedBy,
            idempotencyKey: key,
            requestFingerprint: fingerprint,
          },
          session,
        );
        return created;
      },
    );
    return { result: 'executed', id: id.toString() };
  } catch (error) {
    // BR-IDM-06: a duplicate of a committed request receives the original result.
    const found = await existing();
    if (found !== undefined) return found;
    throw error;
  }
}

async function newRequest(overrides: Partial<Request> = {}): Promise<Request> {
  return {
    funded: await createFundedAccount(1_000n),
    performedBy: newId(),
    key: randomUUID(),
    amountMinor: 100,
    ...overrides,
  };
}

const effects = async () => {
  const { transactions, auditLogs } = await documentCounts(database.owner());
  return { transactions, auditLogs };
};
const single = { transactions: 1, auditLogs: 1 };

describe('T-DB-09 replay and conflict', () => {
  it('returns the original result for the same key and payload', async () => {
    const first = await newRequest();
    const executed = await execute(first);
    const replay = await execute(first);
    expect(executed.result).toBe('executed');
    expect(replay).toStrictEqual({ result: 'replay', id: executed.id });
    expect(await balanceOf(first.funded.accountId)).toBe(900n);
    expect(await effects()).toStrictEqual(single);
  });

  it('reports a conflict for the same key with another payload', async () => {
    const first = await newRequest();
    await execute(first);
    await expect(execute({ ...first, amountMinor: 101 })).resolves.toStrictEqual({
      result: 'conflict',
    });
    expect(await balanceOf(first.funded.accountId)).toBe(900n);
    expect(await effects()).toStrictEqual(single);
  });

  it('treats upper and lower case spellings of a key as one', async () => {
    const first = await newRequest();
    const executed = await execute({ ...first, key: first.key.toUpperCase() });
    await expect(execute(first)).resolves.toStrictEqual({ result: 'replay', id: executed.id });
    expect(await effects()).toStrictEqual(single);
  });

  it('refuses an uppercase key written around the model', async () => {
    await expect(
      rawCollection(database.owner(), 'transactions').insertOne(
        depositDocument({ idempotencyKey: randomUUID().toUpperCase() }),
      ),
    ).rejects.toMatchObject({ code: 121 });
  });

  it('scopes a key to the employee', async () => {
    const first = await newRequest();
    await execute(first);
    await expect(execute({ ...first, performedBy: newId() })).resolves.toMatchObject({
      result: 'executed',
    });
    expect(await balanceOf(first.funded.accountId)).toBe(800n);
  });

  it('stores nothing for a rejected request, so the key can still succeed', async () => {
    const refused = await newRequest({ amountMinor: 1_001 });
    await expect(execute(refused)).rejects.toMatchObject({ code: 'DEBIT_REFUSED' });
    expect(await effects()).toStrictEqual({ transactions: 0, auditLogs: 0 });
    await expect(execute({ ...refused, amountMinor: 100 })).resolves.toMatchObject({
      result: 'executed',
    });
  });
});

describe('T-DB-09 concurrent duplicates', () => {
  it.each([2, 5])('creates one record and one effect for %d simultaneous requests', async (n) => {
    const shared = await newRequest();
    // Every request passes the first lookup before any of them writes.
    const allLooked = createBarrier(n);
    const outcomes = await Promise.all(
      Array.from({ length: n }, () => execute(shared, { beforeWrite: () => allLooked.arrive() })),
    );
    expect(outcomes.filter((outcome) => outcome.result === 'executed')).toHaveLength(1);
    expect(outcomes.filter((outcome) => outcome.result === 'replay')).toHaveLength(n - 1);
    expect(new Set(outcomes.map((outcome) => outcome.id)).size).toBe(1);
    expect(await balanceOf(shared.funded.accountId)).toBe(900n);
    expect(await effects()).toStrictEqual(single);
  });

  it('is guaranteed by the unique index when the accounts do not conflict', async () => {
    const first = await newRequest();
    const second = { ...first, funded: await createFundedAccount(1_000n) };
    const bothStarted = createBarrier(2);
    const results = await Promise.all(
      [first, second].map(({ funded, performedBy, key }) =>
        settle(
          runInTransaction(odm.connection, async (session, attempt) => {
            await lookUp(performedBy, key).session(session);
            if (attempt === 1) await bothStarted.arrive();
            return withdraw(
              { ...funded, amountMinor: 100, performedBy, idempotencyKey: key },
              session,
            );
          }),
        ),
      ),
    );

    expect(results.filter((result) => result.ok)).toHaveLength(1);
    for (const result of results) {
      if (!result.ok) expect(isIdempotencyKeyCollision(result.error)).toBe(true);
    }
    const balances = [
      await balanceOf(first.funded.accountId),
      await balanceOf(second.funded.accountId),
    ];
    expect(balances.sort((a, b) => Number(a - b))).toStrictEqual([900n, 1_000n]);
    expect(await effects()).toStrictEqual(single);
  });
});

describe('T-DB-09 the unique index across retries (commit failures are SIMULATED)', () => {
  /** Real sessions whose first (or every) commit call fails with a labelled error. */
  function failingCommit(label: string, commitFirst: boolean, always: boolean) {
    let calls = 0;
    const provider: SessionProvider<ClientSession> = {
      startSession: async () => {
        const session = await odm.connection.startSession();
        const commit = session.commitTransaction.bind(session);
        const abort = session.abortTransaction.bind(session);
        vi.spyOn(session, 'commitTransaction').mockImplementation(async () => {
          calls += 1;
          if (!always && calls > 1) {
            await commit();
            return;
          }
          if (calls === 1) await (commitFirst ? commit() : abort());
          const error = new mongo.MongoError('simulated');
          error.addErrorLabel(label);
          throw error;
        });
        return session;
      },
    };
    return provider;
  }

  it('applies one effect when the body is rerun after an aborted commit', async () => {
    const first = await newRequest();
    const provider = failingCommit('TransientTransactionError', false, false);
    await expect(execute(first, { provider })).resolves.toMatchObject({ result: 'executed' });
    expect(await balanceOf(first.funded.accountId)).toBe(900n);
    expect(await effects()).toStrictEqual(single);
  });

  it('finds the committed record after an unknown outcome and never repeats it', async () => {
    const first = await newRequest();
    const provider = failingCommit('UnknownTransactionCommitResult', true, true);
    // The lookup after the failure resolves the unknown outcome.
    await expect(execute(first, { provider })).resolves.toMatchObject({ result: 'replay' });
    await expect(execute(first)).resolves.toMatchObject({ result: 'replay' });
    expect(await balanceOf(first.funded.accountId)).toBe(900n);
    expect(await effects()).toStrictEqual(single);
  });
});
