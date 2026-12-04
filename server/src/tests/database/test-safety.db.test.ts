import type { Connection } from 'mongoose';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import {
  cleanDatabase,
  documentCounts,
  openConnection,
  rawCollection,
  testConfig,
} from './support/harness.js';
import { settingsDocument } from './support/fixtures.js';
import {
  assertSafeTestDatabase,
  collectSafetyFacts,
  findUnsafeConditions,
  type SafetyFacts,
} from './support/safety.js';

let owner: Connection;
let app: Connection;
let safe: SafetyFacts;

beforeAll(async () => {
  owner = await openConnection(testConfig('owner'));
  app = await openConnection(testConfig('app'));
  safe = await collectSafetyFacts(owner, testConfig('owner'));
});

afterAll(async () => {
  await cleanDatabase(owner);
  await app.close();
  await owner.close();
});

describe('T-DB-10 destructive test cleanup guard', () => {
  it('accepts the real isolated test database with the owner user', async () => {
    expect(findUnsafeConditions(safe)).toStrictEqual([]);
    await expect(assertSafeTestDatabase(owner, testConfig('owner'))).resolves.toBeUndefined();
  });

  const variations: readonly (readonly [string, Partial<SafetyFacts>, string])[] = [
    ['NODE_ENV unset', { nodeEnv: undefined }, 'NODE_ENV'],
    ['NODE_ENV development', { nodeEnv: 'development' }, 'NODE_ENV'],
    ['NODE_ENV production', { nodeEnv: 'production' }, 'NODE_ENV'],
    ['reset flag unset', { resetFlag: undefined }, 'reset flag'],
    ['reset flag not "true"', { resetFlag: '1' }, 'reset flag'],
    ['development database', { database: 'bankmanager_dev' }, 'database name'],
    ['another _test database', { database: 'other_test' }, 'database name'],
    ['name not ending in _test', { database: 'bankmanager_test_copy' }, 'database name'],
    ['host localhost', { host: 'localhost' }, 'host'],
    ['remote host', { host: '10.0.0.5' }, 'host'],
    ['port differs from the test port', { port: 27_200 }, 'port is not the test port'],
    [
      'development port',
      { port: 27_117, testPort: 27_117, serverMember: '127.0.0.1:27117' },
      'port is the development port',
    ],
    ['no replica set', { serverSetName: undefined }, 'replica set'],
    ['another replica set', { serverSetName: 'rs1' }, 'replica set'],
    ['another member address', { serverMember: '127.0.0.1:27117' }, 'member'],
    ['no roles', { roles: [] }, 'marker role'],
    [
      'marker role on another database',
      { roles: [{ role: 'bankmanagerTestOwner', db: 'admin' }] },
      'marker role',
    ],
    [
      'application role only',
      { roles: [{ role: 'bankmanagerApp', db: 'bankmanager_test' }] },
      'marker role',
    ],
    ['connected to another database', { connectedDatabase: 'admin' }, 'connected database'],
  ];

  it.each(variations)('refuses %s', (_label, change, reason) => {
    expect(findUnsafeConditions({ ...safe, ...change })).toContain(reason);
  });

  it.each([
    ['NODE_ENV', { NODE_ENV: 'development', BANKMANAGER_ALLOW_TEST_DATABASE_RESET: 'true' }],
    ['reset flag', { NODE_ENV: 'test' }],
    [
      'port',
      {
        NODE_ENV: 'test',
        BANKMANAGER_ALLOW_TEST_DATABASE_RESET: 'true',
        BANKMANAGER_TEST_DB_PORT: '27999',
      },
    ],
  ])('refuses an unsafe process environment on the real server: %s', async (reason, env) => {
    await expect(assertSafeTestDatabase(owner, testConfig('owner'), env)).rejects.toThrow(reason);
  });

  it('refuses the real application user, which lacks the marker role', async () => {
    await expect(assertSafeTestDatabase(app, testConfig('app'))).rejects.toThrow('marker role');
  });

  it('refuses a configuration that names a database other than the connected one', async () => {
    const config = { ...testConfig('owner'), database: 'bankmanager_dev' };
    await expect(assertSafeTestDatabase(owner, config)).rejects.toThrow('database name');
  });

  it('refuses cleanup before deleting anything when the flag is missing', async () => {
    await rawCollection(owner, 'settings').insertOne(settingsDocument());
    const flag = process.env['BANKMANAGER_ALLOW_TEST_DATABASE_RESET'];
    delete process.env['BANKMANAGER_ALLOW_TEST_DATABASE_RESET'];
    try {
      await expect(cleanDatabase(owner)).rejects.toThrow('reset flag');
    } finally {
      process.env['BANKMANAGER_ALLOW_TEST_DATABASE_RESET'] = flag;
    }
    expect((await documentCounts(owner))['settings']).toBe(1);
    await cleanDatabase(owner);
    expect(Object.values(await documentCounts(owner))).toStrictEqual(Array(10).fill(0));
  });
});
