import { describe, expect, it, vi } from 'vitest';
import { fakeBrowser } from '@/test/session';
import { createTabCoordinator, type LockProvider } from './tab-coordination';

const none = { locks: undefined, openChannel: undefined };

function inTurn(tab: ReturnType<typeof createTabCoordinator>) {
  const events: string[] = [];
  const task = (name: string) => () =>
    new Promise<string>((resolve) => {
      events.push(`start ${name}`);
      setTimeout(() => {
        events.push(`end ${name}`);
        resolve(name);
      }, 2);
    });
  return { events, results: Promise.all([tab.withLock(task('a')), tab.withLock(task('b'))]) };
}

describe('tab coordination', () => {
  it('orders the operations of one tab without Web Locks or BroadcastChannel', async () => {
    const tab = createTabCoordinator(none);
    const { events, results } = inTurn(tab);

    await expect(results).resolves.toEqual(['a', 'b']);
    expect(events).toEqual(['start a', 'end a', 'start b', 'end b']);
    expect(() => {
      tab.announce({ type: 'signed-out' });
      tab.listen(() => undefined)();
    }).not.toThrow();
  });

  it('runs a failing task once and passes its failure on, then continues', async () => {
    for (const environment of [none, { ...fakeBrowser() }]) {
      const tab = createTabCoordinator(environment);
      const failing = vi.fn(() => Promise.reject(new Error('synthetic')));

      await expect(tab.withLock(failing)).rejects.toThrow('synthetic');
      await expect(tab.withLock(() => Promise.resolve(1))).resolves.toBe(1);
      expect(failing).toHaveBeenCalledTimes(1);
    }
  });

  it('goes on without the lock when the browser refuses it', async () => {
    const locks: LockProvider = {
      request: () => Promise.reject(new DOMException('denied', 'SecurityError')),
    };
    const task = vi.fn(() => Promise.resolve('done'));

    await expect(createTabCoordinator({ ...none, locks }).withLock(task)).resolves.toBe('done');
    expect(task).toHaveBeenCalledTimes(1);
  });

  it('goes on without the lock when another tab never releases it', async () => {
    const locks: LockProvider = {
      request: (_name, { signal }) =>
        new Promise((_resolve, reject) => {
          signal.addEventListener('abort', () => {
            reject(new DOMException('aborted', 'AbortError'));
          });
        }),
    };
    const tab = createTabCoordinator({ ...none, locks, lockWaitMs: 5 });

    await expect(tab.withLock(() => Promise.resolve('done'))).resolves.toBe('done');
  });

  it('goes on without announcements when the channel cannot be opened', () => {
    const tab = createTabCoordinator({
      locks: undefined,
      openChannel: () => {
        throw new Error('blocked');
      },
    });

    expect(() => {
      tab.announce({ type: 'signed-out' });
    }).not.toThrow();
  });

  it('delivers only well-formed messages, and only to other tabs', async () => {
    const browser = fakeBrowser();
    const sender = browser.tab();
    const own = vi.fn();
    const other = vi.fn();
    sender.listen(own);
    const stop = browser.tab().listen(other);
    const stranger = browser.openChannel();

    for (const data of [null, 'signed-out', { type: 'other' }, { type: 'signed-in' }]) {
      stranger.postMessage(data);
    }
    sender.announce({ type: 'signed-in', employeeId: 'employee-one' });
    await new Promise((resolve) => setTimeout(resolve, 0));

    expect(other.mock.calls).toEqual([[{ type: 'signed-in', employeeId: 'employee-one' }]]);
    expect(own).not.toHaveBeenCalled();

    stop();
    sender.announce({ type: 'signed-out' });
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(other).toHaveBeenCalledTimes(1);
  });
});
