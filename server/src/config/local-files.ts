import path from 'node:path';
import type { DatabaseEnvironment } from './database-targets.js';

export const REPOSITORY_ROOT = path.resolve(import.meta.dirname, '../../..');

/** Local database data and secrets live outside the repository. */
export function databaseHome(env: Readonly<Record<string, string | undefined>>): string {
  const configured = env['BANKMANAGER_DB_HOME'];
  const home =
    configured === undefined || configured === ''
      ? path.resolve(REPOSITORY_ROOT, '../data/bankmanager')
      : path.resolve(configured);
  const relative = path.relative(REPOSITORY_ROOT, home);
  const outside =
    relative === '..' || relative.startsWith(`..${path.sep}`) || path.isAbsolute(relative);
  if (!outside) {
    throw new Error('BANKMANAGER_DB_HOME must be outside the repository.');
  }
  return home;
}

export type CredentialKind = 'app' | 'owner';

/** The untracked environment file that the local tooling generates. */
export function credentialFile(
  env: Readonly<Record<string, string | undefined>>,
  target: DatabaseEnvironment,
  kind: CredentialKind,
): string {
  return path.join(databaseHome(env), 'secrets', `${target}.${kind}.env`);
}

/** The authentication secrets of development or test (S4-2), beside the credentials. */
export function authSecretFile(
  env: Readonly<Record<string, string | undefined>>,
  target: DatabaseEnvironment,
): string {
  return path.join(databaseHome(env), 'secrets', `${target}.auth.env`);
}
