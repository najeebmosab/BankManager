/** Connections to the isolated test instance, guarded cleanup, and native-driver access. */
import { readFileSync } from 'node:fs';
import { parseEnv as parseEnvFile } from 'node:util';
import mongoose, { type Connection } from 'mongoose';
import { afterAll, beforeAll, expect } from 'vitest';
import { connectDatabase, connectionOptions, connectionUri } from '../../../config/database.js';
import { disconnectDatabase } from '../../../config/database.js';
import { type DatabaseConfig, parseDatabaseEnv } from '../../../config/database-env.js';
import { DATABASE_TARGETS, LOOPBACK_HOST } from '../../../config/database-targets.js';
import { type CredentialKind, credentialFile } from '../../../config/local-files.js';
import { findSchemaProblems, initializeSchema } from '../../../database/schema.js';
import { odm } from '../../../shared/odm.js';
import { assertSafeTestDatabase, developmentPorts, testInstancePort } from './safety.js';

/** Hand-written: the ten approved collections (08 §1; the tenth by FD-01, Stage 08). */
export const APPROVED_COLLECTIONS = [
  'customers',
  'accounts',
  'transactions',
  'financialOperations',
  'employees',
  'roles',
  'permissions',
  'sessions',
  'auditLogs',
  'settings',
] as const;

export type CollectionName = (typeof APPROVED_COLLECTIONS)[number];
/** The identifiers used here: ObjectIds, and the string ID of the settings record. */
export type StoredId = mongoose.mongo.ObjectId | string;

export interface Raw extends mongoose.mongo.BSON.Document {
  _id?: StoredId;
}

export function storedId(value: unknown): StoredId {
  if (typeof value === 'string' || value instanceof mongoose.mongo.ObjectId) return value;
  throw new Error('The value is not a stored identifier.');
}

/**
 * Reads the generated credential file of the test instance. Refuses, before any
 * connection is attempted, a file that points anywhere else. Nothing is printed.
 */
export function testConfig(kind: CredentialKind): DatabaseConfig {
  const file = credentialFile(process.env, 'test', kind);
  const config = parseDatabaseEnv(parseEnvFile(readFileSync(file, 'utf8')), 'test');
  if (
    config.host !== LOOPBACK_HOST ||
    config.port !== testInstancePort() ||
    developmentPorts().includes(config.port) ||
    config.database !== DATABASE_TARGETS.test.database
  ) {
    throw new Error('The credential file does not point at the isolated test instance.');
  }
  return config;
}

/**
 * `odm.disconnect()` closes every connection of the application's instance, so the
 * tests' own connections come from another instance and outlive it.
 */
const separate = new mongoose.Mongoose();

/** A separate connection (never the models' default one). */
export async function openConnection(config: DatabaseConfig): Promise<Connection> {
  const connection = separate.createConnection(connectionUri(config), connectionOptions(config));
  await connection.asPromise();
  return connection;
}

export function databaseOf(connection: Connection): NonNullable<Connection['db']> {
  if (connection.db === undefined) throw new Error('The connection is not open.');
  return connection.db;
}

/** A native-driver collection: no Mongoose casting or validation applies. */
export function rawCollection(connection: Connection, name: string) {
  return databaseOf(connection).collection<Raw>(name);
}

/** Deletes documents only, so collections, validators, and indexes stay. */
export async function cleanDatabase(owner: Connection): Promise<void> {
  await assertSafeTestDatabase(owner, testConfig('owner'));
  for (const name of APPROVED_COLLECTIONS) await rawCollection(owner, name).deleteMany({});
}

export async function documentCounts(connection: Connection): Promise<Record<string, number>> {
  const counts: Record<string, number> = {};
  for (const name of APPROVED_COLLECTIONS) {
    counts[name] = await rawCollection(connection, name).countDocuments();
  }
  return counts;
}

export interface TestDatabase {
  /** Maintenance connection with the test owner user. */
  readonly owner: () => Connection;
  /** The models' default connection. */
  readonly app: () => Connection;
  readonly clean: () => Promise<void>;
}

/**
 * Per-file lifecycle: an owner connection for preparation and cleanup, and the default
 * connection (models, coordination writes) with the least-privilege application user.
 */
export function useTestDatabase(options: { defaultUser?: CredentialKind } = {}): TestDatabase {
  let owner: Connection | undefined;
  const requireOwner = () => {
    if (owner === undefined) throw new Error('The owner connection is not open.');
    return owner;
  };

  beforeAll(async () => {
    owner = await openConnection(testConfig('owner'));
    await cleanDatabase(owner);
    await connectDatabase(testConfig(options.defaultUser ?? 'app'));
  });

  afterAll(async () => {
    await disconnectDatabase();
    if (owner === undefined) return;
    try {
      await cleanDatabase(owner);
      await initializeSchema(owner);
      expect(await findSchemaProblems(owner)).toStrictEqual([]);
    } finally {
      await owner.close();
    }
  });

  return {
    owner: requireOwner,
    app: () => odm.connection,
    clean: () => cleanDatabase(requireOwner()),
  };
}
