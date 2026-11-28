/** Every branch of the runner with fake sessions; no database is involved. */
import { describe, expect, it } from 'vitest';
import { runTransactionWithIdentifier } from './identifiers.js';
import { mongo } from './odm.js';
import {
  backoffDelay,
  runInTransaction,
  TransactionError,
  type TransactionRunnerOptions,
} from './transaction-runner.js';

const TRANSIENT = 'TransientTransactionError';
const UNKNOWN = 'UnknownTransactionCommitResult';

function labelled(...labels: string[]) {
  const error = new mongo.MongoError('fake');
  for (const label of labels) error.addErrorLabel(label);
  return error;
}

/** `commits` lists the outcome of each commit call; calls beyond it succeed. */
function fake(commits: (Error | undefined)[] = [], abortFails = false) {
  const log: string[] = [];
  const options: unknown[] = [];
  let call = 0;
  const session = {
    startTransaction: (given: unknown) => {
      options.push(given);
      log.push('start');
    },
    commitTransaction: () => {
      log.push('commit');
      const error = commits[call++];
      return error === undefined ? Promise.resolve() : Promise.reject(error);
    },
    abortTransaction: () => {
      log.push('abort');
      return abortFails ? Promise.reject(new Error('abort failed')) : Promise.resolve();
    },
    endSession: () => {
      log.push('end');
      return Promise.resolve();
    },
  };
  const provider = { startSession: () => Promise.resolve(session) };
  const count = (entry: string) => log.filter((item) => item === entry).length;
  return { provider, session, log, options, count };
}

const quick: TransactionRunnerOptions = { delay: () => Promise.resolve() };

async function outcome(
  sessions: ReturnType<typeof fake>,
  work: (attempt: number) => Promise<string>,
  options: TransactionRunnerOptions = quick,
) {
  let bodies = 0;
  const result: unknown = await runInTransaction(
    sessions.provider,
    (_session, attempt) => {
      bodies += 1;
      return work(attempt);
    },
    options,
  ).catch((error: unknown) => error);
  return { result, bodies, commits: sessions.count('commit'), ended: sessions.count('end') };
}

const done = () => Promise.resolve('done');
const code = (result: unknown) => (result instanceof TransactionError ? result.code : result);

describe('T-DB-07 success and body failures', () => {
  it('commits once with majority and snapshot concerns and ends the session', async () => {
    const sessions = fake();
    await expect(outcome(sessions, done)).resolves.toStrictEqual({
      result: 'done',
      bodies: 1,
      commits: 1,
      ended: 1,
    });
    expect(sessions.log).toStrictEqual(['start', 'commit', 'end']);
    expect(sessions.options[0]).toMatchObject({
      readPreference: 'primary',
      readConcern: { level: 'snapshot' },
      writeConcern: { w: 'majority' },
    });
  });

  it('aborts and propagates a business error unchanged', async () => {
    const sessions = fake();
    const error = new Error('business');
    const { result, bodies } = await outcome(sessions, () => Promise.reject(error));
    expect(result).toBe(error);
    expect(bodies).toBe(1);
    expect(sessions.log).toStrictEqual(['start', 'abort', 'end']);
  });

  it('keeps the original error when the abort also fails', async () => {
    const error = new Error('business');
    const { result, ended } = await outcome(fake([], true), () => Promise.reject(error));
    expect(result).toBe(error);
    expect(ended).toBe(1);
  });

  it('reruns the body after a transient error', async () => {
    const sessions = fake();
    const result = await outcome(sessions, (attempt) =>
      attempt < 3 ? Promise.reject(labelled(TRANSIENT)) : done(),
    );
    expect(result).toStrictEqual({ result: 'done', bodies: 3, commits: 1, ended: 1 });
    expect(sessions.count('abort')).toBe(2);
  });

  it('gives CONCURRENT_MODIFICATION after exactly 5 body attempts', async () => {
    const error = labelled(TRANSIENT);
    const pauses: number[] = [];
    const { result, bodies, commits } = await outcome(fake(), () => Promise.reject(error), {
      random: () => 1,
      delay: (milliseconds) => {
        pauses.push(milliseconds);
        return Promise.resolve();
      },
    });
    expect(code(result)).toBe('CONCURRENT_MODIFICATION');
    expect(result).toMatchObject({ cause: error });
    expect([bodies, commits]).toStrictEqual([5, 0]);
    expect(pauses).toStrictEqual([10, 20, 40, 80]);
  });

  it('starts no further attempt once the deadline has passed', async () => {
    let time = 0;
    const { result, bodies } = await outcome(
      fake(),
      () => {
        time += 60;
        return Promise.reject(labelled(TRANSIENT));
      },
      { ...quick, deadlineMs: 100, now: () => time },
    );
    expect(code(result)).toBe('CONCURRENT_MODIFICATION');
    expect(bodies).toBe(2);
  });

  it('retries only what retryOn accepts, and throws its error on exhaustion', async () => {
    const retryable = new Error('retryable');
    const exhausted = new Error('exhausted');
    const options = {
      ...quick,
      retryOn: (error: unknown) => (error === retryable ? exhausted : undefined),
    };
    const accepted = await outcome(fake(), () => Promise.reject(retryable), options);
    expect(accepted.result).toBe(exhausted);
    expect(accepted.bodies).toBe(5);
    const other = new Error('other');
    const refused = await outcome(fake(), () => Promise.reject(other), options);
    expect(refused.result).toBe(other);
    expect(refused.bodies).toBe(1);
  });
});

