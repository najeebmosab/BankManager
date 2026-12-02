/**
 * The development administrator seed on the real replica set, run with the application
 * database user, whose role has the development definition (S4-14, C7). Everything
 * happens on the test database.
 */
import { spawnSync } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import type { Connection } from 'mongoose';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { instanceLayout } from '../../../scripts/db/lib/layout.js';
import { adminClient } from '../../../scripts/db/lib/mongo.js';
import { ownerRole } from '../../../scripts/db/lib/roles.js';
import { REPOSITORY_ROOT } from '../../config/local-files.js';
import { SYNTHETIC_INDEX_HEADER } from '../../modules/auth/blocklist.js';
import { createPasswordService } from '../../modules/auth/password.service.js';
import {
  type AdministratorSeedOptions,
  seedDevelopmentAdministrator,
} from '../../seeds/administrator.js';
import { assertAdministratorSeedTarget } from '../../seeds/seed-guard.js';
import { odm } from '../../shared/odm.js';
import {
  auditDocument,
  employeeDocument,
  protectedRoleDocument,
  roleDocument,
  settingsDocument,
} from './support/fixtures.js';
import {
  documentCounts,
  openConnection,
  rawCollection,
  testConfig,
  useTestDatabase,
} from './support/harness.js';
import { assertSafeTestDatabase } from './support/safety.js';

const database = useTestDatabase();

const raw = (name: string) => rawCollection(database.owner(), name);
const PROTECTED = { systemKey: 'SYSTEM_ADMINISTRATOR' } as const;
const EMAIL = 'seed.admin@example.test';
const PASSWORD = `Synthetic ${randomBytes(18).toString('base64url')}`;
const NOW = new Date('2026-02-01T08:00:00.000Z');

function options(changes: Partial<AdministratorSeedOptions> = {}): AdministratorSeedOptions {
  return {
    nodeEnv: 'test',
    config: testConfig('app'),
    credentials: { email: EMAIL, password: PASSWORD },
    bcryptCost: 4,
    blocklist: { mode: 'rules-only' },
    now: () => NOW,
    ...changes,
  };
}

const seed = (changes: Partial<AdministratorSeedOptions> = {}) =>
  seedDevelopmentAdministrator(options(changes));

async function snapshot() {
  const read = (name: string) =>
    raw(name)
      .find({}, { sort: { _id: 1 } })
      .toArray();
  return {
    roles: await read('roles'),
    employees: await read('employees'),
    auditLogs: await read('auditLogs'),
    settings: await read('settings'),
  };
}

beforeEach(async () => {
  await database.clean();
  await raw('roles').insertOne(protectedRoleDocument());
  await raw('roles').insertOne(roleDocument({ name: 'Ordinary Role' }));
  await raw('settings').insertOne(settingsDocument({ bankName: 'Synthetic Harbor Bank' }));
});

/** The refusal changes nothing, and its message repeats neither credential. */
async function expectRefusal(attempt: () => Promise<unknown>, expected: object): Promise<void> {
  const before = await snapshot();
  const error = await attempt().then(
    () => undefined,
    (failure: unknown) => failure,
  );
  expect(error).toMatchObject(expected);
  expect(String(error).toLowerCase()).not.toContain(EMAIL);
  expect(String(error)).not.toContain(PASSWORD);
  expect(await snapshot()).toStrictEqual(before);
}

