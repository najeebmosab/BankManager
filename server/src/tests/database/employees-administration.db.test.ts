/**
 * API-28 to 33 on the real replica set: T-DOM-05, 06, 11 (employees), T-SEC-02, 09, 10,
 * 11, 19 (administrator issue), 24, 27, and audit content. OI-26, Q-03 decided.
 */
import { randomBytes } from 'node:crypto';
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import type { PermissionKey } from '../../modules/roles/permission-catalog.js';
import { CSRF_HEADERS, errorOf } from '../support/auth-requests.js';
import { type AuthApp, authData, startAuthApp } from './support/auth.js';
import { administrationTools, ALL_KEYS, SECRET_FIELDS } from './support/administration.js';
import { newId, type ObjectId } from './support/fixtures.js';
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
  app.sentMail.length = 0;
});

const MANAGER: readonly PermissionKey[] = [
  'employees.view',
  'employees.create',
  'employees.update',
  'employees.manageStatus',
  'employees.assignRole',
  'customers.view',
  'accounts.view',
];

interface EmployeeBody {
  id: string;
  employeeNumber: string;
  email: string;
  firstName: string;
  lastName: string;
  phone: string;
  role: { id: string; name: string };
  status: string;
  activationPending: boolean;
  allowedActions: string[];
}

const dataOf = (response: { body: unknown }) => (response.body as { data: unknown }).data;
const stored = (id: ObjectId) => data.raw('employees').findOne({ _id: id });

function newEmployee(roleId: ObjectId, overrides: Record<string, unknown> = {}) {
  return {
    firstName: 'Synthetic',
    lastName: 'Hire',
    email: `hire-${randomBytes(4).toString('hex')}@example.test`,
    phone: '+972500000002',
    roleId: roleId.toString(),
    ...overrides,
  };
}

/** Waits for work that continues after a response, such as the activation mail. */
const settled = () => app.auth.tasks.settle();

describe('T-DOM-05 employee creation and T-SEC-19 activation', () => {
  it('creates a pending employee, mails the link after commit, and activates', async () => {
    await admin.protectedRole();
    const actor = await admin.actorWith(MANAGER);
    const role = await data.role(['customers.view']);
    const body = newEmployee(role._id, { email: '  New.Hire@Example.TEST ' });

    const response = await admin.call('post', '/employees', actor.token, body);

    expect(response.status).toBe(201);
    const created = dataOf(response) as EmployeeBody;
    expect(created).toMatchObject({
      email: 'new.hire@example.test',
      role: { id: role._id.toString(), name: role.name },
      status: 'active',
      activationPending: true,
      allowedActions: ['update', 'changeStatus', 'assignRole'],
    });
    expect(created.employeeNumber).toMatch(/^EMP-[0-9A-HJKMNP-TV-Z]{8}$/);
    expect(JSON.stringify(response.body)).not.toMatch(SECRET_FIELDS);

    await settled();
    expect(app.sentMail).toHaveLength(1);
    const [mail] = app.sentMail;
    expect(mail).toMatchObject({ purpose: 'activation', to: 'new.hire@example.test' });
    const record = await data.raw('employees').findOne({ email: 'new.hire@example.test' });
    expect(record).toMatchObject({ passwordHash: null, activatedAt: null, version: 0 });
    expect(record?.['credentialToken']).toMatchObject({ purpose: 'activation' });
    const token = record?.['credentialToken'] as { issuedBy: unknown } | undefined;
    expect(String(token?.issuedBy)).toBe(actor.id);
    // Only the hash is stored.
    expect(JSON.stringify(record)).not.toContain(mail?.token ?? 'missing');

    const [audit] = await data.audits('employee.created');
    expect(audit).toMatchObject({
      changes: {
        firstName: { to: 'Synthetic' },
        lastName: { to: 'Hire' },
        status: { to: 'active' },
        roleId: { to: role._id.toString() },
        email: '[REDACTED]',
        phone: '[REDACTED]',
      },
    });
    expect(String(audit?.['employeeId'])).toBe(actor.id);

    // The employee activates through the outbox link and signs in with the assigned role.
    const password = `Synthetic activation ${randomBytes(12).toString('base64url')}`;
    const activated = await request(app.server)
      .post('/api/v1/auth/reset-password')
      .set(CSRF_HEADERS)
      .send({ token: mail?.token, newPassword: password });
    expect(activated.status).toBe(200);
    const signIn = await app.client.login({ email: 'new.hire@example.test', password });
    expect(signIn.status).toBe(200);
    expect(signIn.body).toMatchObject({ data: { user: { permissions: ['customers.view'] } } });
  });

  it('refuses a duplicate email without mailing anything', async () => {
    await admin.protectedRole();
    const actor = await admin.actorWith(MANAGER);
    const role = await data.role(['customers.view']);
    const existing = await data.employee(app, { roleId: role._id });

    await expect(
      admin.code(
        'post',
        '/employees',
        actor.token,
        newEmployee(role._id, { email: existing.email }),
      ),
    ).resolves.toBe('DUPLICATE_EMAIL');
    await settled();
    expect(app.sentMail).toStrictEqual([]);
    await expect(data.audits('employee.created')).resolves.toHaveLength(0);
  });

  it.each([
    ['a password', { password: 'Synthetic password 123' }],
    ['a status', { status: 'inactive' }],
    ['a malformed email', { email: 'not-an-email' }],
    ['a malformed phone', { phone: '12' }],
    ['an operator', { roleId: { $ne: null } }],
  ])('refuses a body with %s', async (_label, change) => {
    await admin.protectedRole();
    const actor = await admin.actorWith(MANAGER);
    const role = await data.role(['customers.view']);

    await expect(
      admin.code('post', '/employees', actor.token, newEmployee(role._id, change)),
    ).resolves.toBe('VALIDATION_ERROR');
  });

  it('answers ROLE_NOT_FOUND for an unknown role', async () => {
    await admin.protectedRole();
    const actor = await admin.actorWith(MANAGER);

    await expect(admin.code('post', '/employees', actor.token, newEmployee(newId()))).resolves.toBe(
      'ROLE_NOT_FOUND',
    );
  });

  it('needs both employees.create and employees.assignRole (OI-01)', async () => {
    await admin.protectedRole();
    const actor = await admin.actorWith(MANAGER.filter((key) => key !== 'employees.assignRole'));
    const role = await data.role(['customers.view']);

    await expect(
      admin.code('post', '/employees', actor.token, newEmployee(role._id)),
    ).resolves.toBe('FORBIDDEN');
  });
});