describe('T-DB-07 commit outcomes', () => {
  const unknown = () => labelled(UNKNOWN);

  it.each([1, 2])('repeats only the commit after %d unknown results', async (failures) => {
    const sessions = fake(Array.from({ length: failures }, unknown));
    await expect(outcome(sessions, done)).resolves.toMatchObject({
      result: 'done',
      bodies: 1,
      commits: failures + 1,
    });
  });

  it('reports an unknown outcome after 3 commit calls and never reruns the body', async () => {
    const result = await outcome(fake([unknown(), unknown(), unknown(), unknown()]), done);
    expect(code(result.result)).toBe('TRANSACTION_OUTCOME_UNKNOWN');
    expect(result).toMatchObject({ bodies: 1, commits: 3, ended: 1 });
  });

  it('treats an unknown label as unknown even when also transient', async () => {
    const both = () => labelled(UNKNOWN, TRANSIENT);
    const result = await outcome(fake([both(), both(), both()]), done);
    expect(code(result.result)).toBe('TRANSACTION_OUTCOME_UNKNOWN');
    expect(result.bodies).toBe(1);
  });

  it.each([
    ['a transient', () => labelled(TRANSIENT)],
    ['an unlabelled', () => new Error('late')],
  ])('stays unknown when %s error follows an unknown commit', async (_label, later) => {
    const result = await outcome(fake([unknown(), later()]), done);
    expect(code(result.result)).toBe('TRANSACTION_OUTCOME_UNKNOWN');
    expect(result).toMatchObject({ bodies: 1, commits: 2 });
  });

  it('reruns the body after a first-answer transient commit error', async () => {
    const result = await outcome(fake([labelled(TRANSIENT)]), done);
    expect(result).toStrictEqual({ result: 'done', bodies: 2, commits: 2, ended: 1 });
  });

  it('bounds transient commit failures at 5 bodies', async () => {
    const result = await outcome(fake(Array.from({ length: 9 }, () => labelled(TRANSIENT))), done);
    expect(code(result.result)).toBe('CONCURRENT_MODIFICATION');
    expect(result).toMatchObject({ bodies: 5, commits: 5, ended: 1 });
  });

  it('treats an unlabelled first commit error as unknown, never as a failure', async () => {
    const selection = () =>
      Object.assign(new Error('selection'), { name: 'MongoServerSelectionError' });
    const result = await outcome(fake([selection(), selection(), selection()]), done);
    expect(code(result.result)).toBe('TRANSACTION_OUTCOME_UNKNOWN');
    expect(result.bodies).toBe(1);
    expect(result.ended).toBe(1);
    // The second unlabelled answer after an unknown one ends the commit retries.
    expect(result.commits).toBe(2);
  });

  it('resends only the commit after an unlabelled error, and can succeed', async () => {
    const result = await outcome(fake([new Error('connection lost')]), done);
    expect(result).toStrictEqual({ result: 'done', bodies: 1, commits: 2, ended: 1 });
  });
});

describe('T-DB-07 nesting and backoff', () => {
  it('refuses a nested transaction', async () => {
    const inner = fake();
    await expect(
      runInTransaction(fake().provider, () => runInTransaction(inner.provider, done)),
    ).rejects.toThrow('Nested transactions are not supported.');
    expect(inner.log).toStrictEqual([]);
  });

  it('allows independent concurrent transactions and a later one', async () => {
    await expect(
      Promise.all([
        runInTransaction(fake().provider, done),
        runInTransaction(fake().provider, done),
      ]),
    ).resolves.toStrictEqual(['done', 'done']);
    await expect(runInTransaction(fake().provider, done)).resolves.toBe('done');
  });

  it.each([1, 2, 3, 4, 5, 20])('keeps the delay of attempt %d within 5..100 ms', (attempt) => {
    expect(backoffDelay(attempt, () => 0)).toBe(5);
    expect(backoffDelay(attempt, () => 1)).toBeLessThanOrEqual(100);
    expect(backoffDelay(attempt, () => 1)).toBeGreaterThan(5);
  });
});

describe('T-CON-05 identifier retry shares the body-attempt limit', () => {
  const collision = () =>
    Object.assign(new Error('duplicate'), { code: 11_000, keyPattern: { accountNumber: 1 } });

  async function run(work: (attempt: number) => Error | undefined) {
    const used: string[] = [];
    let next = 0;
    let attempt = 0;
    const result: unknown = await runTransactionWithIdentifier(
      fake().provider,
      'ACC',
      (_session, identifier) => {
        used.push(identifier);
        const error = work((attempt += 1));
        return error === undefined ? Promise.resolve('done') : Promise.reject(error);
      },
      { ...quick, generate: () => String((next += 1)) },
    ).catch((error: unknown) => error);
    return { result, used };
  }

  it('keeps the identifier after a transient conflict and changes it after a collision', async () => {
    const errors = [labelled(TRANSIENT), collision()];
    await expect(run((attempt) => errors[attempt - 1])).resolves.toStrictEqual({
      result: 'done',
      used: ['1', '1', '2'],
    });
  });

  it('fails after 5 identifiers', async () => {
    const { result, used } = await run(collision);
    expect(result).toMatchObject({ code: 'IDENTIFIER_GENERATION_FAILED' });
    expect(used).toStrictEqual(['1', '2', '3', '4', '5']);
  });

  it('never exceeds 5 bodies when conflicts and collisions mix', async () => {
    const { result, used } = await run((attempt) =>
      attempt < 3 ? labelled(TRANSIENT) : collision(),
    );
    expect(result).toMatchObject({ code: 'IDENTIFIER_GENERATION_FAILED' });
    expect(used).toHaveLength(5);
  });
});
