/**
 * API-34 to 39 on the real replica set: T-DOM-07, T-DOM-11 (roles), T-SEC-08 to 11
 * (role part), Q-05, the escalation matrix of T-SEC-10 for roles, and audit content.
 */
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import type { PermissionKey } from '../../modules/roles/permission-catalog.js';
import { errorOf } from '../support/auth-requests.js';
import { type AuthApp, authData, startAuthApp } from './support/auth.js';
import { administrationTools, ALL_KEYS, SECRET_FIELDS } from './support/administration.js';
import { newId } from './support/fixtures.js';
import { useTestDatabase } from './support/harness.js';

const data = authData(useTestDatabase());
let app: AuthApp;
const admin = administrationTools(data, () => app);

beforeAll(async () => {
  app = await startAuthApp();
});

afterAll(() => {
  app.close();
});

beforeEach(async () => {
  await data.reset();
  app.clock.reset();
});

const ROLE_ADMIN: readonly PermissionKey[] = [
  'roles.view',
  'roles.create',
  'roles.update',
  'roles.delete',
  'customers.view',
  'accounts.view',
];

interface RoleBody {
  id: string;
  name: string;
  description: string;
  permissionKeys: string[];
  isSystemRole: boolean;
  assignedEmployeeCount: number;
  allowedActions: string[];
}

const dataOf = (response: { body: unknown }) => (response.body as { data: unknown }).data;

