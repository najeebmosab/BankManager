/** Reference-data seeding on the real replica set, run with the test owner user. */
import { beforeEach, describe, expect, it } from 'vitest';
import { RoleModel } from '../../modules/roles/role.model.js';
import { takeAdministrationGuard } from '../../modules/roles/role.coordination.js';
import { seedReferenceData } from '../../seeds/reference-data.js';
import { assertSeedTarget } from '../../seeds/seed-guard.js';
import { odm } from '../../shared/odm.js';
import { runInTransaction } from '../../shared/transaction-runner.js';
import { DEFAULT_MATRIX, PERMISSION_KEYS_BY_MODULE } from '../support/permission-matrix.js';
import { employeeDocument, newId, roleDocument } from './support/fixtures.js';
import {
  documentCounts,
  openConnection,
  rawCollection,
  testConfig,
  useTestDatabase,
} from './support/harness.js';

const database = useTestDatabase({ defaultUser: 'owner' });

beforeEach(async () => {
  await database.clean();
});

const EMPTY = {
  customers: 0,
  accounts: 0,
  transactions: 0,
  employees: 0,
  roles: 0,
  permissions: 0,
  sessions: 0,
  auditLogs: 0,
  settings: 0,
  financialOperations: 0,
};
const SEEDED = { ...EMPTY, roles: 5, permissions: 26, settings: 1 };

const raw = (name: string) => rawCollection(database.owner(), name);
const PROTECTED = { systemKey: 'SYSTEM_ADMINISTRATOR' } as const;

async function snapshot() {
  const read = (name: string) =>
    raw(name)
      .find({}, { sort: { _id: 1 } })
      .toArray();
  return {
    roles: await read('roles'),
    permissions: await read('permissions'),
    settings: await read('settings'),
  };
}

async function rolePermissions(): Promise<Record<string, string[]>> {
  const permissions = await raw('permissions').find().toArray();
  const keys = new Map(permissions.map((entry) => [String(entry['_id']), String(entry['key'])]));
  const roles = await raw('roles').find().toArray();
  return Object.fromEntries(
    roles.map((role) => [
      String(role['name']),
      (role['permissionIds'] as unknown[]).map((id) => String(keys.get(String(id)))).sort(),
    ]),
  );
}

const sorted = (matrix: Record<string, readonly string[]>) =>
  Object.fromEntries(Object.entries(matrix).map(([name, keys]) => [name, [...keys].sort()]));

describe('T-DB-05 first and repeated seeding', () => {
  it('creates the catalog, the five roles, and the settings record only', async () => {
    await expect(seedReferenceData()).resolves.toStrictEqual({
      bootstrapped: true,
      permissionsCreated: 26,
      permissionsUpdated: 0,
      rolesCreated: 5,
      protectedRoleRestored: false,
      settingsCreated: true,
    });
    expect(await documentCounts(database.owner())).toStrictEqual(SEEDED);

    const permissions = await raw('permissions').find().toArray();
    const byModule: Record<string, string[]> = {};
    for (const entry of permissions) {
      (byModule[String(entry['module'])] ??= []).push(String(entry['key']));
    }
    expect(sorted(byModule)).toStrictEqual(sorted(PERMISSION_KEYS_BY_MODULE));
  });

  it('grants exactly the permission matrix of 03 §5.2', async () => {
    await seedReferenceData();
    const actual = await rolePermissions();
    expect(actual).toStrictEqual(sorted(DEFAULT_MATRIX));
    expect(
      Object.fromEntries(Object.entries(actual).map(([name, keys]) => [name, keys.length])),
    ).toStrictEqual({
      'System Administrator': 26,
      'Bank Manager': 20,
      'Bank Teller': 7,
      'Customer Service Officer': 11,
      Auditor: 6,
    });
  });

  it('marks only the System Administrator role as protected', async () => {
    await seedReferenceData();
    const marked = await raw('roles').find({ isSystemRole: true }).toArray();
    expect(marked).toHaveLength(1);
    expect(marked[0]).toMatchObject({
      ...PROTECTED,
      name: 'System Administrator',
      guardVersion: 0,
    });
    expect(await raw('roles').countDocuments({ systemKey: { $exists: true } })).toBe(1);
    expect(await raw('settings').findOne()).toMatchObject({
      _id: 'system',
      bankName: 'BankManager',
      currency: 'ILS',
      timezone: 'Asia/Jerusalem',
      updatedBy: null,
    });
  });

  it('changes nothing when repeated', async () => {
    await seedReferenceData();
    const before = await snapshot();
    await expect(seedReferenceData()).resolves.toStrictEqual({
      bootstrapped: false,
      permissionsCreated: 0,
      permissionsUpdated: 0,
      rolesCreated: 0,
      protectedRoleRestored: false,
      settingsCreated: false,
    });
    expect(await snapshot()).toStrictEqual(before);
  });

  it.each([2, 4])('applies exactly once for %d concurrent runs on an empty database', async (n) => {
    const results = await Promise.all(Array.from({ length: n }, () => seedReferenceData()));
    expect(results.filter((result) => result.bootstrapped)).toHaveLength(1);
    expect(results.reduce((sum, result) => sum + result.rolesCreated, 0)).toBe(5);
    expect(results.reduce((sum, result) => sum + result.permissionsCreated, 0)).toBe(26);
    expect(results.filter((result) => result.settingsCreated)).toHaveLength(1);
    expect(await documentCounts(database.owner())).toStrictEqual(SEEDED);
    expect(await rolePermissions()).toStrictEqual(sorted(DEFAULT_MATRIX));
  });
});

