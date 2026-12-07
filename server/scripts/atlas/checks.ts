/**
 * The checks of the hosted demo database (docs/demo/DEMO_DEPLOYMENT_GUIDE.md section 2a).
 * They run the application's own schema, seed, HTTP stack, and ledger against an already
 * open connection, then empty the application collections again. They refuse a database
 * that holds anything other than the application's synthetic demo data.
 */
import { randomBytes, randomUUID } from 'node:crypto';
import { once } from 'node:events';
import type { Connection } from 'mongoose';
import { createApp } from '../../src/app.js';
import { DatabaseStartupError } from '../../src/config/database.js';
import { parseAuthEnv } from '../../src/config/auth-env.js';
import type { DatabaseConfig } from '../../src/config/database-env.js';
import { parseEnv } from '../../src/config/env.js';
import { COLLECTIONS } from '../../src/database/collections.js';
import { findSchemaProblems } from '../../src/database/schema.js';
import {
  assertDemoTarget,
  bootstrapDemoDatabase,
  emptyDemoCollections,
  DemoTargetError,
} from '../../src/demo/bootstrap.js';
import { DEMO_PERSONAS } from '../../src/demo/personas.js';
import { createAuthDependencies } from '../../src/modules/auth/dependencies.js';
import { disabledMailSender } from '../../src/modules/auth/mail.js';
import { DemoDataError } from '../../src/seeds/demo-data.js';
import { describeDatabaseError } from '../../src/shared/database-errors.js';
import { AppError } from '../../src/shared/errors.js';
import { createLogger } from '../../src/shared/logger.js';
import { mongo } from '../../src/shared/odm.js';
import { runInTransaction, TransactionError } from '../../src/shared/transaction-runner.js';

/** A failed or refused check. The message never carries a credential or a server message. */
export class CheckError extends Error {
  override readonly name = 'CheckError';
}

type Database = NonNullable<Connection['db']>;

/**
 * What may be printed about a failure: its type, the application's own codes and fixed
 * messages, the numeric database code, and where in this project it was raised. Driver
 * messages are never included: they can repeat submitted values or connection details.
 */
export function describeFailure(error: unknown): string {
  if (!(error instanceof Error)) return 'a value that is not an error was thrown';
  if (error instanceof CheckError) return error.message;
  const parts = [error.name];
  if (
    error instanceof AppError ||
    error instanceof TransactionError ||
    error instanceof DatabaseStartupError
  ) {
    parts.push(error.code);
  }
  if (error instanceof DemoDataError || error instanceof DemoTargetError) {
    parts.push(`(${error.message})`);
  }
  const database = describeDatabaseError(error instanceof TransactionError ? error.cause : error);
  if (database.code !== undefined) {
    parts.push(`database code ${String(database.code)} ${database.codeName ?? ''}`.trim());
  }
  const frames = (error.stack ?? '')
    .split('\n')
    .filter((line) => line.trimStart().startsWith('at ') && !line.includes('node_modules'))
    .map((line) => /server[\\/]((?:src|scripts)[\\/][^():]+\.ts:\d+)/.exec(line)?.[1])
    .filter((frame) => frame !== undefined)
    .slice(0, 4);
  if (frames.length > 0) parts.push(`at ${frames.join(' < ')}`);
  return parts.join(' ');
}

function ensure(condition: boolean, message: string): asserts condition {
  if (!condition) throw new CheckError(message);
}

export interface RoleGrant {
  readonly role: string;
  readonly db: string;
}

/** The database user must hold exactly `readWrite` and `dbAdmin` on the demo database. */
export function privilegeProblems(granted: readonly RoleGrant[], database: string): string[] {
  const expected = [`dbAdmin@${database}`, `readWrite@${database}`];
  const actual = granted.map(({ role, db }) => `${role}@${db}`);
  return [
    ...expected.filter((grant) => !actual.includes(grant)).map((grant) => `missing ${grant}`),
    ...actual.filter((grant) => !expected.includes(grant)).map((grant) => `unexpected ${grant}`),
  ];
}