describe('T-SEC-25 and T-SEC-26 creating the administrator', () => {
  it('creates one activated holder of the protected role with the fixed profile', async () => {
    await expect(seed({ requestId: 'seed-test-1' })).resolves.toStrictEqual({
      outcome: 'created',
    });

    const role = await raw('roles').findOne(PROTECTED);
    expect(role).toMatchObject({ version: 1, guardVersion: 1 });
    const [employee, ...others] = await raw('employees').find().toArray();
    expect(others).toStrictEqual([]);
    expect(employee).toMatchObject({
      firstName: 'Development',
      lastName: 'Administrator',
      email: EMAIL,
      phone: '+972500000000',
      roleId: role?.['_id'],
      status: 'active',
      activatedAt: NOW,
      passwordChangedAt: NOW,
      lastLoginAt: null,
      version: 0,
    });
    expect(employee?.['employeeNumber']).toMatch(/^EMP-[0-9A-HJKMNP-TV-Z]{8}$/);
    expect(employee).not.toHaveProperty('credentialToken');

    const passwords = await createPasswordService({ cost: 4, nodeEnv: 'test' });
    const hash = String(employee?.['passwordHash']);
    expect(hash.startsWith('$2b$04$')).toBe(true);
    await expect(passwords.verify(PASSWORD, hash)).resolves.toBe(true);
    await expect(passwords.verify(`${PASSWORD}x`, hash)).resolves.toBe(false);

    const [entry, ...more] = await raw('auditLogs').find().toArray();
    expect(more).toStrictEqual([]);
    expect(entry).toMatchObject({
      employeeId: null,
      action: 'employee.created',
      entityType: 'Employee',
      entityId: employee?._id,
      requestId: 'seed-test-1',
    });
    expect(entry?.['changes']).toStrictEqual({
      firstName: { to: 'Development' },
      lastName: { to: 'Administrator' },
      status: { to: 'active' },
      roleId: { to: String(role?.['_id']) },
      email: '[REDACTED]',
      phone: '[REDACTED]',
    });
    const text = JSON.stringify(entry);
    for (const secret of [EMAIL, PASSWORD, hash, '+972500000000']) {
      expect(text).not.toContain(secret);
    }
  });

  it('creates its own request identifier when none is given', async () => {
    await seed();
    expect((await raw('auditLogs').findOne())?.['requestId']).toMatch(/^seed-[0-9a-f-]{36}$/);
  });

  it.each([
    ['the same credentials', PASSWORD],
    ['another password', `Another ${randomBytes(18).toString('base64url')}`],
  ])('changes nothing when repeated with %s', async (_label, password) => {
    await seed();
    const before = await snapshot();
    await expect(seed({ credentials: { email: EMAIL, password } })).resolves.toStrictEqual({
      outcome: 'unchanged',
    });
    expect(await snapshot()).toStrictEqual(before);
  });

  it('does not reactivate or change an existing inactive administrator', async () => {
    await seed();
    await raw('employees').updateOne({}, { $set: { status: 'inactive', firstName: 'Edited' } });
    const before = await snapshot();
    await expect(seed()).resolves.toStrictEqual({ outcome: 'unchanged' });
    expect(await snapshot()).toStrictEqual(before);
  });

  it.each([2, 4])('creates exactly one for %d concurrent runs of one email', async (runs) => {
    const results = await Promise.all(Array.from({ length: runs }, () => seed()));
    expect(results.filter((result) => result.outcome === 'created')).toHaveLength(1);
    expect(results.filter((result) => result.outcome === 'unchanged')).toHaveLength(runs - 1);
    expect(await documentCounts(database.owner())).toMatchObject({ employees: 1, auditLogs: 1 });
  });

  it('creates exactly one holder for concurrent runs of different emails', async () => {
    const results = await Promise.allSettled(
      ['first', 'second', 'third'].map((name) =>
        seed({ credentials: { email: `${name}@example.test`, password: PASSWORD } }),
      ),
    );
    expect(results.filter((result) => result.status === 'fulfilled')).toHaveLength(1);
    for (const result of results) {
      if (result.status === 'rejected') {
        expect(result.reason).toMatchObject({ code: 'ADMINISTRATOR_EXISTS' });
      }
    }
    expect(await documentCounts(database.owner())).toMatchObject({ employees: 1, auditLogs: 1 });
  });

  it('leaves nothing after a failure before the commit', async () => {
    await expectRefusal(
      () => seed({ beforeCommit: () => Promise.reject(new Error('injected failure')) }),
      { message: 'injected failure' },
    );
  });

  it('creates no employee when the audit entry cannot be written (BR-AUD-01)', async () => {
    await expectRefusal(() => seed({ requestId: 'not valid!' }), { name: 'AuditWriteError' });
    expect(await raw('employees').countDocuments()).toBe(0);
  });
});