describe('T-DB-05 existing data', () => {
  beforeEach(async () => {
    await seedReferenceData();
  });

  it('synchronizes a changed permission description without changing its ID', async () => {
    const before = await raw('permissions').findOne({ key: 'accounts.view' });
    await raw('permissions').updateOne({ key: 'accounts.view' }, { $set: { name: 'Changed' } });
    await expect(seedReferenceData()).resolves.toMatchObject({ permissionsUpdated: 1 });
    expect(await raw('permissions').findOne({ key: 'accounts.view' })).toStrictEqual(before);
  });

  it('preserves an edited ordinary role', async () => {
    await raw('roles').updateOne(
      { name: 'Bank Teller' },
      { $set: { name: 'Counter Staff', description: 'Edited', permissionIds: [] } },
    );
    const before = await raw('roles').findOne({ name: 'Counter Staff' });
    await expect(seedReferenceData()).resolves.toMatchObject({ rolesCreated: 0 });
    expect(await raw('roles').findOne({ name: 'Counter Staff' })).toStrictEqual(before);
    expect(await raw('roles').countDocuments({ name: 'Bank Teller' })).toBe(0);
  });

  it('does not recreate deleted ordinary roles', async () => {
    await raw('roles').deleteMany({ name: { $in: ['Auditor', 'Bank Manager'] } });
    await seedReferenceData();
    expect(await raw('roles').countDocuments()).toBe(3);
    await raw('roles').deleteMany({ systemKey: { $exists: false } });
    await expect(seedReferenceData()).resolves.toMatchObject({
      bootstrapped: false,
      rolesCreated: 0,
    });
    expect(await raw('roles').countDocuments()).toBe(1);
  });

  it('restores a protected role that lost permissions and its name', async () => {
    const protectedRole = await raw('roles').findOne(PROTECTED);
    await raw('roles').updateOne(
      PROTECTED,
      { $set: { name: 'Renamed', description: 'Damaged', permissionIds: [] } },
      { bypassDocumentValidation: true },
    );
    await expect(seedReferenceData()).resolves.toMatchObject({
      protectedRoleRestored: true,
      rolesCreated: 0,
    });
    expect(await rolePermissions()).toStrictEqual(sorted(DEFAULT_MATRIX));
    expect(await raw('roles').findOne(PROTECTED)).toMatchObject({
      _id: protectedRole?.['_id'],
      isSystemRole: true,
      version: 1,
    });
  });

  it('restores a protected role that lost its system mark', async () => {
    await raw('roles').updateOne(
      PROTECTED,
      { $set: { isSystemRole: false } },
      { bypassDocumentValidation: true },
    );
    await seedReferenceData();
    expect(await raw('roles').findOne(PROTECTED)).toMatchObject({ isSystemRole: true });
    // The administration guard must be writable on a repaired role.
    await expect(
      runInTransaction(odm.connection, (session) => takeAdministrationGuard(session)),
    ).resolves.toBeUndefined();
  });

  it('restores the protected mark together with missing permissions', async () => {
    await raw('roles').updateOne(
      PROTECTED,
      { $set: { isSystemRole: false, permissionIds: [] } },
      { bypassDocumentValidation: true },
    );
    await expect(seedReferenceData()).resolves.toMatchObject({ protectedRoleRestored: true });
    expect(await rolePermissions()).toStrictEqual(sorted(DEFAULT_MATRIX));
  });

  it('restores a protected role that lost its administration guard', async () => {
    await raw('roles').updateOne(
      PROTECTED,
      { $unset: { guardVersion: 1 } },
      { bypassDocumentValidation: true },
    );
    await seedReferenceData();
    expect(await raw('roles').findOne(PROTECTED)).toHaveProperty('guardVersion');
  });

  it('recreates a deleted protected role without recreating other roles', async () => {
    await raw('roles').deleteMany({ name: { $in: ['System Administrator', 'Auditor'] } });
    await expect(seedReferenceData()).resolves.toMatchObject({
      bootstrapped: false,
      rolesCreated: 1,
      protectedRoleRestored: true,
    });
    expect(await raw('roles').countDocuments()).toBe(4);
    expect((await rolePermissions())['System Administrator']).toHaveLength(26);
  });

  it.each(['System Administrator', 'SYSTEM ADMINISTRATOR'])(
    'fails without changes when an ordinary role is named "%s"',
    async (name) => {
      await raw('roles').deleteOne(PROTECTED);
      await raw('roles').insertOne(roleDocument({ name, permissionIds: [] }));
      await raw('permissions').updateOne({ key: 'roles.view' }, { $set: { name: 'Damaged' } });
      await raw('settings').deleteMany({});
      const before = await snapshot();

      await expect(seedReferenceData()).rejects.toMatchObject({
        name: 'SeedError',
        code: 'PROTECTED_ROLE_CONFLICT',
      });
      expect(await snapshot()).toStrictEqual(before);
    },
  );

  it('preserves an edited settings record', async () => {
    await raw('settings').updateOne({}, { $set: { bankName: 'Chosen Name' } });
    const before = await raw('settings').findOne();
    await expect(seedReferenceData()).resolves.toMatchObject({ settingsCreated: false });
    expect(await raw('settings').findOne()).toStrictEqual(before);
  });

  it('recreates a missing settings record', async () => {
    await raw('settings').deleteMany({});
    await expect(seedReferenceData()).resolves.toMatchObject({ settingsCreated: true });
    expect(await raw('settings').countDocuments()).toBe(1);
  });

  const inconsistent: readonly (readonly [string, () => Promise<unknown>])[] = [
    [
      'an ordinary role referencing a missing permission',
      () => raw('roles').updateOne({ name: 'Auditor' }, { $set: { permissionIds: [newId()] } }),
    ],
    [
      'an employee referencing a missing role',
      () => raw('employees').insertOne(employeeDocument({ roleId: newId() })),
    ],
    [
      'employees without any role',
      async () => {
        await raw('employees').insertOne(employeeDocument({ roleId: newId() }));
        await raw('roles').deleteMany({});
      },
    ],
  ];

  it.each(inconsistent)('fails without changes on %s', async (_label, damage) => {
    await damage();
    await raw('settings').deleteMany({});
    await raw('permissions').updateOne({ key: 'roles.view' }, { $set: { name: 'Damaged' } });
    const before = await snapshot();
    await expect(seedReferenceData()).rejects.toMatchObject({
      name: 'SeedError',
      code: 'INCONSISTENT_REFERENCE_DATA',
    });
    expect(await snapshot()).toStrictEqual(before);
  });

  it('accepts employees whose roles exist', async () => {
    const role = await RoleModel.findOne(PROTECTED).orFail();
    await raw('employees').insertOne(employeeDocument({ roleId: role._id }));
    await expect(seedReferenceData()).resolves.toMatchObject({ bootstrapped: false });
    expect(await raw('employees').countDocuments()).toBe(1);
  });
});

