/**
 * A real server without a replica set is refused. Uses a throwaway `mongod` without
 * data of interest, in a temporary folder. Skipped in CI, which provides a service.
 */
import { type ChildProcess, spawn } from 'node:child_process';
import { once } from 'node:events';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { isPortOpen } from '../../../scripts/db/lib/instance.js';
import { isExternalInstance, mongodExecutable } from '../../../scripts/db/lib/layout.js';
import { connectDatabase } from '../../config/database.js';
import { freePort } from '../support/server-process.js';

describe.skipIf(isExternalInstance(process.env))('T-DB-02 a standalone server', () => {
  let folder = '';
  let port = 0;
  let server: ChildProcess | undefined;

  beforeAll(async () => {
    folder = mkdtempSync(path.join(tmpdir(), 'bankmanager-standalone-'));
    port = await freePort();
    server = spawn(
      mongodExecutable(process.env),
      [
        ...['--dbpath', folder, '--port', String(port), '--bind_ip', '127.0.0.1'],
        ...['--wiredTigerCacheSizeGB', '0.25', '--logpath', path.join(folder, 'server.log')],
      ],
      { stdio: 'ignore', windowsHide: true },
    );
    const deadline = Date.now() + 60_000;
    while (!(await isPortOpen(port))) {
      if (server.exitCode !== null || Date.now() > deadline) {
        throw new Error('The throwaway server did not start.');
      }
      await sleep(500);
    }
  }, 90_000);

  afterAll(async () => {
    if (server !== undefined && server.exitCode === null) {
      const exited = once(server, 'exit');
      server.kill();
      await exited;
    }
    if (folder !== '') {
      rmSync(folder, { recursive: true, force: true, maxRetries: 10, retryDelay: 500 });
    }
  }, 60_000);

  it('is refused instead of being used without transactions', async () => {
    const attempt = connectDatabase({
      host: '127.0.0.1',
      port,
      database: 'bankmanager_test',
      replicaSet: 'rs0',
      username: 'unused',
      password: 'unused',
      authSource: 'bankmanager_test',
      connectTimeoutMs: 2_000,
      serverSelectionTimeoutMs: 3_000,
    });

    await expect(attempt).rejects.toMatchObject({
      name: 'DatabaseStartupError',
      code: 'DATABASE_UNREACHABLE',
    });
  });
});