describe('T-SEC-25 refusals on the real server', () => {
  it.each(['active', 'inactive'] as const)(
    'refuses a second holder while another %s one exists (D3)',
    async (status) => {
      const role = await raw('roles').findOne(PROTECTED);
      await raw('employees').insertOne(employeeDocument({ roleId: role?._id, status }));
      await expectRefusal(() => seed(), {
        name: 'AdministratorSeedError',
        code: 'ADMINISTRATOR_EXISTS',
      });
    },
  );

  it('refuses an email that belongs to another role', async () => {
    const role = await raw('roles').findOne({ name: 'Ordinary Role' });
    await raw('employees').insertOne(employeeDocument({ roleId: role?._id, email: EMAIL }));
    await expectRefusal(() => seed(), { code: 'EMAIL_CONFLICT' });
  });

  it.each(['roles', 'settings'])('refuses when the %s data is missing', async (name) => {
    await raw(name).deleteMany({});
    await expectRefusal(() => seed(), { code: 'REFERENCE_DATA_MISSING' });
  });

  it.each([
    ['a short password', 'too short', 'too_short'],
    ['the configured bank name', 'Synthetic Harbor Bank 2026!', 'context_words'],
    ['the email address', 'seed.admin seed.admin', 'context_words'],
    ['a repetition', 'abababababababab', 'repetition'],
    ['more than 72 bytes', 'x1'.repeat(40), 'too_long'],
  ])('applies the password policy to %s', async (_label, password, reason) => {
    await expectRefusal(() => seed({ credentials: { email: EMAIL, password } }), {
      code: 'PASSWORD_REFUSED',
      message: expect.stringContaining(reason) as unknown,
    });
  });

  it('consults the configured synthetic index, and fails closed without it', async () => {
    const folder = mkdtempSync(path.join(tmpdir(), 'bankmanager-seed-'));
    const indexPath = path.join(folder, 'index.txt');
    try {
      writeFileSync(indexPath, `${SYNTHETIC_INDEX_HEADER}\n${PASSWORD}\n`);
      await expectRefusal(() => seed({ blocklist: { mode: 'index', indexPath } }), {
        code: 'PASSWORD_REFUSED',
      });
      await expectRefusal(
        () => seed({ blocklist: { mode: 'index', indexPath: `${indexPath}.absent` } }),
        { name: 'AdministratorSeedError', code: 'BLOCKLIST_UNAVAILABLE' },
      );
    } finally {
      rmSync(folder, { recursive: true, force: true });
    }
  });

  it('refuses a low cost outside the test mode rules', async () => {
    await expectRefusal(() => seed({ bcryptCost: 3 }), {
      message: expect.stringContaining('bcrypt cost') as unknown,
    });
  });

  it.each<[string, Partial<AdministratorSeedOptions>]>([
    ['NODE_ENV unset', { nodeEnv: undefined }],
    ['NODE_ENV production', { nodeEnv: 'production' }],
    ['NODE_ENV development against the test database', { nodeEnv: 'development' }],
  ])('refuses %s', async (_label, changes) => {
    await expectRefusal(() => seed(changes), { name: 'SeedTargetError' });
  });

  it('refuses a port that the server does not own', async () => {
    await expectRefusal(() => seed({ config: { ...testConfig('app'), port: 27_999 } }), {
      name: 'SeedTargetError',
    });
  });

  it('refuses the maintenance user, who does not hold the application role', async () => {
    const owner = await openConnection(testConfig('owner'));
    try {
      await expect(
        assertAdministratorSeedTarget('test', testConfig('owner'), owner),
      ).rejects.toThrow('does not hold the bankmanagerApp role');
    } finally {
      await owner.close();
    }
  });
});

