/** Barriers and gates that order concurrent transactions without sleeping. */
import type { ClientSession } from 'mongoose';
import { odm } from '../../../shared/odm.js';
import { runInTransaction } from '../../../shared/transaction-runner.js';

export function createGate() {
  let open: () => void = () => undefined;
  const opened = new Promise<void>((resolve) => {
    open = resolve;
  });
  return { open, opened };
}

/** Resolves for everyone once `parties` participants have arrived. */
export function createBarrier(parties: number) {
  const gate = createGate();
  let arrived = 0;
  return {
    arrive(): Promise<void> {
      arrived += 1;
      if (arrived >= parties) gate.open();
      return gate.opened;
    },
  };
}

export type Settled<T> =
  { readonly ok: true; readonly value: T } | { readonly ok: false; readonly error: unknown };

export function settle<T>(promise: Promise<T>): Promise<Settled<T>> {
  return promise.then(
    (value): Settled<T> => ({ ok: true, value }),
    (error: unknown): Settled<T> => ({ ok: false, error }),
  );
}

/**
 * Forces one ordering of two competing transactions on the real server. `first` performs
 * its writes and stays uncommitted. `second` then runs; when its write conflicts, the
 * runner's backoff hook lets `first` commit before `second` runs again. The returned
 * `secondAttempts` is 2 exactly when a real conflict happened.
 */
export async function raceInOrder<A, B>(
  first: (session: ClientSession) => Promise<A>,
  second: (session: ClientSession) => Promise<B>,
) {
  const written = createGate();
  const release = createGate();
  const firstRun = settle(
    runInTransaction(odm.connection, async (session) => {
      const value = await first(session);
      written.open();
      await release.opened;
      return value;
    }),
  );
  // `firstRun` settles early only if `first` fails, which must not hang the test.
  await Promise.race([written.opened, firstRun]);

  let secondAttempts = 0;
  const secondResult = await settle(
    runInTransaction(
      odm.connection,
      (session, attempt) => {
        secondAttempts = attempt;
        return second(session);
      },
      {
        delay: async () => {
          release.open();
          await firstRun;
        },
      },
    ),
  );
  release.open();
  return { first: await firstRun, second: secondResult, secondAttempts };
}
