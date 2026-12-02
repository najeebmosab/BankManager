import type { Connection } from 'mongoose';
import request from 'supertest';
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import {
  connectDatabase,
  DatabaseStartupError,
  disconnectDatabase,
  verifyTransactionSupport,
} from '../../config/database.js';
import { type DatabaseConfig, parseDatabaseEnv } from '../../config/database-env.js';
import { EnvValidationError } from '../../config/env.js';
import { findSchemaProblems, initializeSchema } from '../../database/schema.js';
import { openApplicationDatabase } from '../../database/startup.js';
import { createLogger } from '../../shared/logger.js';
import { odm } from '../../shared/odm.js';
import { authTestEnv } from '../support/auth-env.js';
import { freePort, startServer } from '../support/server-process.js';
import {
  cleanDatabase,
  databaseOf,
  documentCounts,
  openConnection,
  rawCollection,
  testConfig,
} from './support/harness.js';

const WRONG_PASSWORD = 'definitely-not-the-password-7f3a';
const QUICK = { connectTimeoutMs: 1_000, serverSelectionTimeoutMs: 1_500 };

let owner: Connection;

beforeAll(async () => {
  owner = await openConnection(testConfig('owner'));
  await cleanDatabase(owner);
});

afterEach(async () => {
  await disconnectDatabase();
});

afterAll(async () => {
  await initializeSchema(owner);
  expect(await findSchemaProblems(owner)).toStrictEqual([]);
  await cleanDatabase(owner);
  await owner.close();
});

async function startupFailure(config: DatabaseConfig): Promise<DatabaseStartupError> {
  const error: unknown = await connectDatabase(config).then(
    () => undefined,
    (reason: unknown) => reason,
  );
  if (!(error instanceof DatabaseStartupError)) {
    throw new Error('Expected a DatabaseStartupError.');
  }
  return error;
}

/** Booleans only, so a failing assertion can never print a secret. */
function reveals(error: Error, secrets: readonly string[]): boolean {
  const text = `${error.message}\n${error.stack ?? ''}\n${JSON.stringify(error)}`;
  return secrets.some((secret) => text.includes(secret));
}

describe('T-DB-01 connectivity and lifecycle', () => {
  it('connects the default connection as the application user and disconnects', async () => {
    const connection = await connectDatabase(testConfig('app'));
    expect(connection).toBe(odm.connection);
    expect(connection.readyState).toBe(1);
    expect(databaseOf(connection).databaseName).toBe('bankmanager_test');

    await disconnectDatabase();
    expect(odm.connection.readyState).toBe(0);
  });

  const failures: readonly (readonly [string, () => Promise<DatabaseConfig>, string])[] = [
    [
      'a wrong password',
      () => Promise.resolve({ ...testConfig('app'), password: WRONG_PASSWORD }),
      'DATABASE_AUTHENTICATION_FAILED',
    ],
    [
      'an unknown user',
      () => Promise.resolve({ ...testConfig('app'), username: 'nobody_here' }),
      'DATABASE_AUTHENTICATION_FAILED',
    ],
    [
      'a wrong authentication database',
      () => Promise.resolve({ ...testConfig('app'), authSource: 'admin' }),
      'DATABASE_AUTHENTICATION_FAILED',
    ],
    [
      'a wrong replica-set name',
      () => Promise.resolve({ ...testConfig('app'), ...QUICK, replicaSet: 'rsWrong' }),
      'DATABASE_UNREACHABLE',
    ],
    [
      'a closed port',
      async () => ({ ...testConfig('app'), ...QUICK, port: await freePort() }),
      'DATABASE_UNREACHABLE',
    ],
  ];

  it.each(failures)('fails safely with %s and stays disconnected', async (_label, make, code) => {
    const config = await make();
    const error = await startupFailure(config);

    expect(error.code).toBe(code);
    expect(reveals(error, [config.password, testConfig('app').password, 'mongodb://'])).toBe(false);
    expect(error.cause).toBeUndefined();
    expect(odm.connection.readyState).toBe(0);
  });

  it('connects normally after a failed startup', async () => {
    await startupFailure({ ...testConfig('app'), password: WRONG_PASSWORD });
    await expect(connectDatabase(testConfig('app'))).resolves.toBe(odm.connection);
  });
});

