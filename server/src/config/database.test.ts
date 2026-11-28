import { describe, expect, it } from 'vitest';
import { describeDatabaseError, duplicateKeyFields } from '../shared/database-errors.js';
import {
  connectionOptions,
  connectionUri,
  DatabaseStartupError,
  supportsTransactions,
  toStartupError,
} from './database.js';

const SECRET = 'unit-test-only-secret-value';
const config = {
  host: '127.0.0.1',
  port: 27_118,
  database: 'bankmanager_test',
  replicaSet: 'rs0',
  username: 'someone',
  password: SECRET,
  authSource: 'bankmanager_test',
  connectTimeoutMs: 1_000,
  serverSelectionTimeoutMs: 1_000,
};

describe('T-DB-02 transaction capability', () => {
  const primary = { setName: 'rs0', isWritablePrimary: true, logicalSessionTimeoutMinutes: 30 };

  it('accepts a writable primary of the expected replica set with sessions', () => {
    expect(supportsTransactions(primary, 'rs0')).toBe(true);
  });

  it.each([
    ['a standalone server', { setName: undefined }],
    ['another replica set', { setName: 'rs1' }],
    ['a secondary', { isWritablePrimary: false }],
    ['a truthy but not boolean primary flag', { isWritablePrimary: 1 }],
    ['no sessions', { logicalSessionTimeoutMinutes: undefined }],
    ['null session timeout', { logicalSessionTimeoutMinutes: null }],
  ])('refuses %s', (_label, change) => {
    expect(supportsTransactions({ ...primary, ...change }, 'rs0')).toBe(false);
  });
});

describe('T-DB-01 connection settings', () => {
  it('never puts credentials into the connection string', () => {
    expect(connectionUri(config)).toBe('mongodb://127.0.0.1:27118/');
  });

  it('uses majority writes, int64 as bigint, and no automatic schema creation', () => {
    expect(connectionOptions(config)).toMatchObject({
      dbName: 'bankmanager_test',
      replicaSet: 'rs0',
      useBigInt64: true,
      autoIndex: false,
      autoCreate: false,
      writeConcern: { w: 'majority' },
      readPreference: 'primary',
    });
  });
});

describe('T-DB-12 sanitized database errors', () => {
  const leaky = (properties: object) =>
    Object.assign(new Error(`failed for ${SECRET} at mongodb://u:${SECRET}@host`), properties);

  it.each([
    [{ code: 18 }, undefined, 'DATABASE_AUTHENTICATION_FAILED'],
    [{ code: 13 }, undefined, 'DATABASE_NOT_AUTHORIZED'],
    [{}, undefined, 'DATABASE_UNREACHABLE'],
    [{ code: 20 }, 'DATABASE_TRANSACTIONS_UNAVAILABLE', 'DATABASE_TRANSACTIONS_UNAVAILABLE'],
  ] as const)('maps %o to a safe startup error', (properties, fallback, expected) => {
    const error = toStartupError(leaky(properties), fallback);
    expect(error.code).toBe(expected);
    expect(`${error.message}${JSON.stringify(error)}`).not.toContain(SECRET);
    expect(error.cause).toBeUndefined();
  });

  it('keeps an existing startup error', () => {
    const error = new DatabaseStartupError('DATABASE_SCHEMA_NOT_INITIALIZED');
    expect(toStartupError(error)).toBe(error);
  });

  it('extracts names, codes, and field names only', () => {
    const safe = describeDatabaseError(
      leaky({
        code: 11_000,
        codeName: 'DuplicateKey',
        keyPattern: { nationalId: 1 },
        keyValue: { nationalId: SECRET },
        errInfo: { value: SECRET },
      }),
    );
    expect(safe).toStrictEqual({
      name: 'Error',
      code: 11_000,
      codeName: 'DuplicateKey',
      fields: ['nationalId'],
    });
  });

  it('lists validation field names without values', () => {
    const safe = describeDatabaseError(leaky({ errors: { email: { value: SECRET } } }));
    expect(safe.fields).toStrictEqual(['email']);
    expect(JSON.stringify(safe)).not.toContain(SECRET);
  });

  it.each([SECRET, undefined, null, 5])('never echoes a thrown non-error (%s)', (value) => {
    expect(JSON.stringify(describeDatabaseError(value))).not.toContain(SECRET);
  });

  it('reads duplicate-key fields only from duplicate-key errors', () => {
    expect(duplicateKeyFields({ code: 11_000n, keyPattern: { a: 1 } })).toStrictEqual(['a']);
    expect(duplicateKeyFields({ code: 11_000 })).toStrictEqual([]);
    expect(duplicateKeyFields({ code: 121, keyPattern: { a: 1 } })).toBeUndefined();
  });
});
