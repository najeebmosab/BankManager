/** Stopping the server: each step has its own limit, so none can skip the next. */
import type { Server } from 'node:http';
import type { BackgroundTasks } from './shared/background-tasks.js';
import type { Logger } from './shared/logger.js';

/** How long requests in progress may take to finish. */
export const SERVER_CLOSE_MS = 3_000;
/** How long accepted background work may take to finish. */
export const BACKGROUND_DRAIN_MS = 4_000;
/** The process's own limit: both steps and time to close the database. */
export const SHUTDOWN_TIMEOUT_MS = SERVER_CLOSE_MS + BACKGROUND_DRAIN_MS + 3_000;

/**
 * Stops accepting requests and waits for those in progress, but only so long; then
 * their connections are closed.
 */
export async function closeServer({
  server,
  logger,
  closeMs = SERVER_CLOSE_MS,
}: {
  readonly server: Server;
  readonly logger: Logger;
  readonly closeMs?: number;
}): Promise<void> {
  let timer: NodeJS.Timeout | undefined;
  const closed = await Promise.race([
    new Promise<boolean>((resolve) => {
      server.close(() => {
        resolve(true);
      });
    }),
    new Promise<boolean>((resolve) => {
      timer = setTimeout(resolve, closeMs, false);
    }),
  ]);
  clearTimeout(timer);
  if (!closed) {
    logger.warn('requests in progress were abandoned at shutdown');
    server.closeAllConnections();
  }
}

/** Waits for pending work, but only so long, and then closes the database. */
export async function drainAndDisconnect({
  tasks,
  disconnect,
  logger,
  drainMs = BACKGROUND_DRAIN_MS,
}: {
  readonly tasks: BackgroundTasks;
  readonly disconnect: () => Promise<void>;
  readonly logger: Logger;
  readonly drainMs?: number;
}): Promise<void> {
  if (!(await tasks.settle(drainMs))) logger.warn('background work was abandoned at shutdown');
  await disconnect();
}
