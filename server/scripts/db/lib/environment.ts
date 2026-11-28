import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { parseEnv as parseEnvFile } from 'node:util';
import { REPOSITORY_ROOT } from '../../../src/config/local-files.js';

/** Where the local instances are and how to run them. Nothing else, and no permission. */
const TOOLING_SETTINGS = [
  'BANKMANAGER_DB_HOME',
  'BANKMANAGER_MONGOD',
  'BANKMANAGER_DEV_DB_PORT',
  'BANKMANAGER_TEST_DB_PORT',
];

/**
 * Takes the instance settings of the untracked root `.env`, so that the test wrapper
 * and the `db:*` commands use the same instances. Variables already set win.
 */
export function loadToolingSettings(
  env: Record<string, string | undefined>,
  file = path.join(REPOSITORY_ROOT, '.env'),
): void {
  if (!existsSync(file)) return;
  const values = parseEnvFile(readFileSync(file, 'utf8'));
  for (const name of TOOLING_SETTINGS) {
    if (env[name] === undefined && values[name] !== undefined) env[name] = values[name];
  }
}
