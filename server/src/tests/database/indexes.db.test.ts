/** The running index inventory against an expectation written by hand from spec 08 §4. */
import { afterEach, describe, expect, it } from 'vitest';
import { findSchemaProblems, initializeSchema, listIndexes } from '../../database/schema.js';
import {
  accountDocument,
  credentialToken,
  customerDocument,
  depositDocument,
  employeeDocument,
  newId,
  permissionDocument,
  protectedRoleDocument,
  roleDocument,
} from './support/fixtures.js';
import {
  type CollectionName,
  databaseOf,
  APPROVED_COLLECTIONS,
  type Raw,
  rawCollection,
  useTestDatabase,
} from './support/harness.js';

const database = useTestDatabase();
const DUPLICATE_KEY = 11_000;

interface Expected {
  readonly key: string;
  readonly unique?: true;
  readonly partial?: Record<string, unknown>;
  readonly ttl?: number;
  readonly caseInsensitive?: true;
}

const EXPECTED: Record<CollectionName, Record<string, Expected>> = {
  customers: {
    customerNumber_unique: { key: 'customerNumber:1', unique: true },
    nationalId_unique: { key: 'nationalId:1', unique: true },
    status_createdAt_id: { key: 'status:1,createdAt:1,_id:1' },
    lastName_firstName_id: { key: 'lastName:1,firstName:1,_id:1' },
    firstName_id: { key: 'firstName:1,_id:1' },
    email: { key: 'email:1' },
    phone: { key: 'phone:1' },
    createdAt_id: { key: 'createdAt:1,_id:1' },
  },
  accounts: {
    accountNumber_unique: { key: 'accountNumber:1', unique: true },
    customerId_status: { key: 'customerId:1,status:1' },
    status_accountType_createdAt_id: { key: 'status:1,accountType:1,createdAt:1,_id:1' },
    createdAt_id: { key: 'createdAt:1,_id:1' },
    balanceMinor_id: { key: 'balanceMinor:1,_id:1' },
    closedAt: { key: 'closedAt:1' },
  },
  transactions: {
    transactionNumber_unique: { key: 'transactionNumber:1', unique: true },
    performedBy_idempotencyKey_unique: { key: 'performedBy:1,idempotencyKey:1', unique: true },
    sourceAccountId_createdAt_id: { key: 'sourceAccountId:1,createdAt:1,_id:1' },
    destinationAccountId_createdAt_id: { key: 'destinationAccountId:1,createdAt:1,_id:1' },
    type_createdAt_id: { key: 'type:1,createdAt:1,_id:1' },
    performedBy_createdAt_id: { key: 'performedBy:1,createdAt:1,_id:1' },
    createdAt_id: { key: 'createdAt:1,_id:1' },
    amountMinor_id: { key: 'amountMinor:1,_id:1' },
  },
  // FD-01, FD-02 (Stage 08): one record per key, and one pending record per employee.
  financialOperations: {
    performedBy_idempotencyKey_unique: { key: 'performedBy:1,idempotencyKey:1', unique: true },
    performedBy_pending_unique: {
      key: 'performedBy:1',
      unique: true,
      partial: { status: 'pending' },
    },
  },
  employees: {
    employeeNumber_unique: { key: 'employeeNumber:1', unique: true },
    email_unique: { key: 'email:1', unique: true },
    credentialTokenHash_unique: {
      key: 'credentialToken.tokenHash:1',
      unique: true,
      partial: { 'credentialToken.tokenHash': { $exists: true } },
    },
    roleId_status: { key: 'roleId:1,status:1' },
    status_createdAt_id: { key: 'status:1,createdAt:1,_id:1' },
    lastName_firstName_id: { key: 'lastName:1,firstName:1,_id:1' },
    createdAt_id: { key: 'createdAt:1,_id:1' },
  },
  roles: {
    name_unique_caseInsensitive: { key: 'name:1', unique: true, caseInsensitive: true },
    systemKey_unique: {
      key: 'systemKey:1',
      unique: true,
      partial: { systemKey: { $exists: true } },
    },
  },
  permissions: {
    key_unique: { key: 'key:1', unique: true },
    module: { key: 'module:1' },
  },
  sessions: {
    employeeId_revokedAt: { key: 'employeeId:1,revokedAt:1' },
    expiresAt_ttl: { key: 'expiresAt:1', ttl: 0 },
  },
  auditLogs: {
    entityType_entityId_createdAt_id: { key: 'entityType:1,entityId:1,createdAt:1,_id:1' },
    entityType_createdAt_id: { key: 'entityType:1,createdAt:1,_id:1' },
    employeeId_createdAt_id: { key: 'employeeId:1,createdAt:1,_id:1' },
    action_createdAt_id: { key: 'action:1,createdAt:1,_id:1' },
    createdAt_id: { key: 'createdAt:1,_id:1' },
  },
  settings: {},
};

