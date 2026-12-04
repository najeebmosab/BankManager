/**
 * Local database commands: tsx server/scripts/db/cli.ts <command> [development|test]
 * See docs/database/09_LOCAL_DATABASE_SETUP.md.
 */
import '../../../runtime-guard.mjs';
import { existsSync } from 'node:fs';
import path from 'node:path';
import type { DatabaseEnvironment } from '../../src/config/database-targets.js';
import { REPOSITORY_ROOT } from '../../src/config/local-files.js';
import { initialize, seed, seedAdministrator, seedDemo, verify } from './lib/commands.js';
import { inspectInstance, startInstance, stopInstance } from './lib/instance.js';
import { instanceLayout, isExternalInstance, type InstanceLayout } from './lib/layout.js';
import { provisionInstance } from './lib/provision.js';
import { safeMessage } from './lib/report.js';
import { rotateInstance } from './lib/rotate.js';
import { prepareSecrets } from './lib/secrets.js';

const COMMANDS = [
  'prepare',
  'start',
  'stop',
  'status',
  'provision',
  'init',
  'seed',
  'seed-admin',
  'seed-demo',
  'setup',
  'verify',
  'rotate',
] as const;
type Command = (typeof COMMANDS)[number];

const print = (message: string) => process.stdout.write(`${message}\n`);

type SeedVariables = Readonly<Record<string, string | undefined>>;

async function run(
  command: Command,
  layout: InstanceLayout,
  administrator: SeedVariables = {},
): Promise<void> {
  const label = `${layout.target} (127.0.0.1:${String(layout.port)})`;
  const external = isExternalInstance(process.env);

  switch (command) {
    case 'prepare':
      print(`${label}: secrets ${prepareSecrets(layout)} under ${layout.secretsDirectory}`);
      return;
    case 'start':
      if (external) print(`${label}: external instance; not started here`);
      else print(`${label}: ${await startInstance(layout)}`);
      return;
    case 'stop':
      if (external) print(`${label}: external instance; not stopped here`);
      else print(`${label}: ${await stopInstance(layout)}`);
      return;
    case 'status': {
      const status = await inspectInstance(layout);
      print(`${label}: ${status.state}${'pid' in status ? `, process ${String(status.pid)}` : ''}`);
      return;
    }
    case 'provision':
      for (const step of await provisionInstance(layout)) print(`${label}: ${step}`);
      return;
    case 'init': {
      const result = await initialize(layout);
      print(
        `${label}: schema verified; collections created: ${String(result.created.length)}, ` +
          `validators updated: ${String(result.validatorsUpdated.length)}`,
      );
      return;
    }
    case 'seed':
      print(`${label}: ${JSON.stringify(await seed(layout, process.env['NODE_ENV']))}`);
      return;
    case 'seed-admin': {
      const { outcome } = await seedAdministrator(layout, process.env, administrator);
      print(
        outcome === 'created'
          ? `${label}: administrator created`
          : `${label}: the administrator already exists; nothing was changed ` +
              '(its status and activation were not checked)',
      );
      return;
    }
    case 'seed-demo':
      // Counts only: no customer data, account number, or amount is printed.
      print(`${label}: ${JSON.stringify(await seedDemo(layout, process.env))}`);
      return;
    case 'setup':
      for (const step of ['start', 'provision', 'init', 'seed'] as const) await run(step, layout);
      return;
    case 'verify':
      print(JSON.stringify(await verify(layout), null, 2));
      return;
    case 'rotate':
      for (const step of await rotateInstance(layout)) print(`${label}: ${step}`);
      return;
  }
}

async function main(): Promise<void> {
  // Read before the root `.env`: these two come only from the environment of the
  // caller, such as the owner's own terminal (OI-18), never from that file.
  const administrator: SeedVariables = {
    SEED_ADMIN_EMAIL: process.env['SEED_ADMIN_EMAIL'],
    SEED_ADMIN_PASSWORD: process.env['SEED_ADMIN_PASSWORD'],
  };
  const envFile = path.join(REPOSITORY_ROOT, '.env');
  if (existsSync(envFile)) process.loadEnvFile(envFile);

  const [command, requested, ...extra] = process.argv.slice(2);
  const target = requested ?? 'development';
  const known = COMMANDS.find((name) => name === command);
  if (known === undefined || (target !== 'development' && target !== 'test') || extra.length > 0) {
    throw new Error(`Usage: <${COMMANDS.join('|')}> [development|test]`);
  }
  if (known === 'rotate' && requested === undefined) {
    throw new Error('Name the instance to rotate: rotate <development|test>.');
  }
  if (process.env['NODE_ENV'] === 'production' && !['status', 'stop'].includes(known)) {
    throw new Error('The local database tooling refuses to run with NODE_ENV=production.');
  }
  const environment: DatabaseEnvironment = target;
  await run(known, instanceLayout(process.env, environment), administrator);
}

main().catch((error: unknown) => {
  process.stderr.write(`${safeMessage(error)}\n`);
  process.exitCode = 1;
});
