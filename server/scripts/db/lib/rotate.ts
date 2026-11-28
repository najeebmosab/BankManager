/**
 * Replaces the passwords of the three database users and the key file of one local
 * instance, keeping its data. Values are never printed.
 *
 * Every step writes the new value beside the current file, applies it, proves it, and
 * only then replaces the file. After an interruption, running the command again
 * continues from the staged files.
 */
import { copyFileSync, existsSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';
import { DATABASE_TARGETS } from '../../../src/config/database-targets.js';
import type { CredentialKind } from '../../../src/config/local-files.js';
import { describeDatabaseError } from '../../../src/shared/database-errors.js';
import { inspectInstance, isPortOpen, startInstance, stopInstance } from './instance.js';
import { type InstanceLayout, isExternalInstance } from './layout.js';
import { adminClient, directClient, withConnection } from './mongo.js';
import {
  type AdminCredentials,
  partialPath,
  previousPath,
  promoteSecret,
  readAdmin,
  readCredentials,
  secretFile,
  stagedPath,
  stageSecret,
} from './secrets.js';

const AUTHENTICATION_FAILED = 18;
const PRIMARY_TIMEOUT_MS = 60_000;

async function authenticates(layout: InstanceLayout, admin: AdminCredentials): Promise<boolean> {
  const client = directClient(layout, admin);
  try {
    await client.connect();
    await client.db('admin').command({ ping: 1 });
    return true;
  } catch (error) {
    if (describeDatabaseError(error).code === AUTHENTICATION_FAILED) return false;
    throw error;
  } finally {
    await client.close();
  }
}

/** Finishes an administrator change that was applied but not yet saved. */
async function recoverAdministrator(layout: InstanceLayout): Promise<void> {
  const staged = stagedPath(layout.adminFile);
  if (!existsSync(staged)) return;
  if (await authenticates(layout, readAdmin(layout))) return;
  if (await authenticates(layout, readAdmin(layout, staged))) promoteSecret(layout, 'admin');
}

async function userAccepts(layout: InstanceLayout, kind: CredentialKind): Promise<boolean> {
  const staged = stagedPath(secretFile(layout, kind));
  try {
    await withConnection(readCredentials(layout, kind, staged), () => Promise.resolve());
    return true;
  } catch {
    // Either the change has not been applied yet, or a later step reports the fault.
    return false;
  }
}

async function rotateUser(layout: InstanceLayout, kind: CredentialKind): Promise<string> {
  stageSecret(layout, kind);
  const staged = stagedPath(secretFile(layout, kind));
  const credentials = readCredentials(layout, kind, staged);

  if (!(await userAccepts(layout, kind))) {
    const client = adminClient(layout);
    try {
      await client.connect();
      await client
        .db(DATABASE_TARGETS[layout.target].database)
        .command({ updateUser: credentials.username, pwd: credentials.password });
    } finally {
      await client.close();
    }
    await withConnection(credentials, () => Promise.resolve());
  }
  promoteSecret(layout, kind);
  return `password of ${credentials.username} replaced`;
}

async function rotateAdministrator(layout: InstanceLayout): Promise<string> {
  stageSecret(layout, 'admin');
  const next = readAdmin(layout, stagedPath(layout.adminFile));
  const client = adminClient(layout);
  try {
    await client.connect();
    await client.db('admin').command({ updateUser: next.username, pwd: next.password });
  } finally {
    await client.close();
  }
  if (!(await authenticates(layout, next))) {
    throw new Error('The new administrator password was not accepted. Run the command again.');
  }
  promoteSecret(layout, 'admin');
  return `password of ${next.username} replaced`;
}

async function runsAsPrimary(layout: InstanceLayout): Promise<boolean> {
  const deadline = Date.now() + PRIMARY_TIMEOUT_MS;
  for (;;) {
    if ((await inspectInstance(layout)).state === 'running') {
      const client = adminClient(layout);
      try {
        await client.connect();
        const hello = await client.db('admin').command({ hello: 1 });
        if (hello['isWritablePrimary'] === true) return true;
      } finally {
        await client.close();
      }
    }
    if (Date.now() > deadline) return false;
    await sleep(500);
  }
}

/** After an interrupted key step the old key, which is known to work, is put back. */
async function restoreInterruptedKeyFile(layout: InstanceLayout): Promise<void> {
  const previous = previousPath(layout.keyFile);
  if (existsSync(previous) && !(await isPortOpen(layout.port))) {
    renameSync(previous, layout.keyFile);
  }
}

/**
 * A single-member replica set can take a new key file across one restart. The old key
 * is kept until the instance has proved to work with the new one.
 */
async function rotateKeyFile(layout: InstanceLayout): Promise<string> {
  const previous = previousPath(layout.keyFile);
  stageSecret(layout, 'keyfile');
  try {
    await stopInstance(layout);
    // The backup appears under its name only when it is complete.
    const partial = partialPath(previous);
    rmSync(partial, { force: true });
    copyFileSync(layout.keyFile, partial);
    renameSync(partial, previous);
    promoteSecret(layout, 'keyfile');
    await startInstance(layout);
    if (!(await runsAsPrimary(layout))) throw new Error('no writable primary');
  } catch (error) {
    // Best effort to bring the instance back with the old key; the first error is kept.
    try {
      await restoreInterruptedKeyFile(layout);
      await startInstance(layout);
    } catch {
      // Reported below.
    }
    throw new Error(
      `Replacing the key file did not finish. See ${layout.logFile} and run the command again.`,
      { cause: error },
    );
  }
  rmSync(previous, { force: true });
  return 'key file replaced and instance restarted';
}

/**
 * Refuses a second rotation of the same instance. A lock left by a killed run is never
 * taken over: removing it is a decision for the person running the tool.
 */
function lock(layout: InstanceLayout): () => void {
  const file = path.join(layout.directory, 'rotate.lock');
  try {
    writeFileSync(file, String(process.pid), { flag: 'wx' });
  } catch (error) {
    if (!existsSync(file)) throw error;
    throw new Error(
      `Another rotation of "${layout.target}" is running or was interrupted. ` +
        `If none is running, delete ${file} and run the command again.`,
      { cause: error },
    );
  }
  return () => {
    rmSync(file, { force: true });
  };
}

export async function rotateInstance(layout: InstanceLayout): Promise<string[]> {
  if (isExternalInstance(process.env)) {
    throw new Error('An external instance is not rotated by this tooling.');
  }
  const secrets = [layout.keyFile, layout.adminFile, layout.appFile, layout.ownerFile];
  if (!secrets.every((file) => existsSync(file)) || !existsSync(layout.provisionedFile)) {
    throw new Error(`"${layout.target}" is not a provisioned instance. Nothing was changed.`);
  }
  const unlock = lock(layout);
  try {
    // Leftovers of an interrupted write are never used.
    for (const file of secrets) rmSync(partialPath(file), { force: true });
    return await rotateLocked(layout);
  } finally {
    unlock();
  }
}

/** Stops an instance that this run started, without replacing an earlier error. */
async function stopAgain(layout: InstanceLayout): Promise<void> {
  try {
    await recoverAdministrator(layout);
    await stopInstance(layout);
  } catch {
    process.stderr.write(
      `The ${layout.target} instance was started for the rotation and is still running.\n`,
    );
  }
}

async function rotateLocked(layout: InstanceLayout): Promise<string[]> {
  await restoreInterruptedKeyFile(layout);
  const startedHere = !(await isPortOpen(layout.port));
  if (startedHere) await startInstance(layout);
  try {
    await recoverAdministrator(layout);
    const { state } = await inspectInstance(layout);
    if (state !== 'running') {
      throw new Error(
        `The server on port ${String(layout.port)} is not verified as this instance (${state}). Nothing was changed.`,
      );
    }
    // A server that has just started may not accept writes yet.
    if (!(await runsAsPrimary(layout))) {
      throw new Error('The instance has no writable primary. Nothing was changed.');
    }
    return [
      await rotateUser(layout, 'app'),
      await rotateUser(layout, 'owner'),
      await rotateAdministrator(layout),
      await rotateKeyFile(layout),
    ];
  } finally {
    if (startedHere) await stopAgain(layout);
  }
}