describe('T-DB-04 index inventory', () => {
  it('has exactly the ten approved collections', async () => {
    const found = await databaseOf(database.owner()).listCollections().toArray();
    expect(found.map((entry) => entry.name).sort()).toStrictEqual([...APPROVED_COLLECTIONS].sort());
  });

  it.each(APPROVED_COLLECTIONS)('matches on %s', async (name) => {
    const found = await listIndexes(database.owner(), name);
    const actual = Object.fromEntries(
      found
        .filter((index) => index.name !== '_id_')
        .map((index) => {
          const description: Record<string, unknown> = {
            key: Object.entries(index.key)
              .map(([field, direction]) => `${field}:${String(direction)}`)
              .join(','),
          };
          if (index.unique === true) description['unique'] = true;
          if (index.partialFilterExpression !== undefined) {
            description['partial'] = index.partialFilterExpression;
          }
          if (index.expireAfterSeconds !== undefined) {
            description['ttl'] = Number(index.expireAfterSeconds);
          }
          if (index.collation !== undefined) {
            expect(index.collation.locale).toBe('en');
            expect(Number(index.collation.strength)).toBe(2);
            description['caseInsensitive'] = true;
          }
          expect(index.sparse).toBeUndefined();
          return [String(index.name), description];
        }),
    );
    expect(actual).toStrictEqual(EXPECTED[name]);
  });
});