/** Refuses anything that is not empty or the application's own synthetic demo data. */
export async function assertOnlySyntheticData(db: Database): Promise<void> {
  const known = new Set(COLLECTIONS.map((definition) => definition.name));
  const existing = await db.listCollections({}, { nameOnly: true }).toArray();
  const foreign = existing.filter(
    ({ name }) => !known.has(name) && !name.startsWith('system.'),
  ).length;
  ensure(foreign === 0, `the database holds ${String(foreign)} collection(s) of something else`);
  const employees = await db
    .collection('employees')
    .countDocuments({ email: { $nin: DEMO_PERSONAS.map((persona) => persona.email) } });
  ensure(employees === 0, 'the database holds employees that are not demo personas');
  // Synthetic national IDs of the demo dataset all start with 99 (OI-10).
  const customers = await db
    .collection('customers')
    .countDocuments({ nationalId: { $not: /^99/ } });
  ensure(customers === 0, 'the database holds customers that are not synthetic');
}

const ORIGIN = 'https://atlas-check.invalid';

interface Answer {
  readonly status: number;
  readonly replayed: boolean;
  readonly code: string | undefined;
  readonly data: unknown;
}

async function startApplication() {
  const config = parseEnv({
    NODE_ENV: 'production',
    DEPLOYMENT_PROFILE: 'demo',
    HOST: '0.0.0.0',
    CLIENT_ORIGIN: ORIGIN,
  });
  // Signing secrets live only in this process and are thrown away with it.
  const authConfig = parseAuthEnv(
    {
      APP_BASE_URL: ORIGIN,
      JWT_ACCESS_SECRET: randomBytes(32).toString('base64url'),
      REFRESH_TOKEN_HMAC_SECRET: randomBytes(32).toString('base64url'),
      JWT_ISSUER: 'bankmanager-atlas-check',
      JWT_AUDIENCE: 'bankmanager-atlas-check-client',
      PASSWORD_BLOCKLIST_MODE: 'rules-only',
      MAIL_TRANSPORT: 'disabled',
    },
    'production',
    'demo',
  );
  const auth = await createAuthDependencies(authConfig, { mail: disabledMailSender });
  const logger = createLogger('silent');
  return { config, auth, logger };
}

function client(base: string) {
  return async (path: string, body: unknown, headers: Record<string, string> = {}) => {
    const response = await fetch(`${base}/api/v1${path}`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Origin: ORIGIN,
        'X-BankManager-CSRF': '1',
        'X-Forwarded-Proto': 'https',
        ...headers,
      },
      body: JSON.stringify(body),
    });
    const parsed = (await response.json()) as { data?: unknown; error?: { code?: string } };
    return {
      status: response.status,
      replayed: response.headers.get('idempotent-replayed') === 'true',
      code: parsed.error?.code,
      data: parsed.data,
    } satisfies Answer;
  };
}

type Operation =
  | { operation: 'deposit'; destinationAccountId: string }
  | { operation: 'withdrawal'; sourceAccountId: string }
  | { operation: 'transfer'; sourceAccountId: string; destinationAccountId: string };

const ENDPOINTS = { deposit: 'deposit', withdrawal: 'withdraw', transfer: 'transfer' } as const;

function describeAnswer(answer: Answer): string {
  return `HTTP ${String(answer.status)} ${answer.code ?? ''}`.trim();
}

export interface CheckOptions {
  readonly connection: Connection;
  readonly config: DatabaseConfig;
  /** Receives one line per passed step. */
  readonly report: (line: string) => void;
}

