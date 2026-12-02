/**
 * Starts, inspects, and stops a project instance. No Windows service, PATH change, or
 * registry entry is involved. A process is stopped only after it has proved to be this
 * project's instance; processes are never selected by name.
 */
import { spawn, spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import net from 'node:net';
import path from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';
import { LOOPBACK_HOST, REPLICA_SET_NAME } from '../../../src/config/database-targets.js';
import { restrictToCurrentUser, systemProgram } from '../../../src/shared/restrict-access.js';
import { type InstanceLayout, mongodExecutable } from './layout.js';
import { adminClient } from './mongo.js';
import { isDirectoryEmpty, prepareSecrets } from './secrets.js';

/** Conservative limits for an 8 GB development machine. */
export const CACHE_SIZE_GB = 0.25;
export const OPLOG_SIZE_MB = 128;
const START_TIMEOUT_MS = 90_000;
const STOP_TIMEOUT_MS = 60_000;

export type InstanceState =
  | { readonly state: 'stopped' }
  /** Authenticated as its administrator and uses this data directory. */
  | { readonly state: 'running'; readonly pid: number }
  /** Our recorded process and configuration, but no administrator user yet. */
  | { readonly state: 'unprovisioned'; readonly pid: number }
  /** Something else listens on the port. */
  | { readonly state: 'foreign' };

export function isPortOpen(port: number): Promise<boolean> {
  return new Promise((resolve) => {
    const socket = net.connect({ host: LOOPBACK_HOST, port });
    const done = (open: boolean) => {
      socket.destroy();
      resolve(open);
    };
    socket.setTimeout(1_000, () => {
      done(false);
    });
    socket.once('connect', () => {
      done(true);
    });
    socket.once('error', () => {
      done(false);
    });
  });
}

export function isAlive(pid: number): boolean {
  try {
    process.kill(pid, 0);
    return true;
  } catch {
    return false;
  }
}

export function recordedPid(layout: InstanceLayout): number | undefined {
  if (!existsSync(layout.pidFile)) return undefined;
  const value: unknown = JSON.parse(readFileSync(layout.pidFile, 'utf8'));
  if (typeof value !== 'object' || value === null || !('pid' in value)) return undefined;
  return typeof value.pid === 'number' && value.pid > 0 ? value.pid : undefined;
}

function commandLine(pid: number): string {
  if (process.platform !== 'win32') {
    const file = `/proc/${String(pid)}/cmdline`;
    return existsSync(file) ? readFileSync(file, 'utf8').replaceAll('\0', ' ') : '';
  }
  const query = `(Get-CimInstance Win32_Process -Filter 'ProcessId=${String(pid)}').CommandLine`;
  const shell = systemProgram('WindowsPowerShell', 'v1.0', 'powershell.exe');
  const result = spawnSync(shell, ['-NoProfile', '-NonInteractive', '-Command', query], {
    encoding: 'utf8',
    windowsHide: true,
  });
  return result.status === 0 ? result.stdout : '';
}

/** The process listening on the port (Windows; `undefined` when it cannot be told). */
function listeningPid(port: number): number | undefined {
  const result = spawnSync(systemProgram('netstat.exe'), ['-ano', '-p', 'tcp'], {
    encoding: 'utf8',
    windowsHide: true,
  });
  if (result.status !== 0) return undefined;
  const local = `${LOOPBACK_HOST}:${String(port)}`;
  for (const line of result.stdout.split('\n')) {
    const [, address, , state, pid] = line.trim().split(/\s+/);
    if (address === local && state === 'LISTENING') return Number(pid);
  }
  return undefined;
}

/** The recorded process is a mongod started with this instance's configuration. */
export function isRecordedInstance(layout: InstanceLayout, pid: number): boolean {
  if (!isAlive(pid)) return false;
  const line = commandLine(pid);
  // The program itself must be mongod; the configuration file name also contains it.
  const program = /(^|[\\/])mongod(\.exe)?("|\s|$)/;
  return program.test(line) && line.includes(layout.configFile);
}

const samePath = (a: string, b: string) =>
  process.platform === 'win32'
    ? path.resolve(a).toLowerCase() === path.resolve(b).toLowerCase()
    : path.resolve(a) === path.resolve(b);

interface CommandLineOptions {
  readonly parsed?: { readonly storage?: { readonly dbPath?: unknown } };
}

export async function inspectInstance(layout: InstanceLayout): Promise<InstanceState> {
  if (!(await isPortOpen(layout.port))) return { state: 'stopped' };

  if (existsSync(layout.adminFile)) {
    const client = adminClient(layout);
    try {
      await client.connect();
      const admin = client.db('admin');
      const options = (await admin.command({ getCmdLineOpts: 1 })) as CommandLineOptions;
      const status = await admin.command({ serverStatus: 1 });
      const dataPath = options.parsed?.storage?.dbPath;
      if (typeof dataPath === 'string' && samePath(dataPath, layout.dataPath)) {
        return { state: 'running', pid: Number(status['pid']) };
      }
      return { state: 'foreign' };
    } catch {
      // Not authenticated: decided by the recorded process below.
    } finally {
      await client.close();
    }
  }

  const pid = recordedPid(layout);
  if (
    !existsSync(layout.provisionedFile) &&
    pid !== undefined &&
    isRecordedInstance(layout, pid) &&
    (process.platform !== 'win32' || listeningPid(layout.port) === pid)
  ) {
    return { state: 'unprovisioned', pid };
  }
  return { state: 'foreign' };
}

const quoted = (value: string) => `'${value.replaceAll("'", "''")}'`;

export function mongodConfiguration(layout: InstanceLayout): string {
  return [
    '# Generated by the BankManager database tooling.',
    'storage:',
    `  dbPath: ${quoted(layout.dataPath)}`,
    '  wiredTiger:',
    '    engineConfig:',
    `      cacheSizeGB: ${String(CACHE_SIZE_GB)}`,
    'systemLog:',
    '  destination: file',
    `  path: ${quoted(layout.logFile)}`,
    '  logAppend: true',
    'net:',
    `  bindIp: ${LOOPBACK_HOST}`,
    `  port: ${String(layout.port)}`,
    'security:',
    '  authorization: enabled',
    `  keyFile: ${quoted(layout.keyFile)}`,
    'replication:',
    `  replSetName: ${REPLICA_SET_NAME}`,
    `  oplogSizeMB: ${String(OPLOG_SIZE_MB)}`,
    '',
  ].join('\n');
}

export async function startInstance(
  layout: InstanceLayout,
): Promise<'started' | 'already running'> {
  const current = await inspectInstance(layout);
  if (current.state === 'running' || current.state === 'unprovisioned') return 'already running';
  if (current.state === 'foreign') {
    throw new Error(
      `Port ${String(layout.port)} is used by a process that is not this instance. Nothing was changed.`,
    );
  }

  const stale = recordedPid(layout);
  if (stale !== undefined && isRecordedInstance(layout, stale)) {
    throw new Error(
      `Process ${String(stale)} of this instance is still running without listening.`,
    );
  }
  const executable = mongodExecutable(process.env);
  if (!existsSync(executable)) {
    throw new Error(`mongod was not found at ${executable}. See the local setup document.`);
  }
  prepareSecrets(layout);
  // A data directory this tooling did not configure is never adopted.
  if (!isDirectoryEmpty(layout.dataPath) && !existsSync(layout.configFile)) {
    throw new Error(`${layout.dataPath} holds data this tooling did not create.`);
  }
  mkdirSync(layout.dataPath, { recursive: true });
  mkdirSync(layout.logDirectory, { recursive: true });
  restrictToCurrentUser(layout.directory);
  restrictToCurrentUser(layout.logDirectory);
  writeFileSync(layout.configFile, mongodConfiguration(layout));

  const child = spawn(executable, ['--config', layout.configFile], {
    detached: true,
    stdio: 'ignore',
    windowsHide: true,
  });
  let exitCode: number | null | undefined;
  child.once('exit', (code) => {
    exitCode = code;
  });
  child.once('error', () => {
    exitCode = -1;
  });
  if (child.pid === undefined) throw new Error('mongod could not be started.');
  writeFileSync(layout.pidFile, `${JSON.stringify({ pid: child.pid, port: layout.port })}\n`);

  const deadline = Date.now() + START_TIMEOUT_MS;
  while (!(await isPortOpen(layout.port))) {
    if (exitCode !== undefined || Date.now() > deadline) {
      throw new Error(
        `mongod did not start (exit ${String(exitCode ?? 'timeout')}). See ${layout.logFile}.`,
      );
    }
    await sleep(500);
  }
  child.unref();
  return 'started';
}

async function waitForExit(layout: InstanceLayout, pid: number): Promise<void> {
  const deadline = Date.now() + STOP_TIMEOUT_MS;
  while (isAlive(pid) || (await isPortOpen(layout.port))) {
    if (Date.now() > deadline) {
      throw new Error(`mongod (process ${String(pid)}) did not stop. It was not terminated.`);
    }
    await sleep(500);
  }
}

export async function stopInstance(layout: InstanceLayout): Promise<'stopped' | 'not running'> {
  const current = await inspectInstance(layout);
  if (current.state === 'stopped') return 'not running';
  if (current.state === 'foreign') {
    throw new Error(
      `The process on port ${String(layout.port)} could not be verified as this instance. It was not stopped.`,
    );
  }

  if (current.state === 'unprovisioned') {
    // No administrator exists yet. Ownership was proved by the recorded process ID
    // and its configuration file path.
    process.kill(current.pid);
  } else {
    const client = adminClient(layout);
    try {
      await client.connect();
      // `force` is needed because a single-node set has no secondary to take over.
      await client.db('admin').command({ shutdown: 1, force: true, timeoutSecs: 10 });
    } catch (error) {
      // The server closes the connection while shutting down.
      if (!(error instanceof Error && error.name === 'MongoNetworkError')) throw error;
    } finally {
      await client.close();
    }
  }
  await waitForExit(layout, current.pid);
  rmSync(layout.pidFile, { force: true });
  return 'stopped';
}
