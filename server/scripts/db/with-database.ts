/**
 * Runs the database integration tests or the browser smoke tests against the isolated
 * test instance: start it if needed, provision and initialize it, run, and stop it
 * again if this command started it. The development database is never touched.
 */
import '../../../runtime-guard.mjs';
import { spawnSync } from 'node:child_process';
import path from 'node:path';
import { loadToolingSettings } from './lib/environment.js';
import { REPOSITORY_ROOT } from '../../src/config/local-files.js';
import { initialize } from './lib/commands.js';
import { startInstance, stopInstance } from './lib/instance.js';
import { instanceLayout, isExternalInstance } from './lib/layout.js';
import { provisionInstance } from './lib/provision.js';
import { safeMessage } from './lib/report.js';

const tool = (...segments: string[]) => path.join(REPOSITORY_ROOT, 'node_modules', ...segments);

const TASKS = {
  'db-tests': {
    cwd: path.join(REPOSITORY_ROOT, 'server'),
    args: [tool('vitest', 'vitest.mjs'), 'run', '--config', 'vitest.db.config.ts'],
    // The explicit authorization that destructive test cleanup requires.
    env: { BANKMANAGER_ALLOW_TEST_DATABASE_RESET: 'true' },
  },
  e2e: {
    cwd: REPOSITORY_ROOT,
    args: [tool('@playwright', 'test', 'cli.js'), 'test'],
    // The browser tests prepare their synthetic data behind the same guard.
    env: { BANKMANAGER_ALLOW_TEST_DATABASE_RESET: 'true' },
  },
} as const;

async function main(): Promise<number> {
  const [name, ...forwarded] = process.argv.slice(2);
  if (name !== 'db-tests' && name !== 'e2e') throw new Error('Usage: <db-tests|e2e> [arguments]');
  const task = TASKS[name];
  loadToolingSettings(process.env);
  const layout = instanceLayout(process.env, 'test');
  const external = isExternalInstance(process.env);
  const started = !external && (await startInstance(layout)) === 'started';

  try {
    await provisionInstance(layout);
    await initialize(layout);
    const result = spawnSync(process.execPath, [...task.args, ...forwarded], {
      cwd: task.cwd,
      stdio: 'inherit',
      env: { ...process.env, ...task.env, NODE_ENV: 'test' },
    });
    return result.status ?? 1;
  } finally {
    if (started) process.stdout.write(`test database: ${await stopInstance(layout)}\n`);
  }
}

main().then(
  (status) => {
    process.exitCode = status;
  },
  (error: unknown) => {
    process.stderr.write(`${safeMessage(error)}\n`);
    process.exitCode = 1;
  },
);