export async function runDemoDatabaseChecks({
  connection,
  config,
  report,
}: CheckOptions): Promise<void> {
  let stage = 'target safety';
  const begin = (name: string) => {
    stage = name;
    report(`.... ${name}`);
  };
  assertDemoTarget(config, connection);
  const db = connection.db;
  ensure(db !== undefined, 'no database connection');
  await assertOnlySyntheticData(db);
  report('the database is empty or holds only synthetic demo data');

  const { config: appConfig, auth, logger } = await startApplication();
  const server = createApp(appConfig, logger, { auth }).listen(0, '127.0.0.1');
  let failure: CheckError | undefined;
  try {
    stage = 'local test server';
    await once(server, 'listening');
    const address = server.address();
    ensure(address !== null && typeof address !== 'string', 'the local test server did not start');
    const post = client(`http://127.0.0.1:${String(address.port)}`);

    const started = Date.now();
    begin('schema and synthetic seed (this can take a few minutes)');
    await bootstrapDemoDatabase(config, auth, logger);
    begin('schema comparison');
    const problems = await findSchemaProblems(connection);
    ensure(problems.length === 0, `schema differs: ${problems.join('; ')}`);
    report('collections, validators, and indexes are exactly as defined');
    report(`synthetic dataset seeded in ${String(Math.round((Date.now() - started) / 1000))} s`);

    begin('financial operations');
    await runFinancialChecks(db, connection, post, report);
    begin('ledger consistency');
    await verifyLedger(db);
    report('every account balance equals the sum of its ledger entries');
  } catch (error) {
    failure = new CheckError(`during "${stage}": ${describeFailure(error)}`);
  } finally {
    server.closeAllConnections();
    server.close();
  }

  // The check's own movements must not stay in the demo, whether it passed or not.
  try {
    await emptyDemoCollections(db);
    report('check data removed (the server seeds the demo again when it starts)');
  } catch (error) {
    const cleanup = `during "removing the check data": ${describeFailure(error)}`;
    failure = new CheckError(
      failure === undefined ? cleanup : `${failure.message}; then ${cleanup}`,
    );
  }
  if (failure !== undefined) throw failure;
}

async function balanceOf(db: Database, id: string): Promise<bigint> {
  const account = await db.collection('accounts').findOne({ _id: new mongo.ObjectId(id) });
  ensure(account !== null, 'an account disappeared');
  return BigInt(account['balanceMinor'] as bigint | number);
}

/** Two different active accounts of active customers, the first with money in it. */
async function pickAccounts(db: Database): Promise<[source: string, destination: string]> {
  const activeCustomers = await db.collection('customers').find({ status: 'active' }).toArray();
  const accounts = await db
    .collection('accounts')
    .find({ status: 'active', customerId: { $in: activeCustomers.map((c) => c._id) } })
    .sort({ balanceMinor: 1, _id: 1 })
    .toArray();
  const source = accounts.find((a) => BigInt(a['balanceMinor'] as bigint | number) >= 10_000n);
  const destination = accounts.find((a) => String(a._id) !== String(source?._id));
  ensure(source !== undefined && destination !== undefined, 'no suitable accounts in the seed');
  return [String(source._id), String(destination._id)];
}