describe('T-DOM-07 role lifecycle', () => {
  it('creates, reads, edits, and deletes a custom role, auditing each change', async () => {
    await admin.protectedRole();
    const actor = await admin.actorWith(ROLE_ADMIN);

    const created = await admin.call('post', '/roles', actor.token, {
      name: '  Branch Viewer ',
      description: 'Reads customers.',
      permissionKeys: ['accounts.view', 'customers.view'],
    });
    expect(created.status).toBe(201);
    const role = dataOf(created) as RoleBody;
    expect(role).toMatchObject({
      name: 'Branch Viewer',
      description: 'Reads customers.',
      // Catalog order, whatever the request order.
      permissionKeys: ['customers.view', 'accounts.view'],
      isSystemRole: false,
      assignedEmployeeCount: 0,
      allowedActions: ['update', 'delete'],
    });
    expect(JSON.stringify(created.body)).not.toMatch(SECRET_FIELDS);

    const read = await admin.call('get', `/roles/${role.id}`, actor.token);
    expect(dataOf(read) as RoleBody).toStrictEqual(role);

    const edited = await admin.call('patch', `/roles/${role.id}`, actor.token, {
      name: 'Branch Reader',
      permissionKeys: ['customers.view'],
    });
    expect(edited.status).toBe(200);
    expect(dataOf(edited) as RoleBody).toMatchObject({
      name: 'Branch Reader',
      permissionKeys: ['customers.view'],
    });

    const removed = await admin.call('delete', `/roles/${role.id}`, actor.token);
    expect(removed.status).toBe(200);
    expect(removed.body).toStrictEqual({ success: true, data: {} });
    await expect(admin.code('get', `/roles/${role.id}`, actor.token)).resolves.toBe(
      'ROLE_NOT_FOUND',
    );

    const audits = await data.raw('auditLogs').find({ entityType: 'Role' }).toArray();
    expect(audits.map(({ action }) => String(action))).toStrictEqual([
      'role.created',
      'role.updated',
      'role.deleted',
    ]);
    expect(audits.every(({ employeeId }) => String(employeeId) === actor.id)).toBe(true);
    expect(audits[1]?.['changes']).toStrictEqual({
      name: { from: 'Branch Viewer', to: 'Branch Reader' },
      permissionKeys: { from: 'customers.view,accounts.view', to: 'customers.view' },
    });
    expect(audits[2]?.['changes']).toStrictEqual({ name: { to: 'Branch Reader' } });
  });

  it('writes and audits nothing for an unchanged edit', async () => {
    await admin.protectedRole();
    const actor = await admin.actorWith(ROLE_ADMIN);
    const role = await data.role(['customers.view']);
    const before = await data.raw('roles').findOne({ _id: role._id });

    const response = await admin.call('patch', `/roles/${role._id.toString()}`, actor.token, {
      name: role.name,
      permissionKeys: ['customers.view'],
    });

    expect(response.status).toBe(200);
    await expect(data.raw('roles').findOne({ _id: role._id })).resolves.toStrictEqual(before);
    await expect(data.audits('role.updated')).resolves.toHaveLength(0);
  });

  it.each([
    ['no permission (Q-05)', { name: 'Empty Role', permissionKeys: [] }],
    ['an unknown key', { name: 'Odd Role', permissionKeys: ['customers.erase'] }],
    ['a repeated key', { name: 'Twice', permissionKeys: ['customers.view', 'customers.view'] }],
    ['a one-letter name', { name: 'A', permissionKeys: ['customers.view'] }],
    ['an unknown field', { name: 'Extra', permissionKeys: ['customers.view'], isSystemRole: true }],
    ['an operator', { name: { $gt: '' }, permissionKeys: ['customers.view'] }],
  ])('refuses a role with %s', async (_label, body) => {
    await admin.protectedRole();
    const actor = await admin.actorWith(ROLE_ADMIN);

    await expect(admin.code('post', '/roles', actor.token, body)).resolves.toBe('VALIDATION_ERROR');
    await expect(data.raw('roles').countDocuments()).resolves.toBe(2);
  });

  it('refuses to empty an existing role (Q-05)', async () => {
    await admin.protectedRole();
    const actor = await admin.actorWith(ROLE_ADMIN);
    const role = await data.role(['customers.view']);

    await expect(
      admin.code('patch', `/roles/${role._id.toString()}`, actor.token, { permissionKeys: [] }),
    ).resolves.toBe('VALIDATION_ERROR');
  });

  it('refuses a duplicate name regardless of letter case', async () => {
    await admin.protectedRole();
    const actor = await admin.actorWith(ROLE_ADMIN);
    const other = await data.role(['customers.view']);
    const body = { name: other.name.toUpperCase(), permissionKeys: ['customers.view'] };

    await expect(admin.code('post', '/roles', actor.token, body)).resolves.toBe(
      'DUPLICATE_ROLE_NAME',
    );
    const mine = await data.role(['accounts.view']);
    await expect(
      admin.code('patch', `/roles/${mine._id.toString()}`, actor.token, { name: other.name }),
    ).resolves.toBe('DUPLICATE_ROLE_NAME');
    await expect(data.raw('auditLogs').countDocuments({ entityType: 'Role' })).resolves.toBe(0);
  });

  it('refuses to delete an assigned role (ROLE_IN_USE)', async () => {
    await admin.protectedRole();
    const actor = await admin.actorWith(ROLE_ADMIN);
    const role = await data.role(['customers.view']);
    await data.employee(app, { roleId: role._id });

    await expect(admin.code('delete', `/roles/${role._id.toString()}`, actor.token)).resolves.toBe(
      'ROLE_IN_USE',
    );
    await expect(data.raw('roles').countDocuments({ _id: role._id })).resolves.toBe(1);
  });
});

