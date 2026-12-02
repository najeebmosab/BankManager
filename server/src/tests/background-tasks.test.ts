/** Work after a response: tracked, awaitable, and waited for only so long (D2). */
import { once } from 'node:events';
import { createServer, request as httpRequest } from 'node:http';
import type { AddressInfo } from 'node:net';
import { describe, expect, it } from 'vitest';
import {
  BACKGROUND_DRAIN_MS,
  closeServer,
  drainAndDisconnect,
  SERVER_CLOSE_MS,
  SHUTDOWN_TIMEOUT_MS,
} from '../shutdown.js';
import { createBackgroundTasks } from '../shared/background-tasks.js';
import { createLogger } from '../shared/logger.js';

function gate() {
  let open: () => void = () => undefined;
  const opened = new Promise<void>((resolve) => {
    open = resolve;
  });
  return { open, opened };
}

const ignore = () => undefined;

describe('background tasks', () => {
  it('starts a task only after the current turn', async () => {
    const tasks = createBackgroundTasks();
    let started = false;
    tasks.run(() => {
      started = true;
      return Promise.resolve();
    }, ignore);
    await Promise.resolve();
    expect(started).toBe(false);

    await tasks.settle();

    expect(started).toBe(true);
  });

  it('waits for all pending work, also work added by it', async () => {
    const tasks = createBackgroundTasks();
    const first = gate();
    const done: string[] = [];
    tasks.run(async () => {
      await first.opened;
      tasks.run(() => {
        done.push('second');
        return Promise.resolve();
      }, ignore);
      done.push('first');
    }, ignore);
    const settled = tasks.settle();
    expect(done).toStrictEqual([]);
    first.open();

    await expect(settled).resolves.toBe(true);
    expect(done).toStrictEqual(['first', 'second']);
  });

  it('hands a failure, thrown or rejected, to the error handler only', async () => {
    const tasks = createBackgroundTasks();
    const failures: unknown[] = [];
    const collect = (error: unknown) => void failures.push(error);
    tasks.run(() => Promise.reject(new Error('rejected')), collect);
    tasks.run(() => {
      throw new Error('thrown');
    }, collect);

    await expect(tasks.settle(1_000)).resolves.toBe(true);

    expect(failures).toHaveLength(2);
  });

  it('gives up after the limit, and succeeds when asked again later', async () => {
    const tasks = createBackgroundTasks();
    const held = gate();
    tasks.run(() => held.opened, ignore);

    await expect(tasks.settle(30)).resolves.toBe(false);
    held.open();
    await expect(tasks.settle(1_000)).resolves.toBe(true);
  });
});

describe('shutdown', () => {
  function setup() {
    const tasks = createBackgroundTasks();
    const events: string[] = [];
    const logLines: string[] = [];
    return {
      tasks,
      events,
      logLines,
      logger: createLogger('warn', (line) => logLines.push(line)),
      disconnect: () => {
        events.push('disconnected');
        return Promise.resolve();
      },
    };
  }

  it('closes the database only after pending work', async () => {
    const { events, logLines, ...dependencies } = setup();
    dependencies.tasks.run(async () => {
      await new Promise((resolve) => setTimeout(resolve, 40));
      events.push('work done');
    }, ignore);

    await drainAndDisconnect(dependencies);

    expect(events).toStrictEqual(['work done', 'disconnected']);
    expect(logLines).toStrictEqual([]);
  });

  it('abandons work that does not finish in time, and says so', async () => {
    const { events, logLines, ...dependencies } = setup();
    const held = gate();
    dependencies.tasks.run(() => held.opened, ignore);

    await drainAndDisconnect({ ...dependencies, drainMs: 30 });

    expect(events).toStrictEqual(['disconnected']);
    expect(logLines.join()).toContain('background work was abandoned');
    held.open();
  });
});

describe('closing the server', () => {
  /** A listening server with one request that it never answers. */
  async function withUnansweredRequest() {
    const server = createServer();
    server.listen(0, '127.0.0.1');
    await once(server, 'listening');
    const { port } = server.address() as AddressInfo;
    const arrived = once(server, 'request');
    const call = httpRequest({ port, host: '127.0.0.1' });
    const ended = new Promise<void>((resolve) => {
      call.on('error', () => {
        resolve();
      });
    });
    call.end();
    await arrived;
    return { server, ended };
  }

  it('gives up on a request that does not finish, so that the rest still runs', async () => {
    const { server, ended } = await withUnansweredRequest();
    const lines: string[] = [];
    const logger = createLogger('debug', (line) => lines.push(line));
    const done: string[] = [];

    try {
      await closeServer({ server, logger, closeMs: 50 });
      await drainAndDisconnect({
        tasks: createBackgroundTasks(),
        disconnect: () => {
          done.push('disconnected');
          return Promise.resolve();
        },
        logger,
      });

      await ended;
      expect(done).toStrictEqual(['disconnected']);
      expect(lines.join('')).toContain('requests in progress were abandoned at shutdown');
    } finally {
      server.closeAllConnections();
    }
  });

  it('returns as soon as the server has closed, saying nothing', async () => {
    const server = createServer();
    server.listen(0, '127.0.0.1');
    await once(server, 'listening');
    const lines: string[] = [];

    await closeServer({ server, logger: createLogger('debug', (line) => lines.push(line)) });

    expect(server.listening).toBe(false);
    expect(lines).toStrictEqual([]);
  });

  it('leaves the process time for both steps and the database', () => {
    expect(SHUTDOWN_TIMEOUT_MS).toBeGreaterThan(SERVER_CLOSE_MS + BACKGROUND_DRAIN_MS);
  });
});