async function runFinancialChecks(
  db: Database,
  connection: Connection,
  post: ReturnType<typeof client>,
  report: (line: string) => void,
): Promise<void> {
  /** Signs a persona in and returns its registration and execution requests. */
  const signIn = async (persona: string) => {
    const entry = await post('/demo/session', { persona });
    ensure(entry.status === 200, `${persona} sign-in failed: ${describeAnswer(entry)}`);
    const { accessToken } = entry.data as { accessToken: string };
    const bearer = (key: string) => ({
      Authorization: `Bearer ${accessToken}`,
      'Idempotency-Key': key,
    });
    return {
      register: (operation: Operation, amountMinor: number, key: string) =>
        post(
          '/transactions/operations',
          { ...operation, amountMinor, description: 'Atlas check' },
          bearer(key),
        ),
      execute: (operation: Operation, amountMinor: number, key: string) => {
        const { operation: kind, ...accounts } = operation;
        return post(
          `/transactions/${ENDPOINTS[kind]}`,
          { ...accounts, amountMinor, description: 'Atlas check' },
          bearer(key),
        );
      },
    };
  };
  const teller = await signIn('teller');
  const { register, execute } = teller;
  const perform = async (operation: Operation, amountMinor: number) => {
    const key = randomUUID();
    const registered = await register(operation, amountMinor, key);
    ensure(registered.status < 300, `registration failed: ${describeAnswer(registered)}`);
    const executed = await execute(operation, amountMinor, key);
    ensure(executed.status === 201, `${operation.operation} failed: ${describeAnswer(executed)}`);
    return key;
  };

  const [source, destination] = await pickAccounts(db);
  const before = [await balanceOf(db, source), await balanceOf(db, destination)] as const;

  const deposit: Operation = { operation: 'deposit', destinationAccountId: source };
  const depositKey = await perform(deposit, 500);
  await perform({ operation: 'withdrawal', sourceAccountId: source }, 200);
  await perform(
    { operation: 'transfer', sourceAccountId: source, destinationAccountId: destination },
    300,
  );
  ensure((await balanceOf(db, source)) === before[0], 'source balance is wrong');
  ensure((await balanceOf(db, destination)) === before[1] + 300n, 'destination balance is wrong');
  report('deposit, withdrawal, and transfer changed the balances exactly');

  const again = await execute(deposit, 500, depositKey);
  ensure(
    again.status === 201 && again.replayed,
    `repeat was not a replay: ${describeAnswer(again)}`,
  );
  const conflicting = await register(deposit, 501, depositKey);
  ensure(
    conflicting.code === 'IDEMPOTENCY_KEY_CONFLICT',
    `a reused key was not refused: ${describeAnswer(conflicting)}`,
  );
  ensure((await balanceOf(db, source)) === before[0], 'a repeated request moved money');
  report('a repeated request is replayed and a reused key is refused; no money moved twice');

  const tooMuch = Number(before[0]) + 1;
  const overdraftKey = randomUUID();
  const overdraft: Operation = { operation: 'withdrawal', sourceAccountId: source };
  await register(overdraft, tooMuch, overdraftKey);
  const refused = await execute(overdraft, tooMuch, overdraftKey);
  ensure(
    refused.code === 'INSUFFICIENT_BALANCE',
    `an overdraft was not refused: ${describeAnswer(refused)}`,
  );
  ensure((await balanceOf(db, source)) === before[0], 'a refused withdrawal changed the balance');
  report('an overdraft is refused and changes nothing');

  // Three employees withdraw 40% of the balance at once: only two can be covered. Each
  // employee may hold one unresolved operation (FD-02), hence three of them.
  const share = Number((before[0] * 2n) / 5n);
  const requests = await Promise.all(
    [teller, await signIn('manager'), await signIn('administrator')].map(async (employee) => {
      const key = randomUUID();
      const registered = await employee.register(overdraft, share, key);
      ensure(registered.status < 300, `registration failed: ${describeAnswer(registered)}`);
      return () => employee.execute(overdraft, share, key);
    }),
  );
  const first = await Promise.all(requests.map((send) => send()));
  const settled: Answer[] = [];
  for (const [index, answer] of first.entries()) {
    // A conflict after all retries is safe to send again with the same key.
    const retry = answer.code === 'CONCURRENT_MODIFICATION' ? requests[index] : undefined;
    settled.push(retry === undefined ? answer : await retry());
  }
  const accepted = settled.filter((answer) => answer.status === 201).length;
  const rejected = settled.filter((answer) => answer.code === 'INSUFFICIENT_BALANCE').length;
  ensure(
    accepted === 2 && rejected === 1,
    `concurrent withdrawals: ${settled.map(describeAnswer).join(', ')}`,
  );
  ensure(
    (await balanceOf(db, source)) === before[0] - 2n * BigInt(share),
    'concurrent withdrawals left a wrong balance',
  );
  report('three concurrent withdrawals: two accepted, one refused, no overdraft');

  const kept = await balanceOf(db, source);
  const abort = new CheckError('deliberate abort');
  try {
    await runInTransaction(connection, async (session) => {
      await db
        .collection('accounts')
        .updateOne(
          { _id: new mongo.ObjectId(source) },
          { $inc: { balanceMinor: 100n } },
          { session },
        );
      throw abort;
    });
  } catch (error) {
    if (error !== abort) throw error;
  }
  ensure((await balanceOf(db, source)) === kept, 'an aborted transaction left a change');
  report('an aborted transaction leaves no change');
}

async function verifyLedger(db: Database): Promise<void> {
  const totals = new Map<string, bigint>();
  const add = (id: unknown, amount: bigint) => {
    totals.set(String(id), (totals.get(String(id)) ?? 0n) + amount);
  };
  for await (const entry of db.collection('transactions').find({})) {
    const amount = BigInt(entry['amountMinor'] as bigint | number);
    if (entry['destinationAccountId']) add(entry['destinationAccountId'], amount);
    if (entry['sourceAccountId']) add(entry['sourceAccountId'], -amount);
  }
  for await (const account of db.collection('accounts').find({})) {
    ensure(
      BigInt(account['balanceMinor'] as bigint | number) ===
        (totals.get(String(account._id)) ?? 0n),
      'an account balance differs from its ledger',
    );
  }
}
