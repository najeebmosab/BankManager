/**
 * Local authentication secrets: tsx server/scripts/auth/cli.ts [development|test] [rotate]
 * Rotation names its environment, because it ends the sessions of that environment.
 */
import '../../../runtime-guard.mjs';
import { loadToolingSettings } from '../db/lib/environment.js';
import { runAuthSecretsCommand } from './lib/secrets.js';

try {
  // Only the instance settings of the root `.env`, such as the database home.
  loadToolingSettings(process.env);
  process.stdout.write(`${runAuthSecretsCommand(process.env, process.argv.slice(2))}\n`);
} catch (error) {
  // Messages of this tool and of the file system name paths, never secret values.
  process.stderr.write(`${error instanceof Error ? error.message : 'Failed.'}\n`);
  process.exitCode = 1;
}