describe('T-SEC-10 escalation matrix: employees', () => {
  it('refuses to create an employee with a role above the actor', async () => {
    const protectedRole = await admin.protectedRole();
    const actor = await admin.actorWith(MANAGER);
    const above = await data.role(['customers.view', 'settings.manage']);

    for (const roleId of [above._id, protectedRole._id]) {
      await expect(
        admin.code('post', '/employees', actor.token, newEmployee(roleId)),
      ).resolves.toBe('PRIVILEGE_ESCALATION_DENIED');
    }
    await expect(data.raw('employees').countDocuments()).resolves.toBe(1);
  });

  it('refuses to edit, deactivate, or reassign a target above the actor', async () => {
    const protectedRole = await admin.protectedRole();
    const actor = await admin.actorWith(MANAGER);
    const above = await data.role([...MANAGER, 'reports.view']);
    const within = await data.role(['customers.view']);
    const targets = [
      await data.employee(app, { roleId: above._id }),
      await data.employee(app, { roleId: protectedRole._id }),
    ];

    for (const target of targets) {
      const path = `/employees/${target._id.toString()}`;
      await expect(admin.code('patch', path, actor.token, { firstName: 'X' })).resolves.toBe(
        'PRIVILEGE_ESCALATION_DENIED',
      );
      await expect(
        admin.code('patch', `${path}/status`, actor.token, { status: 'inactive' }),
      ).resolves.toBe('PRIVILEGE_ESCALATION_DENIED');
      await expect(
        admin.code('patch', `${path}/role`, actor.token, { roleId: within._id.toString() }),
      ).resolves.toBe('PRIVILEGE_ESCALATION_DENIED');
    }
    await expect(data.audits('employee.updated')).resolves.toHaveLength(0);
  });

  it('refuses to assign a role above the actor to a target within', async () => {
    await admin.protectedRole();
    const actor = await admin.actorWith(MANAGER);
    const above = await data.role(['transactions.transfer']);
    const target = await data.employee(app, { roleId: (await data.role(['customers.view']))._id });

    await expect(
      admin.code('patch', `/employees/${target._id.toString()}/role`, actor.token, {
        roleId: above._id.toString(),
      }),
    ).resolves.toBe('PRIVILEGE_ESCALATION_DENIED');
  });

  it('OI-04 gives a custom role with all 26 keys no power over the protected role', async () => {
    const protectedRole = await admin.protectedRole();
    const almighty = await data.role(ALL_KEYS);
    const actor = await admin.actor(almighty._id);
    const holder = await data.employee(app, { roleId: protectedRole._id });
    const plain = await data.employee(app, { roleId: (await data.role(['customers.view']))._id });
    const holderPath = `/employees/${holder._id.toString()}`;

    await expect(
      admin.code('post', '/employees', actor.token, newEmployee(protectedRole._id)),
    ).resolves.toBe('PRIVILEGE_ESCALATION_DENIED');
    await expect(admin.code('patch', holderPath, actor.token, { firstName: 'X' })).resolves.toBe(
      'PRIVILEGE_ESCALATION_DENIED',
    );
    await expect(
      admin.code('patch', `${holderPath}/status`, actor.token, { status: 'inactive' }),
    ).resolves.toBe('PRIVILEGE_ESCALATION_DENIED');
    await expect(
      admin.code('patch', `${holderPath}/role`, actor.token, { roleId: almighty._id.toString() }),
    ).resolves.toBe('PRIVILEGE_ESCALATION_DENIED');
    await expect(
      admin.code('patch', `/employees/${plain._id.toString()}/role`, actor.token, {
        roleId: protectedRole._id.toString(),
      }),
    ).resolves.toBe('PRIVILEGE_ESCALATION_DENIED');
    const assignable = (await admin.call('get', '/roles?assignable=true', actor.token)).body as {
      data: { id: string }[];
    };
    expect(assignable.data.map(({ id }) => id)).not.toContain(protectedRole._id.toString());
    expect(assignable.data.map(({ id }) => id)).toContain(almighty._id.toString());
    await expect(stored(holder._id)).resolves.toMatchObject({
      roleId: protectedRole._id,
      status: 'active',
      version: 0,
    });
  });

  it('lets System Administrators administer each other (OI-26)', async () => {
    const protectedRole = await admin.protectedRole();
    const actor = await admin.actor(protectedRole._id);
    const peer = await data.employee(app, { roleId: protectedRole._id });

    await expect(
      admin.code('patch', `/employees/${peer._id.toString()}`, actor.token, { lastName: 'Peer' }),
    ).resolves.toBe('OK');
    await expect(
      admin.code('patch', `/employees/${peer._id.toString()}/status`, actor.token, {
        status: 'inactive',
      }),
    ).resolves.toBe('OK');
  });

  it('T-SEC-24 refuses self role and status changes, and allows own name and phone (Q-03)', async () => {
    const protectedRole = await admin.protectedRole();
    const actor = await admin.actor(protectedRole._id);
    // A second administrator, so that only the self rule can refuse.
    await data.employee(app, { roleId: protectedRole._id });
    const other = await data.role(['customers.view']);
    const path = `/employees/${actor.id}`;

    await expect(
      admin.code('patch', `${path}/status`, actor.token, { status: 'inactive' }),
    ).resolves.toBe('SELF_OPERATION_FORBIDDEN');
    await expect(
      admin.code('patch', `${path}/role`, actor.token, { roleId: other._id.toString() }),
    ).resolves.toBe('SELF_OPERATION_FORBIDDEN');

    const edited = await admin.call('patch', path, actor.token, {
      firstName: 'Own',
      phone: '+972500000009',
    });
    expect(edited.status).toBe(200);
    expect(dataOf(edited) as EmployeeBody).toMatchObject({
      firstName: 'Own',
      phone: '+972500000009',
      allowedActions: ['update'],
    });
  });

  it('T-SEC-27 refuses an email in every employee body, even from an administrator', async () => {
    const protectedRole = await admin.protectedRole();
    const actor = await admin.actor(protectedRole._id);
    const target = await data.employee(app, { roleId: (await data.role(['customers.view']))._id });
    const path = `/employees/${target._id.toString()}`;
    const email = 'taken.over@example.test';

    await expect(admin.code('patch', path, actor.token, { email })).resolves.toBe(
      'VALIDATION_ERROR',
    );
    await expect(
      admin.code('patch', path, actor.token, { firstName: 'Fine', email }),
    ).resolves.toBe('VALIDATION_ERROR');
    await expect(
      admin.code('patch', `${path}/status`, actor.token, { status: 'inactive', email }),
    ).resolves.toBe('VALIDATION_ERROR');
    await expect(
      admin.code('patch', `${path}/role`, actor.token, { roleId: target.roleId.toString(), email }),
    ).resolves.toBe('VALIDATION_ERROR');
    await expect(stored(target._id)).resolves.toMatchObject({ email: target.email });
  });
});

