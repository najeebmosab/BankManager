/**
 * Stage 05 races with real parallel requests on the replica set: T-CON-02 (role deletion
 * against assignment and creation), T-CON-03 (simultaneous administrator removals, Q-04),
 * T-CON-07 through the administrative endpoint, and the BR-RBAC-06 rule called directly.
 */
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { assertAnotherAdministratorRemains } from '../../modules/roles/administration.js';
import type { PermissionKey } from '../../modules/roles/permission-catalog.js';
import { odm } from '../../shared/odm.js';
import { runInTransaction } from '../../shared/transaction-runner.js';
import { CSRF_HEADERS } from '../support/auth-requests.js';
import { type AuthApp, authData, startAuthApp } from './support/auth.js';
import { administrationTools } from './support/administration.js';
import { useTestDatabase } from './support/harness.js';
import { pause } from './support/recovery.js';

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

const ROUNDS = 8;

/** Active, activated holders of the protected role. */
const activeAdministrators = (roleId: unknown) =>
  data.raw('employees').countDocuments({ roleId, status: 'active', activatedAt: { $ne: null } });

describe('T-CON-03 simultaneous administrator removals (BR-RBAC-06, Q-04)', () => {
  it('always leaves an active administrator when two deactivate each other', async () => {
    for (let round = 0; round < ROUNDS; round += 1) {
      await data.reset();
      const protectedRole = await admin.protectedRole();
      const first = await admin.actor(protectedRole._id);
      const second = await admin.actor(protectedRole._id);

      const codes = await Promise.all([
        admin.code('patch', `/employees/${second.id}/status`, first.token, { status: 'inactive' }),
        pause(round % 4).then(() =>
          admin.code('patch', `/employees/${first.id}/status`, second.token, {
            status: 'inactive',
          }),
        ),
      ]);

      expect(codes.filter((code) => code === 'OK')).toHaveLength(1);
      // The loser was deactivated first, or found no other administrator left.
      expect(['SESSION_REVOKED', 'LAST_ADMINISTRATOR']).toContain(
        codes.find((code) => code !== 'OK'),
      );
      await expect(activeAdministrators(protectedRole._id)).resolves.toBe(1);
    }
  });

  it('always leaves an active administrator when both are moved off the role at once', async () => {
    for (let round = 0; round < ROUNDS; round += 1) {
      await data.reset();
      const protectedRole = await admin.protectedRole();
      const plain = await data.role(['customers.view']);
      const first = await admin.actor(protectedRole._id);
      const second = await admin.actor(protectedRole._id);
      const body = { roleId: plain._id.toString() };

      const codes = await Promise.all([
        admin.code('patch', `/employees/${second.id}/role`, first.token, body),
        pause(round % 4).then(() =>
          admin.code('patch', `/employees/${first.id}/role`, second.token, body),
        ),
      ]);

      expect(codes.filter((code) => code === 'OK')).toHaveLength(1);
      // The loser lost the role, and with it the permission, or was the last one.
      expect(['FORBIDDEN', 'LAST_ADMINISTRATOR']).toContain(codes.find((code) => code !== 'OK'));
      await expect(activeAdministrators(protectedRole._id)).resolves.toBe(1);
    }
  });

  it('refuses to remove the last counted administrator when called directly', async () => {
    const protectedRole = await admin.protectedRole();
    const only = await data.employee(app, { roleId: protectedRole._id });
    // Pending and inactive holders do not count.
    await data.employee(app, { roleId: protectedRole._id, activatedAt: null, passwordHash: null });
    await data.employee(app, { roleId: protectedRole._id, status: 'inactive' });

    await expect(
      runInTransaction(odm.connection, (session) =>
        assertAnotherAdministratorRemains(only._id, protectedRole._id, session),
      ),
    ).rejects.toMatchObject({ code: 'LAST_ADMINISTRATOR', status: 409 });

    const second = await data.employee(app, { roleId: protectedRole._id });
    await expect(
      runInTransaction(odm.connection, (session) =>
        assertAnotherAdministratorRemains(second._id, protectedRole._id, session),
      ),
    ).resolves.toBeUndefined();
  });
});