describe('T-DB-04 uniqueness enforcement', () => {
  const duplicates: readonly (readonly [string, CollectionName, () => readonly [Raw, Raw]])[] = [
    [
      'customers.customerNumber',
      'customers',
      () => {
        const first = customerDocument();
        return [first, customerDocument({ customerNumber: first.customerNumber })];
      },
    ],
    [
      'customers.nationalId',
      'customers',
      () => {
        const first = customerDocument();
        return [first, customerDocument({ nationalId: first.nationalId })];
      },
    ],
    [
      'accounts.accountNumber',
      'accounts',
      () => {
        const first = accountDocument();
        return [first, accountDocument({ accountNumber: first.accountNumber })];
      },
    ],
    [
      'transactions.transactionNumber',
      'transactions',
      () => {
        const first = depositDocument();
        return [first, depositDocument({ transactionNumber: first.transactionNumber })];
      },
    ],
    [
      'transactions.{performedBy, idempotencyKey}',
      'transactions',
      () => {
        const first = depositDocument();
        const { performedBy, idempotencyKey } = first;
        return [first, depositDocument({ performedBy, idempotencyKey })];
      },
    ],
    [
      'employees.employeeNumber',
      'employees',
      () => {
        const first = employeeDocument();
        return [first, employeeDocument({ employeeNumber: first.employeeNumber })];
      },
    ],
    [
      'employees.email',
      'employees',
      () => {
        const first = employeeDocument();
        return [first, employeeDocument({ email: first.email })];
      },
    ],
    [
      'employees.credentialToken.tokenHash',
      'employees',
      () => {
        const token = credentialToken();
        return [
          employeeDocument({ credentialToken: token }),
          employeeDocument({ credentialToken: token }),
        ];
      },
    ],
    [
      'roles.name',
      'roles',
      () => [roleDocument({ name: 'Supervisor' }), roleDocument({ name: 'Supervisor' })],
    ],
    [
      'roles.name regardless of case',
      'roles',
      () => [roleDocument({ name: 'Supervisor' }), roleDocument({ name: 'sUPERVISOR' })],
    ],
    [
      'roles.systemKey',
      'roles',
      () => [protectedRoleDocument(), protectedRoleDocument({ name: 'Second Administrator' })],
    ],
    ['permissions.key', 'permissions', () => [permissionDocument(), permissionDocument()]],
  ];

  it.each(duplicates)('rejects a duplicate %s', async (_label, name, make) => {
    await database.clean();
    const [first, second] = make();
    const collection = rawCollection(database.owner(), name);
    await collection.insertOne({ ...first });
    await expect(collection.insertOne({ ...second })).rejects.toMatchObject({
      code: DUPLICATE_KEY,
    });
    expect(await collection.countDocuments()).toBe(1);
  });

  it('indexes token hashes only where a token exists', async () => {
    await database.clean();
    const employees = rawCollection(database.owner(), 'employees');
    await employees.insertMany([employeeDocument(), employeeDocument()]);
    await employees.insertOne(employeeDocument({ credentialToken: credentialToken() }));
    expect(await employees.countDocuments()).toBe(3);
  });

  it('allows many ordinary roles without a system key', async () => {
    await database.clean();
    const roles = rawCollection(database.owner(), 'roles');
    await roles.insertMany([roleDocument(), roleDocument(), protectedRoleDocument()]);
    expect(await roles.countDocuments()).toBe(3);
  });

  it('scopes idempotency keys to the employee', async () => {
    await database.clean();
    const transactions = rawCollection(database.owner(), 'transactions');
    const first = depositDocument();
    await transactions.insertOne(first);
    await transactions.insertOne(
      depositDocument({ idempotencyKey: first.idempotencyKey, performedBy: newId() }),
    );
    await transactions.insertOne(depositDocument({ performedBy: first.performedBy }));
    expect(await transactions.countDocuments()).toBe(3);
  });

  it('does not require customer email or phone to be unique', async () => {
    await database.clean();
    const customers = rawCollection(database.owner(), 'customers');
    const first = customerDocument();
    await customers.insertMany([first, customerDocument({ email: first.email })]);
    expect(await customers.countDocuments()).toBe(2);
  });
});