// Email and employee-number uniqueness (T-DOM-06): DUPLICATE_EMAIL above; the unique
// employee-number index is proven in indexes.db.test.ts.
describe('API-31 to 33 edit, status, and role', () => {
  it('edits name and phone, audits with the phone redacted, and increments the version', async () => {
    await admin.protectedRole();
    const actor = await admin.actorWith(MANAGER);
    const target = await data.employee(app, { roleId: (await data.role(['customers.view']))._id });

    const response = await admin.call('patch', `/employees/${target._id.toString()}`, actor.token, {
      lastName: 'Renamed',
      phone: '+972500000003',
    });

    expect(dataOf(response) as EmployeeBody).toMatchObject({
      lastName: 'Renamed',
      phone: '+972500000003',
    });
    await expect(stored(target._id)).resolves.toMatchObject({ version: 1 });
    const [audit] = await data.audits('employee.updated');
    expect(audit?.['changes']).toStrictEqual({
      lastName: { from: 'Employee', to: 'Renamed' },
      phone: '[REDACTED]',
    });
  });

  it('T-SEC-02 deactivation ends live sessions and clears a pending token at once', async () => {
    await admin.protectedRole();
    const actor = await admin.actorWith(MANAGER);
    const role = await data.role(['employees.view']);
    const target = await admin.actor(role._id);
    await data.raw('employees').updateOne(
      { _id: target.employee._id },
      {
        $set: {
          credentialToken: {
            tokenHash: 'a'.repeat(64),
            purpose: 'password_reset',
            expiresAt: new Date(Date.now() + 60_000),
            issuedAt: new Date(),
            issuedBy: null,
          },
        },
      },
    );
    await expect(admin.code('get', '/employees', target.token)).resolves.toBe('OK');

    const response = await admin.call('patch', `/employees/${target.id}/status`, actor.token, {
      status: 'inactive',
    });

    expect(dataOf(response) as EmployeeBody).toMatchObject({ status: 'inactive' });
    await expect(admin.code('get', '/employees', target.token)).resolves.toBe('SESSION_REVOKED');
    const after = await stored(target.employee._id);
    expect(after).not.toHaveProperty('credentialToken');
    const sessions = await data.sessions();
    expect(
      sessions.filter((s) => String(s['employeeId']) === target.id).every((s) => s['revokedAt']),
    ).toBe(true);
    await expect(
      admin.code('patch', `/employees/${target.id}/status`, actor.token, { status: 'inactive' }),
    ).resolves.toBe('INVALID_STATUS_TRANSITION');

    await expect(
      admin.code('patch', `/employees/${target.id}/status`, actor.token, { status: 'active' }),
    ).resolves.toBe('OK');
    // Reactivation restores no session.
    await expect(admin.code('get', '/employees', target.token)).resolves.toBe('SESSION_REVOKED');
    const audits = await data.audits('employee.status_changed');
    expect(audits.map((entry) => entry['changes'] as unknown)).toStrictEqual([
      { status: { from: 'active', to: 'inactive' } },
      { status: { from: 'inactive', to: 'active' } },
    ]);
  });

  it('assigns a role, writing the new role version, and the change applies at once', async () => {
    await admin.protectedRole();
    const actor = await admin.actorWith(MANAGER);
    const viewer = await data.role(['employees.view']);
    const plain = await data.role(['customers.view']);
    const target = await admin.actor(viewer._id);
    await expect(admin.code('get', '/employees', target.token)).resolves.toBe('OK');

    const response = await admin.call('patch', `/employees/${target.id}/role`, actor.token, {
      roleId: plain._id.toString(),
    });

    expect((dataOf(response) as EmployeeBody).role).toStrictEqual({
      id: plain._id.toString(),
      name: plain.name,
    });
    await expect(data.raw('roles').findOne({ _id: plain._id })).resolves.toMatchObject({
      version: 1,
    });
    await expect(admin.code('get', '/employees', target.token)).resolves.toBe('FORBIDDEN');
    const [audit] = await data.audits('employee.role_changed');
    expect(audit?.['changes']).toStrictEqual({
      roleId: { from: viewer._id.toString(), to: plain._id.toString() },
    });
  });

  it('answers EMPLOYEE_NOT_FOUND and ROLE_NOT_FOUND', async () => {
    await admin.protectedRole();
    const actor = await admin.actorWith(MANAGER);
    const target = await data.employee(app, { roleId: (await data.role(['customers.view']))._id });
    const missing = `/employees/${newId().toString()}`;

    await expect(admin.code('get', missing, actor.token)).resolves.toBe('EMPLOYEE_NOT_FOUND');
    await expect(admin.code('patch', missing, actor.token, { firstName: 'X' })).resolves.toBe(
      'EMPLOYEE_NOT_FOUND',
    );
    await expect(
      admin.code('patch', `/employees/${target._id.toString()}/role`, actor.token, {
        roleId: newId().toString(),
      }),
    ).resolves.toBe('ROLE_NOT_FOUND');
  });
});