describe('T-CON-02 role deletion against assignment (BR-CON-05)', () => {
  const MANAGER: readonly PermissionKey[] = [
    'employees.view',
    'employees.create',
    'employees.assignRole',
    'roles.view',
    'roles.delete',
    'customers.view',
  ];

  it('never leaves an employee on a deleted role', async () => {
    for (let round = 0; round < ROUNDS; round += 1) {
      await data.reset();
      await admin.protectedRole();
      const actor = await admin.actorWith(MANAGER);
      const other = await admin.actorWith(MANAGER);
      const role = await data.role(['customers.view']);
      const target = await data.employee(app, {
        roleId: (await data.role(['customers.view']))._id,
      });

      const [assigned, deleted] = await Promise.all([
        admin.code('patch', `/employees/${target._id.toString()}/role`, actor.token, {
          roleId: role._id.toString(),
        }),
        pause(round % 4).then(() =>
          admin.code('delete', `/roles/${role._id.toString()}`, other.token),
        ),
      ]);

      const roleExists = (await data.raw('roles').countDocuments({ _id: role._id })) === 1;
      const holders = await data.raw('employees').countDocuments({ roleId: role._id });
      if (assigned === 'OK') {
        expect(deleted).toBe('ROLE_IN_USE');
        expect([roleExists, holders]).toStrictEqual([true, 1]);
      } else {
        expect([assigned, deleted]).toStrictEqual(['ROLE_NOT_FOUND', 'OK']);
        expect([roleExists, holders]).toStrictEqual([false, 0]);
      }
    }
  });

  it('never creates an employee on a deleted role', async () => {
    for (let round = 0; round < ROUNDS; round += 1) {
      await data.reset();
      await admin.protectedRole();
      const actor = await admin.actorWith(MANAGER);
      const other = await admin.actorWith(MANAGER);
      const role = await data.role(['customers.view']);

      const [created, deleted] = await Promise.all([
        admin.code('post', '/employees', actor.token, {
          firstName: 'Race',
          lastName: 'Hire',
          email: `race${String(round)}@example.test`,
          phone: '+972500000004',
          roleId: role._id.toString(),
        }),
        pause(round % 4).then(() =>
          admin.code('delete', `/roles/${role._id.toString()}`, other.token),
        ),
      ]);

      const holders = await data.raw('employees').countDocuments({ roleId: role._id });
      expect([created, deleted]).toStrictEqual(
        created === 'OK' ? ['OK', 'ROLE_IN_USE'] : ['ROLE_NOT_FOUND', 'OK'],
      );
      expect(holders).toBe(created === 'OK' ? 1 : 0);
    }
  });
});

describe('T-CON-07 recovery racing deactivation through API-32', () => {
  it('leaves no token on an inactive employee', async () => {
    for (let round = 0; round < ROUNDS; round += 1) {
      await data.reset();
      app.sentMail.length = 0;
      await admin.protectedRole();
      const actor = await admin.actorWith([
        'employees.view',
        'employees.manageStatus',
        'customers.view',
      ]);
      const target = await data.employee(app, {
        roleId: (await data.role(['customers.view']))._id,
      });

      const [recovery, code] = await Promise.all([
        request(app.server)
          .post('/api/v1/auth/forgot-password')
          .set(CSRF_HEADERS)
          .send({ email: target.email }),
        pause(round % 4).then(() =>
          admin.code('patch', `/employees/${target._id.toString()}/status`, actor.token, {
            status: 'inactive',
          }),
        ),
      ]);
      await app.auth.tasks.settle();

      // The generic answer whichever side wins (BR-AUTH-05; API-06 answers 202, D2).
      expect(recovery.status).toBe(202);
      expect(code).toBe('OK');
      const after = await data.raw('employees').findOne({ _id: target._id });
      expect(after).toMatchObject({ status: 'inactive' });
      expect(after).not.toHaveProperty('credentialToken');
    }
  });

  // Both orders once, deterministically, so that neither branch depends on timing (G3 F9).
  it.each(['recovery first', 'deactivation first'] as const)(
    'leaves no token when the %s',
    async (order) => {
      await data.reset();
      app.sentMail.length = 0;
      await admin.protectedRole();
      // The target's role must lie within the actor's authority (BR-RBAC-07).
      const actor = await admin.actorWith([
        'employees.view',
        'employees.manageStatus',
        'customers.view',
      ]);
      const target = await data.employee(app, {
        roleId: (await data.role(['customers.view']))._id,
      });
      const recover = async () => {
        const response = await request(app.server)
          .post('/api/v1/auth/forgot-password')
          .set(CSRF_HEADERS)
          .send({ email: target.email });
        await app.auth.tasks.settle();
        expect(response.status).toBe(202);
      };
      const deactivate = async () => {
        expect(
          await admin.code('patch', `/employees/${target._id.toString()}/status`, actor.token, {
            status: 'inactive',
          }),
        ).toBe('OK');
      };

      if (order === 'recovery first') {
        await recover();
        expect(await data.raw('employees').findOne({ _id: target._id })).toHaveProperty(
          'credentialToken',
        );
        expect(app.sentMail).toHaveLength(1);
        await deactivate();
      } else {
        await deactivate();
        await recover();
        expect(app.sentMail).toHaveLength(0);
      }
      const after = await data.raw('employees').findOne({ _id: target._id });
      expect(after).toMatchObject({ status: 'inactive' });
      expect(after).not.toHaveProperty('credentialToken');
    },
  );
});