describe('T-DB-04 drift detection and initialization', () => {
  afterEach(async () => {
    await database.clean();
    await initializeSchema(database.owner());
    expect(await findSchemaProblems(database.owner())).toStrictEqual([]);
  });

  it('is repeatable and reports no change on an exact schema', async () => {
    await expect(initializeSchema(database.owner())).resolves.toStrictEqual({
      created: [],
      validatorsUpdated: [],
    });
  });

  it('is safe to run concurrently when a collection is missing', async () => {
    await rawCollection(database.owner(), 'settings').drop();
    await rawCollection(database.owner(), 'permissions').drop();
    await Promise.all([initializeSchema(database.owner()), initializeSchema(database.owner())]);
    expect(await findSchemaProblems(database.owner())).toStrictEqual([]);
  });

  it('recreates a missing collection and index and restores a validator', async () => {
    await rawCollection(database.owner(), 'sessions').drop();
    await rawCollection(database.owner(), 'accounts').dropIndex('accountNumber_unique');
    await databaseOf(database.owner()).command({ collMod: 'roles', validator: {} });
    expect((await findSchemaProblems(database.owner())).sort()).toStrictEqual([
      'missing collection sessions',
      'missing index accounts.accountNumber_unique',
      'validator differs on roles',
    ]);

    await expect(initializeSchema(database.owner())).resolves.toStrictEqual({
      created: ['sessions'],
      validatorsUpdated: ['roles'],
    });
  });

  it('detects a relaxed validation level', async () => {
    await databaseOf(database.owner()).command({
      collMod: 'transactions',
      validationLevel: 'off',
    });
    expect(await findSchemaProblems(database.owner())).toStrictEqual([
      'validator differs on transactions',
    ]);
  });

  it('reports and keeps an unexpected index', async () => {
    await rawCollection(database.owner(), 'customers').createIndexes([
      { key: { address: 1 }, name: 'manual_address' },
    ]);
    try {
      await initializeSchema(database.owner());
      expect(await findSchemaProblems(database.owner())).toStrictEqual([
        'unexpected index customers.manual_address',
      ]);
    } finally {
      await rawCollection(database.owner(), 'customers').dropIndex('manual_address');
    }
  });

  it.each<[string, Record<string, unknown>]>([
    ['capped', { capped: true, size: 1_048_576 }],
    ['collated', { collation: { locale: 'en', strength: 2 } }],
  ])('reports a %s collection under an expected name and keeps it', async (_label, options) => {
    await rawCollection(database.owner(), 'auditLogs').drop();
    await databaseOf(database.owner()).createCollection('auditLogs', options);

    try {
      await initializeSchema(database.owner());
      expect(await findSchemaProblems(database.owner())).toContain(
        'unsafe collection options on auditLogs',
      );
    } finally {
      // `afterEach` cannot repair these options, so the collection is removed here.
      await rawCollection(database.owner(), 'auditLogs').drop();
    }
  });

  it('reports an unexpected collection', async () => {
    await databaseOf(database.owner()).createCollection('manualScratch');
    try {
      expect(await findSchemaProblems(database.owner())).toStrictEqual([
        'unexpected collection manualScratch',
      ]);
    } finally {
      await rawCollection(database.owner(), 'manualScratch').drop();
    }
  });

  const conflicts: readonly (readonly [
    string,
    CollectionName,
    string,
    Record<string, 1 | -1>,
    { name: string; unique?: boolean; expireAfterSeconds?: number },
    string,
  ])[] = [
    [
      'a non-unique index under a unique name',
      'customers',
      'nationalId_unique',
      { nationalId: 1 },
      { name: 'nationalId_unique' },
      'index differs: customers.nationalId_unique',
    ],
    [
      'another key order',
      'transactions',
      'performedBy_idempotencyKey_unique',
      { idempotencyKey: 1, performedBy: 1 },
      { name: 'performedBy_idempotencyKey_unique', unique: true },
      'index differs: transactions.performedBy_idempotencyKey_unique',
    ],
    [
      'a case-sensitive role name index',
      'roles',
      'name_unique_caseInsensitive',
      { name: 1 },
      { name: 'name_unique_caseInsensitive', unique: true },
      'index differs: roles.name_unique_caseInsensitive',
    ],
    [
      'another TTL',
      'sessions',
      'expiresAt_ttl',
      { expiresAt: 1 },
      { name: 'expiresAt_ttl', expireAfterSeconds: 3600 },
      'index differs: sessions.expiresAt_ttl',
    ],
  ];

  it.each(conflicts)(
    'fails on %s and drops nothing',
    async (_label, name, index, key, options, problem) => {
      const collection = rawCollection(database.owner(), name);
      await collection.dropIndex(index);
      await collection.createIndexes([{ key, ...options }]);
      try {
        expect(await findSchemaProblems(database.owner())).toStrictEqual([problem]);
        await expect(initializeSchema(database.owner())).rejects.toMatchObject({
          codeName: expect.stringMatching(/IndexOptionsConflict|IndexKeySpecsConflict/) as unknown,
        });
        expect(await findSchemaProblems(database.owner())).toStrictEqual([problem]);
      } finally {
        await collection.dropIndex(index);
      }
    },
  );
});
