/**
 * `npm run demo:check-atlas`: verifies the hosted demo database before a deployment.
 *
 * The credentials are typed into this terminal and stay in this process's memory. They
 * are never read from a file, the environment, or the command line, never written, and
 * never printed. No local database and no `.env` file is touched.
 */
import '../../../runtime-guard.mjs';
import { createInterface } from 'node:readline/promises';
import {
  connectDatabase,
  DatabaseStartupError,
  disconnectDatabase,
} from '../../src/config/database.js';
import { parseDemoDatabaseEnv } from '../../src/config/database-env.js';
import { EnvValidationError } from '../../src/config/env.js';
import { describeDatabaseError } from '../../src/shared/database-errors.js';
import { odm } from '../../src/shared/odm.js';
import { CheckError, privilegeProblems, type RoleGrant, runDemoDatabaseChecks } from './checks.js';

const DATABASE = 'bankmanager_demo';
const say = (line: string) => process.stdout.write(`${line}\n`);

async function ask(question: string): Promise<string> {
  const reader = createInterface({ input: process.stdin, output: process.stdout });
  try {
    return (await reader.question(question)).trim();
  } finally {
    reader.close();
  }
}

/** Reads a line without echoing it; one `*` per character shows that typing or pasting works. */
function askHidden(question: string): Promise<string> {
  const input = process.stdin;
  process.stdout.write(question);
  input.setRawMode(true);
  input.setEncoding('utf8');
  input.resume();
  return new Promise((resolve) => {
    let value = '';
    const finish = () => {
      input.off('data', onData);
      input.setRawMode(false);
      input.pause();
      process.stdout.write('\n');
    };
    function onData(chunk: string) {
      for (const char of chunk) {
        if (char === '\r' || char === '\n') {
          finish();
          resolve(value);
          return;
        }
        if (char === '\u0003') {
          finish();
          process.exit(130);
        }
        if (char === '\u0008' || char === '\u007f') {
          if (value !== '') {
            value = value.slice(0, -1);
            process.stdout.write('\b \b');
          }
        } else if (char >= ' ') {
          value += char;
          process.stdout.write('*');
        }
      }
    }
    input.on('data', onData);
  });
}

async function main(): Promise<void> {
  if (!process.stdin.isTTY) {
    throw new CheckError('run this command yourself in a terminal window; input cannot be piped');
  }
  say('Check of the hosted demo database (MongoDB Atlas).');
  say(`It writes synthetic data to "${DATABASE}" and empties it again at the end.`);
  say('Do not run it while a deployed demo is using this database.\n');

  const host = await ask('Cluster host (for example cluster0.abcde.mongodb.net): ');
  const username = await ask('Database username: ');
  const password = await askHidden('Database password (hidden): ');
  const config = parseDemoDatabaseEnv({
    MONGODB_DEMO_SRV_HOST: host,
    MONGODB_DEMO_DATABASE: DATABASE,
    MONGODB_DEMO_USERNAME: username,
    MONGODB_DEMO_PASSWORD: password,
  });

  say('');
  const pass = (line: string) => say(`PASS  ${line}`);
  const connection = await connectDatabase(config);
  pass('connected over TLS, authenticated, and a transaction is supported');
  const status = await connection.db?.admin().command({ connectionStatus: 1 });
  const granted = (status?.['authInfo'] as { authenticatedUserRoles?: RoleGrant[] } | undefined)
    ?.authenticatedUserRoles;
  const problems = privilegeProblems(granted ?? [], DATABASE);
  if (problems.length > 0) {
    throw new CheckError(`the database user's roles differ: ${problems.join(', ')}`);
  }
  pass(`the user holds only readWrite and dbAdmin on ${DATABASE}`);

  await runDemoDatabaseChecks({ connection: odm.connection, config, report: pass });
  say('\nRESULT: PASS. Nothing was saved on this computer.');
}

const HINTS: Partial<Record<string, string>> = {
  DATABASE_UNREACHABLE:
    'Check that your current IP address is in Atlas Network Access, that the cluster is not paused, and that the host name is right.',
  DATABASE_AUTHENTICATION_FAILED: 'Check the username and the password of the database user.',
  DATABASE_NOT_AUTHORIZED: `The user needs readWrite and dbAdmin on ${DATABASE}.`,
  DATABASE_TRANSACTIONS_UNAVAILABLE: 'This cluster does not support transactions. Do not deploy.',
};

try {
  await main();
} catch (error) {
  // Only our own messages are printed: a driver message could repeat connection details.
  if (error instanceof DatabaseStartupError) {
    say(`\nRESULT: FAIL ${error.code}\n${HINTS[error.code] ?? ''}`);
  } else if (error instanceof CheckError || error instanceof EnvValidationError) {
    say(`\nRESULT: FAIL ${error.message}`);
  } else {
    const { code } = describeDatabaseError(error);
    const name = error instanceof Error ? error.name : 'unknown';
    say(`\nRESULT: FAIL unexpected ${name} (database code ${String(code ?? 'none')})`);
  }
  process.exitCode = 1;
} finally {
  await disconnectDatabase().catch(() => undefined);
}
