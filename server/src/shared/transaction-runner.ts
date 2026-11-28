import { AsyncLocalStorage } from 'node:async_hooks';
import { setTimeout as sleep } from 'node:timers/promises';
import { mongo } from './odm.js';

/**
 * Runs a unit of work in a MongoDB transaction (08 §7, ADR-006).
 *
 * Two different retries, never mixed:
 * - **Body retry:** the transaction is known to have aborted (a transient error), so the
 *   whole unit of work runs again and re-reads everything. At most 5 body attempts.
 * - **Commit retry:** the outcome of a commit is unknown, so only the commit is sent
 *   again. At most 3 commit calls. The body is never run again after an unknown commit.
 *
 * The driver's own `withTransaction` is deliberately not used: its time-based retry
 * would not honour these limits.
 */
export const MAX_BODY_ATTEMPTS = 5;
export const MAX_COMMIT_ATTEMPTS = 3;
const MIN_BACKOFF_MS = 5;
const MAX_BACKOFF_MS = 100;
/** No further body attempt starts after this much time. */
export const DEFAULT_DEADLINE_MS = 15_000;
/** Upper bounds for the server-side commit and its majority acknowledgement. */
export const COMMIT_TIMEOUT_MS = 5_000;

export const TRANSACTION_OPTIONS = {
  readPreference: 'primary',
  readConcern: { level: 'snapshot' },
  writeConcern: { w: 'majority', wtimeoutMS: COMMIT_TIMEOUT_MS },
  maxCommitTimeMS: COMMIT_TIMEOUT_MS,
} as const;

/** The part of a driver session the runner needs; `ClientSession` satisfies it. */
export interface TransactionSession {
  startTransaction(options: typeof TRANSACTION_OPTIONS): void;
  commitTransaction(): Promise<unknown>;
  abortTransaction(): Promise<unknown>;
  endSession(): Promise<void>;
}

export interface SessionProvider<S extends TransactionSession> {
  startSession(): Promise<S>;
}

export type TransactionFailureCode = 'CONCURRENT_MODIFICATION' | 'TRANSACTION_OUTCOME_UNKNOWN';

export class TransactionError extends Error {
  override readonly name = 'TransactionError';

  constructor(
    readonly code: TransactionFailureCode,
    options: { cause: unknown },
  ) {
    super(
      code === 'CONCURRENT_MODIFICATION'
        ? 'The operation conflicted with concurrent changes.'
        : 'The outcome of the operation is unknown.',
      options,
    );
  }
}

export interface TransactionRunnerOptions {
  /**
   * Lets a caller treat another aborted-body error as retryable (an identifier
   * collision). Returns the error to throw if the attempts are exhausted, or
   * `undefined` when the error is not retryable. It shares the body-attempt limit.
   */
  readonly retryOn?: ((error: unknown) => Error | undefined) | undefined;
  readonly deadlineMs?: number | undefined;
  readonly delay?: ((milliseconds: number) => Promise<unknown>) | undefined;
  readonly random?: (() => number) | undefined;
  readonly now?: (() => number) | undefined;
}

const activeTransaction = new AsyncLocalStorage<true>();

export function hasErrorLabel(error: unknown, label: string): boolean {
  return error instanceof mongo.MongoError && error.hasErrorLabel(label);
}

/** Jittered, exponentially widening delay between 5 and 100 milliseconds. */
export function backoffDelay(attempt: number, random: () => number = Math.random): number {
  const ceiling = Math.min(MAX_BACKOFF_MS, MIN_BACKOFF_MS * 2 ** attempt);
  return Math.round(MIN_BACKOFF_MS + random() * (ceiling - MIN_BACKOFF_MS));
}

type CommitResult = { readonly committed: true } | { readonly retryBody: unknown };

async function commit(
  session: TransactionSession,
  pause: (attempt: number) => Promise<unknown>,
): Promise<CommitResult> {
  let unknownSeen = false;
  for (let attempt = 1; ; attempt += 1) {
    try {
      await session.commitTransaction();
      return { committed: true };
    } catch (error) {
      const labelledUnknown = hasErrorLabel(error, 'UnknownTransactionCommitResult');
      const transient = hasErrorLabel(error, 'TransientTransactionError');
      // The only proof that nothing was committed: a first answer that is transient.
      if (!unknownSeen && transient && !labelledUnknown) return { retryBody: error };
      // Anything else leaves the outcome unknown. The driver does not label every such
      // error: after its own internal retry, a failure such as server selection arrives
      // without a label although the first attempt may have committed.
      if (attempt < MAX_COMMIT_ATTEMPTS && (labelledUnknown || !unknownSeen)) {
        unknownSeen = true;
        await pause(attempt);
        continue;
      }
      throw new TransactionError('TRANSACTION_OUTCOME_UNKNOWN', { cause: error });
    }
  }
}

/**
 * `work` must pass the session to every operation, must not run operations of the same
 * session in parallel, and must have no effect outside the database, because it can run
 * more than once.
 */
export async function runInTransaction<S extends TransactionSession, T>(
  provider: SessionProvider<S>,
  work: (session: S, attempt: number) => Promise<T>,
  options: TransactionRunnerOptions = {},
): Promise<T> {
  if (activeTransaction.getStore() === true) {
    throw new Error('Nested transactions are not supported.');
  }
  const {
    retryOn,
    deadlineMs = DEFAULT_DEADLINE_MS,
    delay = sleep,
    random = Math.random,
    now = Date.now,
  } = options;
  const pause = (attempt: number) => delay(backoffDelay(attempt, random));
  const deadline = now() + deadlineMs;
  const session = await provider.startSession();

  try {
    for (let attempt = 1; ; attempt += 1) {
      session.startTransaction(TRANSACTION_OPTIONS);
      let failure: unknown;
      let exhausted: Error | undefined;
      let result: { readonly value: T } | undefined;

      try {
        result = { value: await activeTransaction.run(true, () => work(session, attempt)) };
      } catch (error) {
        // The abort result is irrelevant: an uncommitted transaction cannot take effect.
        await session.abortTransaction().catch(() => undefined);
        if (hasErrorLabel(error, 'TransientTransactionError')) {
          exhausted = new TransactionError('CONCURRENT_MODIFICATION', { cause: error });
        } else {
          exhausted = retryOn?.(error);
          if (exhausted === undefined) throw error;
        }
        failure = error;
      }

      if (result !== undefined) {
        const outcome = await commit(session, pause);
        if ('committed' in outcome) return result.value;
        failure = outcome.retryBody;
        exhausted = new TransactionError('CONCURRENT_MODIFICATION', { cause: failure });
      }

      if (attempt >= MAX_BODY_ATTEMPTS || now() >= deadline) {
        throw exhausted ?? failure;
      }
      await pause(attempt);
    }
  } finally {
    await session.endSession();
  }
}