describe('API-28 and 29 reads', () => {
  it('T-DOM-11 lists with search, filters, and deterministic sort', async () => {
    const protectedRole = await admin.protectedRole();
    const actor = await admin.actorWith(['employees.view']);
    const role = await data.role(['customers.view']);
    await data.employee(app, { roleId: role._id, lastName: 'Zimmer', firstName: 'Ann' });
    await data.employee(app, { roleId: role._id, lastName: 'Abel', firstName: 'Ben' });
    await data.employee(app, {
      roleId: protectedRole._id,
      lastName: 'Abel',
      firstName: 'Ada',
      status: 'inactive',
    });

    const sorted = await admin.call('get', '/employees?sort=lastName&order=asc', actor.token);
    expect(
      (dataOf(sorted) as EmployeeBody[]).map((e) => `${e.lastName} ${e.firstName}`),
    ).toStrictEqual(['Abel Ada', 'Abel Ben', 'Employee Synthetic', 'Zimmer Ann']);
    expect(sorted.body).toMatchObject({ pagination: { totalItems: 4, totalPages: 1 } });
    expect(JSON.stringify(sorted.body)).not.toMatch(SECRET_FIELDS);

    const filtered = await admin.call(
      'get',
      `/employees?status=active&roleId=${role._id.toString()}&search=ABEL`,
      actor.token,
    );
    expect((dataOf(filtered) as EmployeeBody[]).map((e) => e.firstName)).toStrictEqual(['Ben']);

    await expect(admin.code('get', '/employees?status[$ne]=x', actor.token)).resolves.toBe(
      'VALIDATION_ERROR',
    );
    await expect(admin.code('get', '/employees?sort=email', actor.token)).resolves.toBe(
      'VALIDATION_ERROR',
    );
    await expect(
      admin.code('get', `/employees?search=${'a'.repeat(101)}`, actor.token),
    ).resolves.toBe('VALIDATION_ERROR');
  });

  it('shows no action to a viewer and refuses a viewer every change', async () => {
    await admin.protectedRole();
    const viewer = await admin.actorWith(['employees.view']);
    const target = await data.employee(app, { roleId: (await data.role(['customers.view']))._id });
    const path = `/employees/${target._id.toString()}`;

    const read = await admin.call('get', path, viewer.token);
    expect((dataOf(read) as EmployeeBody).allowedActions).toStrictEqual([]);
    await expect(admin.code('patch', path, viewer.token, { firstName: 'X' })).resolves.toBe(
      'FORBIDDEN',
    );
    await expect(
      admin.code('patch', `${path}/status`, viewer.token, { status: 'inactive' }),
    ).resolves.toBe('FORBIDDEN');
    await expect(
      admin.code('patch', `${path}/role`, viewer.token, { roleId: target.roleId.toString() }),
    ).resolves.toBe('FORBIDDEN');
    const noView = await admin.actorWith(['customers.view']);
    await expect(admin.code('get', path, noView.token)).resolves.toBe('FORBIDDEN');
    expect(errorOf(await app.client.get('/employees')).code).toBe('UNAUTHENTICATED');
  });
});