describe('T-SEC-10 and T-SEC-11: roles', () => {
  it('refuses to create a role with a key the actor lacks', async () => {
    await admin.protectedRole();
    const actor = await admin.actorWith(ROLE_ADMIN);
    const body = { name: 'Escalated', permissionKeys: ['customers.view', 'settings.manage'] };

    await expect(admin.code('post', '/roles', actor.token, body)).resolves.toBe(
      'PRIVILEGE_ESCALATION_DENIED',
    );
  });

  it('refuses to add a key the actor lacks, or to edit a role above the actor', async () => {
    await admin.protectedRole();
    const actor = await admin.actorWith(ROLE_ADMIN);
    const mine = await data.role(['customers.view']);
    const above = await data.role(['customers.view', 'transactions.transfer']);

    await expect(
      admin.code('patch', `/roles/${mine._id.toString()}`, actor.token, {
        permissionKeys: ['customers.view', 'transactions.transfer'],
      }),
    ).resolves.toBe('PRIVILEGE_ESCALATION_DENIED');
    // Even removing the extra key needs authority over the role as it stands.
    await expect(
      admin.code('patch', `/roles/${above._id.toString()}`, actor.token, {
        permissionKeys: ['customers.view'],
      }),
    ).resolves.toBe('PRIVILEGE_ESCALATION_DENIED');
    await expect(admin.code('delete', `/roles/${above._id.toString()}`, actor.token)).resolves.toBe(
      'PRIVILEGE_ESCALATION_DENIED',
    );
    await expect(data.raw('auditLogs').countDocuments({ entityType: 'Role' })).resolves.toBe(0);
  });

  it('protects the System Administrator role from every holder (PROTECTED_ROLE)', async () => {
    const protectedRole = await admin.protectedRole();
    const actor = await admin.actor(protectedRole._id);
    const path = `/roles/${protectedRole._id.toString()}`;

    await expect(admin.code('patch', path, actor.token, { name: 'Renamed' })).resolves.toBe(
      'PROTECTED_ROLE',
    );
    await expect(
      admin.code('patch', path, actor.token, { permissionKeys: ['customers.view'] }),
    ).resolves.toBe('PROTECTED_ROLE');
    await expect(admin.code('delete', path, actor.token)).resolves.toBe('PROTECTED_ROLE');

    const read = await admin.call('get', path, actor.token);
    expect(dataOf(read) as RoleBody).toMatchObject({
      isSystemRole: true,
      permissionKeys: [...ALL_KEYS],
      allowedActions: [],
    });
  });

  it('lets peers with equal permissions administer the same role (OI-26)', async () => {
    await admin.protectedRole();
    const actor = await admin.actorWith(ROLE_ADMIN);
    const peer = await data.role(ROLE_ADMIN);

    await expect(
      admin.code('patch', `/roles/${peer._id.toString()}`, actor.token, { description: 'Peer' }),
    ).resolves.toBe('OK');
  });

  it('applies a permission change on the next request (OI-20, BR-RBAC-02)', async () => {
    await admin.protectedRole();
    const actor = await admin.actorWith(ROLE_ADMIN);
    const other = await admin.actorWith(['roles.view']);
    await expect(admin.code('get', '/roles', other.token)).resolves.toBe('OK');

    await expect(
      admin.code('patch', `/roles/${other.role._id.toString()}`, actor.token, {
        permissionKeys: ['customers.view'],
      }),
    ).resolves.toBe('OK');

    await expect(admin.code('get', '/roles', other.token)).resolves.toBe('FORBIDDEN');
  });

  it.each<[string, string, string, readonly PermissionKey[]]>([
    ['list', 'get', '/roles', ['customers.view']],
    ['catalog', 'get', '/roles/permissions', ['employees.assignRole']],
    ['detail', 'get', '/roles/ID', ['employees.assignRole']],
    ['create', 'post', '/roles', ['roles.view']],
    ['edit', 'patch', '/roles/ID', ['roles.view', 'roles.create']],
    ['delete', 'delete', '/roles/ID', ['roles.view', 'roles.update']],
  ])('T-SEC-09 refuses %s without its key (FORBIDDEN)', async (_label, method, path, keys) => {
    await admin.protectedRole();
    const actor = await admin.actorWith(keys);
    const target = await data.role(['customers.view']);
    const body = method === 'get' || method === 'delete' ? undefined : { name: 'Any Name' };

    await expect(
      admin.code(method as 'get', path.replace('ID', target._id.toString()), actor.token, body),
    ).resolves.toBe('FORBIDDEN');
  });

  it('answers 401 without a token', async () => {
    const response = await app.client.get('/roles');
    expect(response.status).toBe(401);
  });
});

