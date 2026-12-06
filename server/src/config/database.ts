/** Connection lifecycle: connect, verify transaction support, disconnect. */
import type { ConnectOptions, Connection } from 'mongoose';
import { describeDatabaseError } from '../shared/database-errors.js';
import { odm } from '../shared/odm.js';
import type { DatabaseConfig } from './database-env.js';

export type DatabaseStartupFailure =
  | 'DATABASE_UNREACHABLE'
  | 'DATABASE_AUTHENTICATION_FAILED'
  | 'DATABASE_NOT_AUTHORIZED'
  | 'DATABASE_TRANSACTIONS_UNAVAILABLE'
  | 'DATABASE_SCHEMA_NOT_INITIALIZED';

const MESSAGES: Record<DatabaseStartupFailure, string> = {
  DATABASE_UNREACHABLE:
    'The database cannot be reached as the configured replica set. Start it (npm run db:start) and check the host, port, and replica-set name.',
  DATABASE_AUTHENTICATION_FAILED:
    'Database authentication failed. Check the username, password, and authentication database.',
  DATABASE_NOT_AUTHORIZED: 'The database user lacks a required privilege (npm run db:provision).',
  DATABASE_TRANSACTIONS_UNAVAILABLE:
    'The database does not support transactions. A writable replica-set primary is required.',
  DATABASE_SCHEMA_NOT_INITIALIZED:
    'The database collections, validators, or indexes are not as expected (npm run db:init).',
};

/** A sanitized failure: it carries no server message, host detail, or credential. */
export class DatabaseStartupError extends Error {
  override readonly name = 'DatabaseStartupError';

  constructor(readonly code: DatabaseStartupFailure) {
    super(MESSAGES[code]);
  }
}

export function connectionUri(config: Pick<DatabaseConfig, 'host' | 'port' | 'srv'>): string {
  if (config.srv === true) return `mongodb+srv://${config.host}/`;
  return `mongodb://${config.host}:${String(config.port)}/`;
}

export function connectionOptions(config: DatabaseConfig): ConnectOptions {
  return {
    dbName: config.database,
    auth: { username: config.username, password: config.password },
    authSource: config.authSource,
    // A hosted demo cluster names its own replica set through DNS.
    ...(config.srv === true ? { tls: true } : { replicaSet: config.replicaSet }),
    connectTimeoutMS: config.connectTimeoutMs,
    serverSelectionTimeoutMS: config.serverSelectionTimeoutMs,
    readPreference: 'primary',
    writeConcern: { w: 'majority', wtimeoutMS: 5_000 },
    // BSON int64 (money) is returned as `bigint`, never rounded to a number.
    useBigInt64: true,
    appName: 'bankmanager',
    autoIndex: false,
    autoCreate: false,
  };
}

export interface HelloResponse {
  readonly setName?: unknown;
  readonly isWritablePrimary?: unknown;
  readonly logicalSessionTimeoutMinutes?: unknown;
}

export function supportsTransactions(hello: HelloResponse, replicaSet: string): boolean {
  const named =
    replicaSet === ''
      ? typeof hello.setName === 'string' && hello.setName !== ''
      : hello.setName === replicaSet;
  return (
    named &&
    hello.isWritablePrimary === true &&
    hello.logicalSessionTimeoutMinutes !== undefined &&
    hello.logicalSessionTimeoutMinutes !== null
  );
}

const PROBE_ID = '__transaction_probe__';

/**
 * Checks the topology and then runs a real transaction, which is always aborted. The
 * update matches no document, so nothing is written even if it were committed.
 */
export async function verifyTransactionSupport(
  connection: Connection,
  replicaSet: string,
): Promise<void> {
  const { db } = connection;
  if (db === undefined) throw new DatabaseStartupError('DATABASE_UNREACHABLE');
  const hello = await db.admin().command({ hello: 1 });
  if (!supportsTransactions(hello, replicaSet)) {
    throw new DatabaseStartupError('DATABASE_TRANSACTIONS_UNAVAILABLE');
  }

  const session = await connection.startSession();
  try {
    session.startTransaction({ readConcern: { level: 'snapshot' } });
    await db
      .collection<{ _id: string }>('settings')
      .updateOne({ _id: PROBE_ID }, { $set: { probe: true } }, { session });
  } catch (error) {
    throw toStartupError(error, 'DATABASE_TRANSACTIONS_UNAVAILABLE');
  } finally {
    await session.abortTransaction().catch(() => undefined);
    await session.endSession();
  }
}

const AUTHENTICATION_FAILED = 18;
const UNAUTHORIZED = 13;

export function toStartupError(
  error: unknown,
  fallback: DatabaseStartupFailure = 'DATABASE_UNREACHABLE',
): DatabaseStartupError {
  if (error instanceof DatabaseStartupError) return error;
  const { code } = describeDatabaseError(error);
  if (code === AUTHENTICATION_FAILED) {
    return new DatabaseStartupError('DATABASE_AUTHENTICATION_FAILED');
  }
  if (code === UNAUTHORIZED) return new DatabaseStartupError('DATABASE_NOT_AUTHORIZED');
  return new DatabaseStartupError(fallback);
}

/**
 * Connects the application's default connection and proves transaction support. A
 * failure closes the connection and throws `DatabaseStartupError`; there is no
 * fallback to non-transactional operation.
 */
export async function connectDatabase(config: DatabaseConfig): Promise<Connection> {
  try {
    await odm.connect(connectionUri(config), connectionOptions(config));
    await verifyTransactionSupport(odm.connection, config.replicaSet);
    return odm.connection;
  } catch (error) {
    await odm.disconnect().catch(() => undefined);
    throw toStartupError(error);
  }
}

export async function disconnectDatabase(): Promise<void> {
  await odm.disconnect();
}
