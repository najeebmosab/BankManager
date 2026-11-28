/** Where the local instances keep their binaries, data, logs, and secrets. */
import path from 'node:path';
import {
  DATABASE_TARGETS,
  type DatabaseEnvironment,
} from '../../../src/config/database-targets.js';
import { credentialFile, databaseHome, REPOSITORY_ROOT } from '../../../src/config/local-files.js';

export const MONGODB_VERSION = '8.0.38';

type Env = Readonly<Record<string, string | undefined>>;

export interface InstanceLayout {
  readonly target: DatabaseEnvironment;
  readonly port: number;
  readonly home: string;
  readonly directory: string;
  readonly dataPath: string;
  readonly configFile: string;
  readonly pidFile: string;
  /** Written once users exist; from then on only an authenticated shutdown is allowed. */
  readonly provisionedFile: string;
  readonly logDirectory: string;
  readonly logFile: string;
  readonly secretsDirectory: string;
  readonly keyFile: string;
  readonly adminFile: string;
  readonly appFile: string;
  readonly ownerFile: string;
}

const PORT_VARIABLES: Record<DatabaseEnvironment, string> = {
  development: 'BANKMANAGER_DEV_DB_PORT',
  test: 'BANKMANAGER_TEST_DB_PORT',
};

function instancePort(env: Env, target: DatabaseEnvironment): number {
  const override = env[PORT_VARIABLES[target]];
  if (override === undefined || override === '') return DATABASE_TARGETS[target].defaultPort;
  const port = Number(override);
  if (!Number.isInteger(port) || port < 1024 || port > 65_535 || port === 27_017) {
    throw new Error(`${PORT_VARIABLES[target]} must be a free, non-default port from 1024.`);
  }
  return port;
}

export function instanceLayout(env: Env, target: DatabaseEnvironment): InstanceLayout {
  const home = databaseHome(env);
  const directory = path.join(home, target);
  const secretsDirectory = path.join(home, 'secrets');
  const logDirectory = path.join(home, 'logs');
  return {
    target,
    port: instancePort(env, target),
    home,
    directory,
    dataPath: path.join(directory, 'db'),
    configFile: path.join(directory, 'mongod.conf'),
    pidFile: path.join(directory, 'mongod.pid.json'),
    provisionedFile: path.join(directory, 'provisioned'),
    logDirectory,
    logFile: path.join(logDirectory, `${target}.log`),
    secretsDirectory,
    keyFile: path.join(secretsDirectory, `${target}.keyfile`),
    adminFile: path.join(secretsDirectory, `${target}.admin.json`),
    appFile: credentialFile(env, target, 'app'),
    ownerFile: credentialFile(env, target, 'owner'),
  };
}

export function mongodExecutable(env: Env): string {
  const override = env['BANKMANAGER_MONGOD'];
  if (override !== undefined && override !== '') return path.resolve(override);
  const name = process.platform === 'win32' ? 'mongod.exe' : 'mongod';
  return path.resolve(REPOSITORY_ROOT, `../tools/mongodb-${MONGODB_VERSION}/bin`, name);
}

/** A Windows system program by full path, so that no other folder can supply it. */
export function systemProgram(...segments: string[]): string {
  return path.join(process.env['SystemRoot'] ?? 'C:\\Windows', 'System32', ...segments);
}

/** In CI the instance is a service the tooling does not start or stop. */
export function isExternalInstance(env: Env): boolean {
  if (env['BANKMANAGER_DB_EXTERNAL'] !== 'true') return false;
  // The ownership check is skipped for such a server, so a local run may not claim it.
  if (env['CI'] !== 'true') throw new Error('BANKMANAGER_DB_EXTERNAL is accepted only in CI.');
  return true;
}