describe('T-DB-05 atomicity', () => {
  it('leaves nothing after a failure before the commit, then succeeds', async () => {
    let observed = 0;
    await expect(
      seedReferenceData({
        beforeCommit: async () => {
          observed += 1;
          // The writes exist inside the transaction but not outside it.
          expect(await raw('roles').countDocuments()).toBe(0);
          throw new Error('injected failure');
        },
      }),
    ).rejects.toThrow('injected failure');
    expect(observed).toBe(1);
    expect(await documentCounts(database.owner())).toStrictEqual(EMPTY);

    await expect(seedReferenceData()).resolves.toMatchObject({ bootstrapped: true });
    expect(await documentCounts(database.owner())).toStrictEqual(SEEDED);
  });

  it('rolls back a repair when a later step fails', async () => {
    await seedReferenceData();
    await raw('roles').deleteOne(PROTECTED);
    await raw('permissions').updateOne({ key: 'roles.view' }, { $set: { name: 'Damaged' } });
    const before = await snapshot();
    await expect(
      seedReferenceData({ beforeCommit: () => Promise.reject(new Error('injected failure')) }),
    ).rejects.toThrow('injected failure');
    expect(await snapshot()).toStrictEqual(before);
  });
});

describe('T-DB-05 seed target guard on the real server', () => {
  const config = () => testConfig('owner');

  it('accepts the test database with the owner user', async () => {
    await expect(assertSeedTarget('test', config(), odm.connection)).resolves.toBeUndefined();
  });

  const refusals: readonly (readonly [string, string | undefined, object, string])[] = [
    ['NODE_ENV unset', undefined, {}, 'NODE_ENV'],
    ['NODE_ENV production', 'production', {}, 'NODE_ENV'],
    ['NODE_ENV development against the test database', 'development', {}, 'database'],
    ['another database', 'test', { database: 'other_test' }, 'database'],
    ['another host', 'test', { host: 'localhost' }, 'not local'],
    ['another replica set', 'test', { replicaSet: 'rs1' }, 'replica set'],
    ['a port the server does not own', 'test', { port: 27_999 }, 'expected local replica set'],
  ];

  it.each(refusals)('refuses %s', async (_label, nodeEnv, change, reason) => {
    await expect(
      assertSeedTarget(nodeEnv, { ...config(), ...change }, odm.connection),
    ).rejects.toThrow(reason);
  });

  it('refuses the application user', async () => {
    const app = await openConnection(testConfig('app'));
    try {
      await expect(assertSeedTarget('test', testConfig('app'), app)).rejects.toThrow(
        'bankmanagerTestOwner',
      );
    } finally {
      await app.close();
    }
  });

  it('refuses a connection to another database', async () => {
    const other = odm.connection.useDb('admin', { useCache: false });
    await expect(assertSeedTarget('test', config(), other)).rejects.toThrow('expected database');
  });
});
