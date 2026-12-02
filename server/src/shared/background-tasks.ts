/**
 * Work that runs after its response was sent (D2). It is tracked, so that shutdown can
 * wait for it within a limit and tests can await it. In memory and per instance: work
 * that is still pending when the process ends is lost.
 */
export interface BackgroundTasks {
  /** Starts after the current turn. A failure goes to `onError` and nowhere else. */
  run(task: () => Promise<void>, onError: (error: unknown) => void): void;
  /** `true` once nothing is pending, or `false` when the limit passes first. */
  settle(timeoutMs?: number): Promise<boolean>;
}

export function createBackgroundTasks(): BackgroundTasks {
  const pending = new Set<Promise<void>>();

  const drain = async () => {
    // Again, because a task may have been added while waiting.
    while (pending.size > 0) await Promise.all(pending);
  };

  return {
    run(task, onError) {
      const running: Promise<void> = new Promise<void>((resolve) => setImmediate(resolve))
        .then(task)
        .catch(onError)
        .finally(() => pending.delete(running));
      pending.add(running);
    },
    async settle(timeoutMs) {
      if (timeoutMs === undefined) {
        await drain();
        return true;
      }
      let timer: NodeJS.Timeout | undefined;
      const limit = new Promise<boolean>((resolve) => {
        timer = setTimeout(() => {
          resolve(false);
        }, timeoutMs);
      });
      try {
        return await Promise.race([drain().then(() => true), limit]);
      } finally {
        clearTimeout(timer);
      }
    },
  };
}