describe('T-DB-10 invalid database environment', () => {
  it('rejects the configuration before connecting and does not echo values', () => {
    const attempt = () =>
      parseDatabaseEnv(
        {
          TEST_MONGODB_HOST: 'db.example.test',
          TEST_MONGODB_PORT: 'not-a-port',
          TEST_MONGODB_DATABASE: 'bankmanager_dev',
          TEST_MONGODB_REPLICA_SET: 'rs0',
          TEST_MONGODB_USERNAME: 'someone',
          TEST_MONGODB_PASSWORD: WRONG_PASSWORD,
        },
        'test',
      );
    expect(attempt).toThrow(EnvValidationError);
    expect(attempt).not.toThrow(/not-a-port|db\.example\.test|7f3a/);
  });
});

describe('T-DB-02 replica set and transaction capability', () => {
  it('reports the single-member replica set rs0 on the test port', async () => {
    const connection = await connectDatabase(testConfig('app'));
    const hello = await databaseOf(connection).admin().command({ hello: 1 });
    expect(hello['setName']).toBe('rs0');
    expect(hello['isWritablePrimary']).toBe(true);
    expect(hello['me']).toBe(`127.0.0.1:${String(testConfig('app').port)}`);
  });

  it('proves transaction support with the least-privilege user and writes nothing', async () => {
    const connection = await connectDatabase(testConfig('app'));
    const before = await documentCounts(owner);
    await expect(verifyTransactionSupport(connection, 'rs0')).resolves.toBeUndefined();
    expect(await documentCounts(owner)).toStrictEqual(before);
    expect(await rawCollection(owner, 'settings').countDocuments()).toBe(0);
  });

  it('runs a real probe transaction and always aborts it', async () => {
    const connection = await connectDatabase(testConfig('app'));
    const session = await connection.startSession();
    const start = vi.spyOn(session, 'startTransaction');
    const abort = vi.spyOn(session, 'abortTransaction');
    const end = vi.spyOn(session, 'endSession');
    vi.spyOn(connection, 'startSession').mockResolvedValueOnce(session);

    await verifyTransactionSupport(connection, 'rs0');

    expect(start).toHaveBeenCalledOnce();
    expect(abort).toHaveBeenCalledOnce();
    expect(end).toHaveBeenCalledOnce();
  });

  it('reports transactions as unavailable when the probe fails (simulated)', async () => {
    const connection = await connectDatabase(testConfig('app'));
    vi.spyOn(databaseOf(connection), 'collection').mockImplementationOnce(() => {
      throw new Error('simulated probe failure');
    });

    await expect(verifyTransactionSupport(connection, 'rs0')).rejects.toMatchObject({
      code: 'DATABASE_TRANSACTIONS_UNAVAILABLE',
    });
  });

  it('refuses a live connection whose replica-set name is not the expected one', async () => {
    const connection = await connectDatabase(testConfig('app'));
    await expect(verifyTransactionSupport(connection, 'rsOther')).rejects.toMatchObject({
      code: 'DATABASE_TRANSACTIONS_UNAVAILABLE',
    });
  });

  it('refuses a connection that is not open', async () => {
    await expect(verifyTransactionSupport(odm.createConnection(), 'rs0')).rejects.toMatchObject({
      code: 'DATABASE_UNREACHABLE',
    });
  });
});