describe('C7 the development maintenance role, defined on the test database', () => {
  const suffix = randomBytes(6).toString('hex');
  const roleName = `developmentMaintenanceProbe_${suffix}`;
  const username = `development_maintenance_probe_${suffix}`;
  const password = randomBytes(32).toString('base64url');
  const admin = () => adminClient(instanceLayout(process.env, 'test'));
  let connection: Connection | undefined;

  const probe = () => {
    if (connection === undefined) throw new Error('The probe connection is not open.');
    return connection;
  };
  const probeConfig = () => ({ ...testConfig('owner'), username, password });

  beforeAll(async () => {
    await assertSafeTestDatabase(database.owner(), testConfig('owner'));
    const { database: name } = testConfig('owner');
    const client = admin();
    try {
      await client.connect();
      // The development definition, with only the database name replaced.
      const definition = ownerRole('development');
      await client.db(name).command({
        createRole: roleName,
        privileges: definition.privileges.map(({ resource, actions }) => ({
          resource: { db: name, collection: resource.collection },
          actions,
        })),
        roles: definition.roles,
      });
      await client.db(name).command({
        createUser: username,
        pwd: password,
        roles: [{ role: roleName, db: name }],
      });
    } finally {
      await client.close();
    }
    connection = await openConnection(probeConfig());
  });

  afterAll(async () => {
    await connection?.close();
    const client = admin();
    try {
      await client.connect();
      const db = client.db(testConfig('owner').database);
      await db.command({ dropUser: username }).catch(() => undefined);
      await db.command({ dropRole: roleName }).catch(() => undefined);
    } finally {
      await client.close();
    }
  });

  it.each<[string, () => object]>([
    ['employees', () => employeeDocument()],
    ['auditLogs', () => auditDocument()],
  ])('cannot write %s, so the seed cannot run as that user', async (name, document) => {
    await expect(rawCollection(probe(), name).insertOne({ ...document() })).rejects.toMatchObject({
      code: 13,
    });
    expect(await raw(name).countDocuments()).toBe(0);
  });

  it('is refused by the administrator seed guard', async () => {
    await expect(assertAdministratorSeedTarget('test', probeConfig(), probe())).rejects.toThrow(
      'does not hold the bankmanagerApp role',
    );
  });

  it('leaves the application role able to seed', async () => {
    await expect(
      assertAdministratorSeedTarget('test', testConfig('app'), odm.connection),
    ).resolves.toBeUndefined();
    await expect(seed()).resolves.toStrictEqual({ outcome: 'created' });
  });
});

describe('T-SEC-25 the seed command', () => {
  /** The real entry point in a child process, against the test instance only. */
  function command(variables: Record<string, string>) {
    const env: NodeJS.ProcessEnv = {
      ...process.env,
      NODE_ENV: 'test',
      BCRYPT_COST: '4',
      PASSWORD_BLOCKLIST_MODE: 'rules-only',
    };
    delete env['SEED_ADMIN_EMAIL'];
    delete env['SEED_ADMIN_PASSWORD'];
    delete env['PASSWORD_BLOCKLIST_PATH'];
    const result = spawnSync(
      process.execPath,
      ['--import', 'tsx', 'scripts/db/cli.ts', 'seed-admin', 'test'],
      {
        cwd: path.join(REPOSITORY_ROOT, 'server'),
        env: { ...env, ...variables },
        encoding: 'utf8',
        timeout: 25_000,
        windowsHide: true,
      },
    );
    return { status: result.status, output: `${result.stdout}\n${result.stderr}` };
  }

  const variables = { SEED_ADMIN_EMAIL: EMAIL, SEED_ADMIN_PASSWORD: PASSWORD };

  function expectSilentAboutCredentials(output: string) {
    expect(output.toLowerCase()).not.toContain(EMAIL);
    expect(output).not.toContain(PASSWORD);
    expect(output).not.toContain('$2b$');
    expect(output).not.toContain(testConfig('app').password);
  }

  it('creates once, then reports no change, printing no credential', async () => {
    const first = command(variables);
    expect(first.status).toBe(0);
    expect(first.output).toContain('administrator created');
    const second = command(variables);
    expect(second.status).toBe(0);
    expect(second.output).toContain('already exists; nothing was changed');
    expectSilentAboutCredentials(first.output + second.output);
    expect(await documentCounts(database.owner())).toMatchObject({ employees: 1, auditLogs: 1 });
  });

  it.each<[string, Record<string, string>, string]>([
    ['without the variables', {}, 'There is no default'],
    [
      'with a refused password',
      { SEED_ADMIN_EMAIL: EMAIL, SEED_ADMIN_PASSWORD: 'short-secret' },
      'too_short',
    ],
    ['in production', { ...variables, NODE_ENV: 'production' }, 'refuses to run'],
    ['with a mismatched mode', { ...variables, NODE_ENV: 'development' }, 'requires NODE_ENV=test'],
  ])('fails %s', async (_label, changes, expected) => {
    const result = command(changes);
    expect(result.status).toBe(1);
    expect(result.output).toContain(expected);
    expect(result.output).not.toContain('short-secret');
    expectSilentAboutCredentials(result.output);
    expect(await documentCounts(database.owner())).toMatchObject({ employees: 0, auditLogs: 0 });
  });
});
