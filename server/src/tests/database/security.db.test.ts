/** Privileges enforced by the database itself, probed with the native driver. */
import { randomBytes } from 'node:crypto';
import { beforeAll, describe, expect, it } from 'vitest';
import { connectionUri } from '../../config/database.js';
import { describeDatabaseError } from '../../shared/database-errors.js';
import { mongo } from '../../shared/odm.js';
import { createLogger } from '../../shared/logger.js';
import {
  accountDocument,
  auditDocument,
  customerDocument,
  depositDocument,
  operationDocument,
  employeeDocument,
  newId,
  permissionDocument,
  roleDocument,
  sessionDocument,
  settingsDocument,
} from './support/fixtures.js';
import {
  databaseOf,
  documentCounts,
  APPROVED_COLLECTIONS,
  rawCollection,
  testConfig,
  useTestDatabase,
} from './support/harness.js';

const database = useTestDatabase();
const UNAUTHORIZED = 13;
const denied = { code: UNAUTHORIZED };

const appDb = () => databaseOf(database.app());
const appClient = () => database.app().getClient();
const app = (name: string) => rawCollection(database.app(), name);

const SEEDS = {
  customers: () => customerDocument(),
  accounts: () => accountDocument(),
  transactions: () => depositDocument(),
  financialOperations: () => operationDocument(),
  employees: () => employeeDocument(),
  roles: () => roleDocument(),
  permissions: () => permissionDocument(),
  sessions: () => sessionDocument(),
  auditLogs: () => auditDocument(),
  settings: () => settingsDocument(),
} as const;

let before: unknown;

async function contents() {
  const found: unknown[] = [];
  for (const name of APPROVED_COLLECTIONS) {
    found.push(await rawCollection(database.owner(), name).find().toArray());
  }
  return found;
}

beforeAll(async () => {
  for (const name of APPROVED_COLLECTIONS) {
    await rawCollection(database.owner(), name).insertOne({ ...SEEDS[name]() });
  }
  before = await contents();
});

describe('T-DB-11 authentication is required', () => {
  it.each(['find', 'insert'])('refuses an unauthenticated %s', async (operation) => {
    const client = new mongo.MongoClient(connectionUri(testConfig('app')), {
      directConnection: true,
      serverSelectionTimeoutMS: 3_000,
    });
    try {
      await client.connect();
      const roles = client.db('bankmanager_test').collection('roles');
      await expect(
        operation === 'find' ? roles.findOne() : roles.insertOne(roleDocument()),
      ).rejects.toMatchObject(denied);
    } finally {
      await client.close();
    }
    expect(await contents()).toStrictEqual(before);
  });
});

describe('T-DB-11 the application user', () => {
  it('holds exactly the expected privileges', async () => {
    const status = (await appDb().command({ connectionStatus: 1, showPrivileges: true })) as {
      authInfo: {
        authenticatedUserRoles: { role: string; db: string }[];
        authenticatedUserPrivileges: {
          resource: { db?: string; collection?: string };
          actions: string[];
        }[];
      };
    };
    expect(status.authInfo.authenticatedUserRoles).toStrictEqual([
      { role: 'bankmanagerApp', db: 'bankmanager_test' },
    ]);
    const privileges = Object.fromEntries(
      status.authInfo.authenticatedUserPrivileges.map(({ resource, actions }) => [
        `${String(resource.db)}.${String(resource.collection)}`,
        [...actions].sort(),
      ]),
    );
    const write = ['find', 'insert', 'update'];
    const append = ['find', 'insert'];
    expect(privileges).toStrictEqual({
      'bankmanager_test.': ['listCollections', 'listIndexes'],
      'bankmanager_test.customers': write,
      'bankmanager_test.accounts': write,
      'bankmanager_test.transactions': append,
      'bankmanager_test.financialOperations': write,
      'bankmanager_test.employees': write,
      'bankmanager_test.roles': ['find', 'insert', 'remove', 'update'],
      'bankmanager_test.permissions': ['find'],
      'bankmanager_test.sessions': write,
      'bankmanager_test.auditLogs': append,
      'bankmanager_test.settings': ['find', 'update'],
    });
  });

  it.each(APPROVED_COLLECTIONS.filter((name) => name !== 'roles'))(
    'cannot remove from %s',
    async (name) => {
      await expect(app(name).deleteOne({})).rejects.toMatchObject(denied);
      await expect(app(name).deleteMany({})).rejects.toMatchObject(denied);
      await expect(app(name).findOneAndDelete({})).rejects.toMatchObject(denied);
      expect(await contents()).toStrictEqual(before);
    },
  );

  describe.each(['transactions', 'auditLogs', 'permissions'])('cannot change %s', (name) => {
    const change = { $set: { createdAt: new Date() } };
    const attempts: readonly (readonly [string, () => Promise<unknown>])[] = [
      ['updateOne', () => app(name).updateOne({}, change)],
      ['updateMany', () => app(name).updateMany({}, change)],
      ['replaceOne', () => app(name).replaceOne({}, { replaced: true })],
      ['findOneAndUpdate', () => app(name).findOneAndUpdate({}, change)],
      ['upsert', () => app(name).updateOne({ _id: newId() }, change, { upsert: true })],
      ['bulkWrite', () => app(name).bulkWrite([{ updateOne: { filter: {}, update: change } }])],
    ];

    it.each(attempts)('with %s', async (_label, attempt) => {
      await expect(attempt()).rejects.toMatchObject(denied);
      expect(await contents()).toStrictEqual(before);
    });
  });

  it('cannot update the ledger inside a transaction', async () => {
    const session = await database.app().startSession();
    try {
      session.startTransaction();
      await expect(
        app('transactions').updateOne({}, { $set: { description: 'x' } }, { session }),
      ).rejects.toMatchObject(denied);
    } finally {
      await session.abortTransaction();
      await session.endSession();
    }
    expect(await contents()).toStrictEqual(before);
  });

  const forbidden: readonly (readonly [string, () => Promise<unknown>])[] = [
    [
      'insert a permission',
      () => app('permissions').insertOne(permissionDocument({ key: 'roles.view' })),
    ],
    ['insert settings', () => app('settings').insertOne(settingsDocument())],
    [
      'upsert settings',
      () =>
        app('settings').updateOne({ _id: 'absent' }, { $set: { bankName: 'x' } }, { upsert: true }),
    ],
    ['create a collection', () => appDb().createCollection('scratch')],
    ['create a collection by inserting', () => app('scratch').insertOne({})],
    ['create an index', () => app('customers').createIndex({ address: 1 })],
    ['drop an index', () => app('transactions').dropIndex('performedBy_idempotencyKey_unique')],
    ['drop a collection', () => app('transactions').drop()],
    ['drop the database', () => appDb().dropDatabase()],
    ['rename a collection', () => app('auditLogs').rename('hidden')],
    ['change a validator', () => appDb().command({ collMod: 'accounts', validator: {} })],
    [
      'bypass validation on insert',
      () => app('accounts').insertOne({ bad: true }, { bypassDocumentValidation: true }),
    ],
    [
      'bypass validation on update',
      () =>
        app('accounts').updateOne(
          {},
          { $set: { balanceMinor: -1n } },
          { bypassDocumentValidation: true },
        ),
    ],
    [
      'overwrite the ledger through $out',
      () =>
        app('customers')
          .aggregate([{ $out: 'transactions' }])
          .toArray(),
    ],
    [
      'rewrite the ledger through $merge',
      () =>
        app('transactions')
          .aggregate([{ $merge: { into: 'transactions', whenMatched: 'replace' } }])
          .toArray(),
    ],
    [
      'create a user',
      () =>
        appDb().command({
          createUser: 'intruder',
          pwd: randomBytes(24).toString('hex'),
          roles: [],
        }),
    ],
    ['create a role', () => appDb().command({ createRole: 'x', privileges: [], roles: [] })],
    [
      'grant itself a role',
      () =>
        appDb().command({
          grantRolesToUser: testConfig('app').username,
          roles: ['dbOwner'],
        }),
    ],
    [
      'read the development database',
      () => appClient().db('bankmanager_dev').collection('roles').findOne(),
    ],
    [
      'write the development database',
      () => appClient().db('bankmanager_dev').collection('roles').insertOne({}),
    ],
    ['read the user database', () => appClient().db('admin').collection('system.users').findOne()],
  ];

  it.each(forbidden)('cannot %s', async (_label, attempt) => {
    await expect(attempt()).rejects.toMatchObject(denied);
    expect(await contents()).toStrictEqual(before);
  });
});