describe('T-DB-01 application startup checks the schema', () => {
  const logLines: string[] = [];
  const logger = createLogger('debug', (line) => logLines.push(line));

  const drifts: readonly (readonly [string, () => Promise<unknown>, string])[] = [
    [
      'a missing unique index',
      () => rawCollection(owner, 'transactions').dropIndex('performedBy_idempotencyKey_unique'),
      'missing index transactions.performedBy_idempotencyKey_unique',
    ],
    [
      'a changed validator',
      () => databaseOf(owner).command({ collMod: 'accounts', validator: {} }),
      'validator differs on accounts',
    ],
    [
      'a relaxed validation action',
      () => databaseOf(owner).command({ collMod: 'customers', validationAction: 'warn' }),
      'validator differs on customers',
    ],
    [
      'a missing collection',
      () => rawCollection(owner, 'sessions').drop(),
      'missing collection sessions',
    ],
  ];

  it.each(drifts)('refuses %s and succeeds after initialization', async (_label, damage, text) => {
    logLines.length = 0;
    await damage();
    try {
      await expect(openApplicationDatabase(testConfig('app'), logger)).rejects.toMatchObject({
        code: 'DATABASE_SCHEMA_NOT_INITIALIZED',
      });
      expect(odm.connection.readyState).toBe(0);
      expect(logLines.join('\n')).toContain(text);
    } finally {
      await initializeSchema(owner);
    }
    await expect(openApplicationDatabase(testConfig('app'), logger)).resolves.toBeUndefined();
    expect(odm.connection.readyState).toBe(1);
  });

  it('never repairs the schema itself', async () => {
    await rawCollection(owner, 'accounts').dropIndex('closedAt');
    try {
      await expect(openApplicationDatabase(testConfig('app'), logger)).rejects.toBeInstanceOf(
        DatabaseStartupError,
      );
      expect(await findSchemaProblems(owner)).toStrictEqual(['missing index accounts.closedAt']);
    } finally {
      await initializeSchema(owner);
    }
  });
});

describe('T-DB-01 the real server process', () => {
  const secrets = () => [testConfig('app').password, testConfig('owner').password];
  const leaked = (output: string, extra: readonly string[] = []) =>
    [...secrets(), ...extra].some((secret) => output.includes(secret));

  it('serves /health once the database is ready', async () => {
    const port = await freePort();
    const server = startServer({
      ...authTestEnv(),
      NODE_ENV: 'test',
      PORT: String(port),
      LOG_LEVEL: 'info',
    });
    try {
      await server.waitFor('server listening');
      const response = await request(`http://127.0.0.1:${String(port)}`).get('/health');
      expect(response.status).toBe(200);
      expect(server.output()).toContain('database ready');
      expect(leaked(server.output())).toBe(false);
    } finally {
      await server.kill();
    }
  }, 60_000);

  it('exits 1 without listening or leaking when authentication fails', async () => {
    const server = startServer({
      ...authTestEnv(),
      NODE_ENV: 'test',
      PORT: String(await freePort()),
      TEST_MONGODB_PASSWORD: WRONG_PASSWORD,
    });
    expect(await server.exitCode()).toBe(1);
    expect(server.output()).toContain('DATABASE_AUTHENTICATION_FAILED');
    expect(server.output()).not.toContain('server listening');
    expect(leaked(server.output(), [WRONG_PASSWORD])).toBe(false);
    expect(server.output()).not.toContain('    at ');
  }, 60_000);

  it('exits 1 without listening when a required index is missing', async () => {
    await rawCollection(owner, 'customers').dropIndex('nationalId_unique');
    try {
      const server = startServer({
        ...authTestEnv(),
        NODE_ENV: 'test',
        PORT: String(await freePort()),
      });
      expect(await server.exitCode()).toBe(1);
      expect(server.output()).toContain('DATABASE_SCHEMA_NOT_INITIALIZED');
      expect(server.output()).not.toContain('server listening');
      expect(leaked(server.output())).toBe(false);
    } finally {
      await initializeSchema(owner);
    }
  }, 60_000);
});
