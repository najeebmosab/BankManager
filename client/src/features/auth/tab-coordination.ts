/**
 * Coordination between the tabs of one browser (11, section 4): one session operation at
 * a time through Web Locks, and sign-in and sign-out announced through BroadcastChannel.
 * It is an availability measure only. The server stays correct without it, so a missing
 * or failing browser feature degrades to this tab alone. No message carries a token.
 */
export type SessionMessage = { type: 'signed-in'; employeeId: string } | { type: 'signed-out' };

export interface TabCoordinator {
  /** Runs `task` once, after every earlier session operation here and in other tabs. */
  withLock<T>(task: () => Promise<T>): Promise<T>;
  /** Tells the other tabs. The sender does not receive its own message. */
  announce(message: SessionMessage): void;
  /** Returns the function that stops listening. */
  listen(handler: (message: SessionMessage) => void): () => void;
}

/** The part of `LockManager` that is used. */
export interface LockProvider {
  request(
    name: string,
    options: { signal: AbortSignal },
    callback: () => Promise<void>,
  ): Promise<unknown>;
}

/** The part of `BroadcastChannel` that is used. */
export interface ChannelLike {
  postMessage(message: unknown): void;
  addEventListener(type: 'message', listener: (event: { data: unknown }) => void): void;
  removeEventListener(type: 'message', listener: (event: { data: unknown }) => void): void;
}

export interface TabEnvironment {
  locks: LockProvider | undefined;
  openChannel: ((name: string) => ChannelLike) | undefined;
  /** How long to wait for another tab before going on without the lock. */
  lockWaitMs?: number;
}

export const SESSION_LOCK = 'bankmanager.session';
export const SESSION_CHANNEL = 'bankmanager.session';
/**
 * Longer than one call made under the lock. A renewal with retries can take longer; a
 * waiting tab then proceeds, and the server's single rotation remains the safeguard.
 */
const LOCK_WAIT_MS = 30_000;

function browserEnvironment(): TabEnvironment {
  return {
    locks: 'locks' in navigator ? navigator.locks : undefined,
    openChannel:
      typeof BroadcastChannel === 'function' ? (name) => new BroadcastChannel(name) : undefined,
  };
}

function readMessage(data: unknown): SessionMessage | null {
  if (typeof data !== 'object' || data === null || !('type' in data)) return null;
  if (data.type === 'signed-out') return { type: 'signed-out' };
  if (data.type === 'signed-in' && 'employeeId' in data && typeof data.employeeId === 'string') {
    return { type: 'signed-in', employeeId: data.employeeId };
  }
  return null;
}

export function createTabCoordinator(
  environment: TabEnvironment = browserEnvironment(),
): TabCoordinator {
  const { locks, openChannel, lockWaitMs = LOCK_WAIT_MS } = environment;
  let channel: ChannelLike | null | undefined;
  /** This tab's own queue, which also orders operations when there are no Web Locks. */
  let queue: Promise<unknown> = Promise.resolve();

  /** Opened on first use; `null` when the browser has none or refuses it. */
  const openOnce = () => {
    if (channel === undefined) {
      try {
        channel = openChannel?.(SESSION_CHANNEL) ?? null;
      } catch {
        channel = null;
      }
    }
    return channel;
  };

  async function acrossTabs<T>(task: () => Promise<T>): Promise<T> {
    if (!locks) return task();
    let running: Promise<T> | undefined;
    const run = () => (running ??= task());
    const abort = new AbortController();
    const timer = setTimeout(() => {
      abort.abort();
    }, lockWaitMs);
    try {
      await locks.request(SESSION_LOCK, { signal: abort.signal }, async () => {
        clearTimeout(timer);
        await run();
      });
    } catch {
      // Either the task failed, which `run` reports below, or no lock was granted, and
      // the task runs without one.
    } finally {
      clearTimeout(timer);
    }
    return run();
  }

  return {
    withLock<T>(task: () => Promise<T>): Promise<T> {
      const result = queue.then(() => acrossTabs(task));
      queue = result.catch(() => undefined);
      return result;
    },
    announce(message) {
      openOnce()?.postMessage(message);
    },
    listen(handler) {
      const open = openOnce();
      if (!open) return () => undefined;
      const listener = (event: { data: unknown }) => {
        const message = readMessage(event.data);
        if (message) handler(message);
      };
      open.addEventListener('message', listener);
      return () => {
        open.removeEventListener('message', listener);
      };
    },
  };
}