describe('T-DB-11 the test owner user', () => {
  const other = (name: string) => database.owner().getClient().db(name);
  const forbidden: readonly (readonly [string, () => Promise<unknown>])[] = [
    ['read the development database', () => other('bankmanager_dev').collection('roles').findOne()],
    ['create a collection elsewhere', () => other('bankmanager_dev').createCollection('scratch')],
    ['insert into another database', () => other('unrelated').collection('x').insertOne({})],
    ['drop another database', () => other('bankmanager_dev').dropDatabase()],
    ['read the user database', () => other('admin').collection('system.users').findOne()],
    ['read the replica configuration', () => other('admin').command({ replSetGetConfig: 1 })],
    [
      'create a user',
      () =>
        databaseOf(database.owner()).command({
          createUser: 'intruder',
          pwd: randomBytes(24).toString('hex'),
          roles: [],
        }),
    ],
  ];

  it.each(forbidden)('cannot %s', async (_label, attempt) => {
    await expect(attempt()).rejects.toMatchObject(denied);
  });

  it('left every collection untouched', async () => {
    expect(await contents()).toStrictEqual(before);
    expect((await documentCounts(database.owner()))['transactions']).toBe(1);
  });
});

describe('T-DB-12 database errors are described without values', () => {
  const capture = (attempt: Promise<unknown>) =>
    attempt.then(
      () => undefined,
      (error: unknown) => error,
    );

  function described(error: unknown) {
    const lines: string[] = [];
    const safe = describeDatabaseError(error);
    createLogger('debug', (line) => lines.push(line)).error('failed', {
      error: JSON.stringify(safe),
    });
    return { safe, text: `${JSON.stringify(safe)}\n${lines.join('\n')}` };
  }

  it('for a duplicate national ID', async () => {
    const first = customerDocument({ nationalId: '555000111' });
    await app('customers').insertOne(first);
    const error = await capture(
      app('customers').insertOne(customerDocument({ nationalId: '555000111' })),
    );
    expect(String(error)).toContain('555000111');
    const { safe, text } = described(error);
    expect(safe).toMatchObject({ code: 11_000, fields: ['nationalId'] });
    expect(text).not.toContain('555000111');
  });

  it('for a validator rejection', async () => {
    const error = await capture(
      app('customers').insertOne(customerDocument({ email: 'Private.Person@example.test' })),
    );
    const { safe, text } = described(error);
    expect(safe).toMatchObject({ code: 121 });
    expect(text).not.toContain('Private.Person');
  });

  it('for a Mongoose validation error', async () => {
    const { CustomerModel } = await import('../../modules/customers/customer.model.js');
    const error = await capture(
      CustomerModel.create(customerDocument({ nationalId: 'secret-value' })),
    );
    const { safe, text } = described(error);
    expect(safe).toMatchObject({ name: 'ValidationError', fields: ['nationalId'] });
    expect(text).not.toContain('secret-value');
  });
});