describe('API-34 to 36 reads', () => {
  it('assignable mode lists only roles within the actor, with three fields (BR-RBAC-07)', async () => {
    const protectedRole = await admin.protectedRole();
    const actor = await admin.actorWith(['employees.assignRole', 'customers.view']);
    const within = await data.role(['customers.view']);
    await data.role(['customers.view', 'accounts.view']);

    const response = await admin.call('get', '/roles?assignable=true', actor.token);

    expect(response.status).toBe(200);
    expect(response.body).not.toHaveProperty('pagination');
    const items = dataOf(response) as Record<string, unknown>[];
    expect(items.map(({ id }) => String(id)).sort()).toStrictEqual(
      [actor.role._id.toString(), within._id.toString()].sort(),
    );
    expect(items.every((item) => Object.keys(item).sort().join() === 'description,id,name')).toBe(
      true,
    );
    expect(items.map(({ id }) => id)).not.toContain(protectedRole._id.toString());

    const holder = await admin.actor(protectedRole._id);
    const all = dataOf(await admin.call('get', '/roles?assignable=true', holder.token)) as {
      id: string;
    }[];
    expect(all.map(({ id }) => id)).toContain(protectedRole._id.toString());
  });

  it('assignable mode needs employees.assignRole and takes no other parameter', async () => {
    await admin.protectedRole();
    const viewer = await admin.actorWith(['roles.view']);
    const assigner = await admin.actorWith(['employees.assignRole']);

    await expect(admin.code('get', '/roles?assignable=true', viewer.token)).resolves.toBe(
      'FORBIDDEN',
    );
    await expect(admin.code('get', '/roles?assignable=true&page=2', assigner.token)).resolves.toBe(
      'VALIDATION_ERROR',
    );
    await expect(admin.code('get', '/roles?assignable=false', assigner.token)).resolves.toBe(
      'VALIDATION_ERROR',
    );
  });

  it('returns the 26-key catalog', async () => {
    await admin.protectedRole();
    const actor = await admin.actorWith(['roles.view']);

    const catalog = dataOf(await admin.call('get', '/roles/permissions', actor.token)) as {
      key: string;
    }[];

    expect(catalog.map(({ key }) => key)).toStrictEqual([...ALL_KEYS]);
  });

  it('T-DOM-11 pages, searches, and sorts deterministically', async () => {
    await admin.protectedRole();
    const actor = await admin.actorWith(['roles.view']);
    for (const name of ['alpha team', 'Alpha Desk', 'Beta (a.*)']) {
      await data
        .raw('roles')
        .updateOne({ _id: (await data.role(['customers.view']))._id }, { $set: { name } });
    }

    const first = await admin.call('get', '/roles?search=alpha&pageSize=1&sort=name', actor.token);
    expect(first.body).toMatchObject({
      data: [{ name: 'Alpha Desk' }],
      pagination: { page: 1, pageSize: 1, totalItems: 2, totalPages: 2 },
    });
    const second = await admin.call(
      'get',
      '/roles?search=alpha&pageSize=1&page=2&sort=name',
      actor.token,
    );
    expect((dataOf(second) as RoleBody[]).map(({ name }) => name)).toStrictEqual(['alpha team']);

    // Regular-expression characters match themselves only.
    const literal = await admin.call('get', '/roles?search=(a.*)', actor.token);
    expect((dataOf(literal) as RoleBody[]).map(({ name }) => name)).toStrictEqual(['Beta (a.*)']);
    await expect(admin.code('get', '/roles?search=.*&sort=$where', actor.token)).resolves.toBe(
      'VALIDATION_ERROR',
    );
    await expect(admin.code('get', '/roles?pageSize=101', actor.token)).resolves.toBe(
      'VALIDATION_ERROR',
    );
  });

  it('counts assigned employees and hides delete for an assigned role', async () => {
    await admin.protectedRole();
    const actor = await admin.actorWith(ROLE_ADMIN);
    const role = await data.role(['customers.view']);
    await data.employee(app, { roleId: role._id });

    const read = dataOf(
      await admin.call('get', `/roles/${role._id.toString()}`, actor.token),
    ) as RoleBody;

    expect(read).toMatchObject({ assignedEmployeeCount: 1, allowedActions: ['update'] });
  });

  it('answers ROLE_NOT_FOUND for an unknown role and VALIDATION_ERROR for a malformed ID', async () => {
    await admin.protectedRole();
    const actor = await admin.actorWith(ROLE_ADMIN);

    await expect(admin.code('get', `/roles/${newId().toString()}`, actor.token)).resolves.toBe(
      'ROLE_NOT_FOUND',
    );
    await expect(admin.code('delete', `/roles/${newId().toString()}`, actor.token)).resolves.toBe(
      'ROLE_NOT_FOUND',
    );
    const malformed = await admin.call('get', '/roles/not-an-id', actor.token);
    expect(errorOf(malformed).code).toBe('VALIDATION_ERROR');
  });
});
