/**
 * The signed-in employee on the real replica set: T-DOM-12, T-SEC-13, 14, 17, 24, 26,
 * 27, T-CON-06 against the real endpoints, and OI-08 R5 and R6.
 */
import type { Response } from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { DEFAULT_RATE_LIMITS } from '../../middlewares/rate-limit.js';
import { AuditLogModel } from '../../modules/audit-logs/audit-log.model.js';
import type { AuthDependencies } from '../../modules/auth/dependencies.js';
import { credentialsSchema, meSchema } from '../../modules/auth/auth.dto.js';
import { createEndedSessions } from '../../modules/auth/ended-sessions.js';
import { loadActor } from '../../modules/auth/identity.js';
import { createSelfService } from '../../modules/auth/self-service.js';
import { revokeSession } from '../../modules/auth/session.service.js';
import { PERMISSION_KEYS } from '../../modules/roles/permission-catalog.js';
import { claimEmployeeVersion } from '../../modules/employees/employee.coordination.js';
import { EmployeeModel } from '../../modules/employees/employee.model.js';
import { odm } from '../../shared/odm.js';
import { runInTransaction } from '../../shared/transaction-runner.js';
import { cookieOf, errorOf, setCookies } from '../support/auth-requests.js';
import { type AuthApp, authData, OPEN_LIMITS, PASSWORD, startAuthApp } from './support/auth.js';
import { credentialToken, type ObjectId, protectedRoleDocument } from './support/fixtures.js';
import { useTestDatabase } from './support/harness.js';
import { accountRequests, NEW_PASSWORD, OTHER_PASSWORD, pause } from './support/recovery.js';

const data = authData(useTestDatabase());

/** Runs after the next password comparison only. */
let afterVerification: (() => Promise<unknown>) | undefined;

const observed = (auth: AuthDependencies): AuthDependencies => ({
  ...auth,
  passwords: {
    ...auth.passwords,
    async verify(password, storedHash) {
      const matched = await auth.passwords.verify(password, storedHash);
      const hook = afterVerification;
      afterVerification = undefined;
      await hook?.();
      return matched;
    },
  },
});

let app: AuthApp;
const api = accountRequests(() => app);

beforeAll(async () => {
  app = await startAuthApp({ wrap: observed });
});

afterAll(() => {
  app.close();
});

beforeEach(async () => {
  await api.settled();
  await data.reset();
  app.clock.reset();
  app.sentMail.length = 0;
  app.logLines.length = 0;
  afterVerification = undefined;
});

const CLEARED = 'bm_refresh=; Max-Age=0; Path=/api/v1/auth; HttpOnly; SameSite=Strict';
const stored = (id: ObjectId) => data.raw('employees').findOne({ _id: id });
const signIn = (email: string, password: string) => app.client.login({ email, password });
const dataOf = (response: Response) => (response.body as { data: unknown }).data;

async function signedIn(changes: Record<string, unknown> = {}) {
  const employee = await data.employee(app, changes);
  return { employee, ...(await app.signIn(employee.email)) };
}

type SignedIn = Awaited<ReturnType<typeof signedIn>>;

/** Neither the refresh token nor the access token of this session works. */
async function expectDead({ cookie, accessToken }: Pick<SignedIn, 'cookie' | 'accessToken'>) {
  expect(errorOf(await app.client.refresh(cookie)).code).toBe('SESSION_REVOKED');
  expect(errorOf(await api.me(accessToken)).code).toBe('SESSION_REVOKED');
}

const credentialsOf = (response: Response) => ({
  cookie: cookieOf(response),
  accessToken: credentialsSchema.parse(dataOf(response)).accessToken,
});

describe('API-04 GET /auth/me (T-DOM-12)', () => {
  it('returns exactly the identity and current permissions', async () => {
    const role = await data.role(['roles.view']);
    const { employee, accessToken } = await signedIn({ roleId: role._id });

    const response = await api.me(accessToken);

    expect(response.status).toBe(200);
    expect(response.headers['cache-control']).toBe('no-store');
    const lastLogin = (await stored(employee._id))?.['lastLoginAt'] as Date;
    expect(meSchema.parse(dataOf(response))).toStrictEqual({
      id: employee._id.toString(),
      employeeNumber: employee.employeeNumber,
      firstName: employee.firstName,
      lastName: employee.lastName,
      email: employee.email,
      phone: employee.phone,
      role: { id: role._id.toString(), name: role.name },
      permissions: ['roles.view'],
      lastLoginAt: lastLogin.toISOString(),
    });
  });

  it('needs authentication only: a role without permissions may read it', async () => {
    const role = await data.role([]);
    const { accessToken } = await signedIn({ roleId: role._id });

    expect((await api.me(accessToken)).status).toBe(200);
  });

  it('refuses a query parameter', async () => {
    const { accessToken } = await signedIn();

    const response = await app.client.get('/auth/me?employeeId=other', accessToken);

    expect(errorOf(response).code).toBe('VALIDATION_ERROR');
  });
});

describe('API-05 PATCH /auth/me (T-DOM-12)', () => {
  it('updates own name and phone, trimmed, and audits them with the phone redacted', async () => {
    const { employee, accessToken } = await signedIn();
    const bystander = await data.employee(app);
    const before = await stored(employee._id);

    const response = await api.patchMe(accessToken, {
      firstName: '  نجيب ',
      lastName: 'Quartz',
      phone: ' +972501234567 ',
    });

    expect(response.status).toBe(200);
    expect(meSchema.parse(dataOf(response))).toMatchObject({
      firstName: 'نجيب',
      lastName: 'Quartz',
      phone: '+972501234567',
      email: employee.email,
    });
    const after = await stored(employee._id);
    expect(after).toStrictEqual({
      ...before,
      firstName: 'نجيب',
      lastName: 'Quartz',
      phone: '+972501234567',
      updatedAt: expect.any(Date) as unknown,
    });
    expect(after?.['updatedAt']).not.toStrictEqual(before?.['updatedAt']);
    await expect(stored(bystander._id)).resolves.toStrictEqual(bystander);
    const [audit, ...others] = await data.audits('profile.updated');
    expect(others).toStrictEqual([]);
    expect(audit).toMatchObject({
      employeeId: employee._id,
      entityType: 'Employee',
      entityId: employee._id,
      requestId: response.headers['x-request-id'],
    });
    expect(audit?.['changes']).toStrictEqual({
      firstName: { from: employee.firstName, to: 'نجيب' },
      lastName: { from: employee.lastName, to: 'Quartz' },
      phone: '[REDACTED]',
    });
    expect(JSON.stringify(audit)).not.toContain('+972');
  });

  it('writes nothing for a session that ended after the request was authenticated', async () => {
    const { employee, accessToken } = await signedIn();
    const verification = await app.auth.accessTokens.verify(accessToken);
    if (verification.status !== 'valid') throw new Error('Expected a usable token.');
    const actor = await loadActor(verification.claims, app.auth.now(), createEndedSessions());
    if (actor === undefined) throw new Error('Expected a signed-in employee.');
    // The logout that commits between authentication and the profile transaction.
    await runInTransaction(odm.connection, (session) =>
      revokeSession(actor.sessionId, 'logout', app.auth.now(), session),
    );
    const before = await stored(employee._id);

    await expect(
      createSelfService(app.auth).updateProfile(actor, { lastName: 'Quartz' }, 'synthetic'),
    ).rejects.toMatchObject({ code: 'SESSION_REVOKED' });

    await expect(stored(employee._id)).resolves.toStrictEqual(before);
    await expect(data.audits('profile.updated')).resolves.toStrictEqual([]);
  });

  it('records only the fields that changed', async () => {
    const { employee, accessToken } = await signedIn();

    await api.patchMe(accessToken, { firstName: employee.firstName, lastName: 'Quartz' });

    const [audit] = await data.audits('profile.updated');
    expect(Object.keys(audit?.['changes'] as object)).toStrictEqual(['lastName']);
  });

  it('writes and audits nothing for unchanged values', async () => {
    const { employee, accessToken } = await signedIn();
    const before = await data.snapshot();

    const response = await api.patchMe(accessToken, {
      firstName: ` ${employee.firstName} `,
      lastName: employee.lastName,
      phone: employee.phone,
    });

    expect(response.status).toBe(200);
    expect(meSchema.parse(dataOf(response)).firstName).toBe(employee.firstName);
    await expect(data.snapshot()).resolves.toStrictEqual(before);
  });

  it('accepts a name of 50 characters outside the basic plane', async () => {
    const { accessToken } = await signedIn();

    expect((await api.patchMe(accessToken, { firstName: '𠀋'.repeat(50) })).status).toBe(200);
  });

  /** Every field that self-service must never write (T-SEC-14, 24, 27). */
  const privileged: readonly [string, unknown][] = [
    ['email', 'taken@example.test'],
    ['roleId', 'a'.repeat(24)],
    ['role', { id: 'a'.repeat(24) }],
    ['permissions', ['roles.create']],
    ['status', 'inactive'],
    ['employeeNumber', 'EMP-00000000'],
    ['activatedAt', null],
    ['password', NEW_PASSWORD],
    ['passwordHash', `$2b$04$${'a'.repeat(53)}`],
    ['passwordChangedAt', null],
    ['credentialToken', {}],
    ['lastLoginAt', null],
    ['version', 99],
    ['_id', 'a'.repeat(24)],
    ['id', 'a'.repeat(24)],
    ['createdAt', '2020-01-01T00:00:00.000Z'],
    ['updatedAt', '2020-01-01T00:00:00.000Z'],
    ['balanceMinor', 1_000_000],
    ['$set', { status: 'inactive' }],
    ['firstName.0', 'x'],
    ['__proto__x', { status: 'inactive' }],
  ];

  it.each(privileged)('T-SEC-14, 24, 27 rejects "%s" and changes nothing', async (field, value) => {
    const { accessToken } = await signedIn();
    const before = await data.snapshot();

    // Beside a permitted field, which must not be applied either.
    const response = await api.patchMe(accessToken, { firstName: 'Changed', [field]: value });

    expect(response.status).toBe(400);
    expect(errorOf(response).code).toBe('VALIDATION_ERROR');
    await expect(data.snapshot()).resolves.toStrictEqual(before);
  });

  it('T-SEC-27 refuses an email change also by a holder of the protected role', async () => {
    const role = protectedRoleDocument({ permissionIds: data.ids(PERMISSION_KEYS) });
    await data.raw('roles').insertOne(role);
    const { employee, accessToken } = await signedIn({ roleId: role._id });

    const response = await api.patchMe(accessToken, { email: 'taken@example.test' });

    expect(response.status).toBe(400);
    await expect(stored(employee._id)).resolves.toMatchObject({ email: employee.email });
  });

  it.each<[string, unknown]>([
    ['no field', {}],
    ['an array', []],
    ['an operator object', { firstName: { $ne: null } }],
    ['a phone operator', { phone: { $regex: '.*' } }],
    ['a list', { lastName: ['a'] }],
    ['a number', { firstName: 5 }],
    ['null', { phone: null }],
    ['an empty name', { firstName: '' }],
    ['a blank name', { lastName: '   ' }],
    ['a name of 51 characters', { firstName: 'x'.repeat(51) }],
    ['a phone with letters', { phone: '+97250abc4567' }],
    ['a short phone', { phone: '123456' }],
    ['a name that looks like a connection string', { firstName: 'mongodb://synthetic' }],
  ])('T-SEC-13 refuses %s', async (_label, body) => {
    const { accessToken } = await signedIn();
    const before = await data.snapshot();

    const response = await api.patchMe(accessToken, body as object);

    expect(errorOf(response).code).toBe('VALIDATION_ERROR');
    await expect(data.snapshot()).resolves.toStrictEqual(before);
  });

  it('stores pattern and operator text as plain text', async () => {
    const { employee, accessToken } = await signedIn();

    await api.patchMe(accessToken, { firstName: '{"$ne":1}.*' });

    await expect(stored(employee._id)).resolves.toMatchObject({ firstName: '{"$ne":1}.*' });
  });

  it('changes nothing when the audit entry cannot be written', async () => {
    const { accessToken } = await signedIn();
    const before = await data.snapshot();
    vi.spyOn(AuditLogModel, 'create').mockRejectedValueOnce(new Error('synthetic failure'));

    expect((await api.patchMe(accessToken, { firstName: 'Changed' })).status).toBe(500);

    await expect(data.snapshot()).resolves.toStrictEqual(before);
  });

  it('audits each of many simultaneous identical updates at most once in total', async () => {
    const { accessToken } = await signedIn();

    const responses = await Promise.all(
      Array.from({ length: 5 }, () => api.patchMe(accessToken, { firstName: 'Changed' })),
    );

    for (const response of responses) expect([200, 409]).toContain(response.status);
    await expect(data.audits('profile.updated')).resolves.toHaveLength(1);
  });
});

describe('API-08 POST /auth/change-password', () => {
  it('T-SEC-17 sets the password, ends every session, and removes a pending token', async () => {
    const current = await signedIn();
    const second = await app.signIn(current.employee.email);
    const bystander = await signedIn();
    await api.requestToken(current.employee.email, 'password_reset');
    const token = app.sentMail[0]?.token ?? '';
    app.clock.freeze();

    const response = await api.change(current.accessToken, PASSWORD);

    expect(response.status).toBe(200);
    expect(response.body).toStrictEqual({ success: true, data: {} });
    expect(setCookies(response)).toStrictEqual([CLEARED]);
    expect(response.headers['cache-control']).toBe('no-store');
    const after = await stored(current.employee._id);
    expect(after).toMatchObject({ passwordChangedAt: app.clock.now(), version: 2 });
    expect(after).not.toHaveProperty('credentialToken');
    for (const old of [current, second]) {
      await expect(data.session(old.sessionId)).resolves.toMatchObject({
        revokedReason: 'password_change',
      });
      await expectDead(old);
    }
    // R6: only this employee.
    expect((await api.me(bystander.accessToken)).status).toBe(200);
    expect((await app.client.refresh(bystander.cookie)).status).toBe(200);
    expect(errorOf(await api.reset(token, OTHER_PASSWORD)).code).toBe('INVALID_OR_EXPIRED_TOKEN');
    const [audit, ...others] = await data.audits('auth.password.changed');
    expect(others).toStrictEqual([]);
    expect(audit).toMatchObject({
      employeeId: current.employee._id,
      entityId: current.employee._id,
      changes: null,
      requestId: response.headers['x-request-id'],
    });
    expect(errorOf(await signIn(current.employee.email, PASSWORD)).code).toBe(
      'INVALID_CREDENTIALS',
    );
    expect((await signIn(current.employee.email, NEW_PASSWORD)).status).toBe(200);
  });

  it('refuses a wrong current password, keeping the session and the cookie', async () => {
    const { accessToken, cookie } = await signedIn();
    const before = await data.snapshot();

    // The new password is also unacceptable: the current one is checked first.
    const response = await api.change(accessToken, 'wrong words entirely', 'short');

    expect(response.status).toBe(400);
    expect(errorOf(response)).toStrictEqual({
      code: 'CURRENT_PASSWORD_INCORRECT',
      message: 'The current password is incorrect.',
      requestId: response.headers['x-request-id'],
    });
    expect(setCookies(response)).toStrictEqual([]);
    await expect(data.snapshot()).resolves.toStrictEqual(before);
    expect((await app.client.refresh(cookie)).status).toBe(200);
  });

  it('refuses a new password against the policy, changing nothing', async () => {
    const { accessToken } = await signedIn();
    const before = await data.snapshot();

    const response = await api.change(accessToken, PASSWORD, 'BankManagerBankManager');

    expect(response.status).toBe(400);
    expect(errorOf(response)).toMatchObject({
      code: 'PASSWORD_POLICY_VIOLATION',
      details: [
        {
          field: 'newPassword',
          message:
            'This password is built only from the bank name or your email address. Choose a different one.',
        },
      ],
    });
    expect(setCookies(response)).toStrictEqual([]);
    await expect(data.snapshot()).resolves.toStrictEqual(before);
  });

  it.each<[string, object]>([
    ['an operator as the current password', { currentPassword: { $ne: '' }, newPassword: 'x' }],
    ['no current password', { newPassword: NEW_PASSWORD }],
    ['another employee', { currentPassword: 'a', newPassword: 'b', employeeId: 'a' }],
    ['an email', { currentPassword: 'a', newPassword: 'b', email: 'a@example.test' }],
    ['a current password over 1,024', { currentPassword: 'x'.repeat(1025), newPassword: 'b' }],
  ])('T-SEC-13, 14 refuses %s', async (_label, body) => {
    const { accessToken } = await signedIn();
    const before = await data.snapshot();

    const response = await api.post('change-password', body, accessToken);

    expect(errorOf(response).code).toBe('VALIDATION_ERROR');
    await expect(data.snapshot()).resolves.toStrictEqual(before);
  });

  it('changes nothing when the audit entry cannot be written', async () => {
    const { accessToken } = await signedIn();
    const before = await data.snapshot();
    vi.spyOn(AuditLogModel, 'create').mockRejectedValueOnce(new Error('synthetic failure'));

    const response = await api.change(accessToken, PASSWORD);

    expect(response.status).toBe(500);
    expect(setCookies(response)).toStrictEqual([]);
    await expect(data.snapshot()).resolves.toStrictEqual(before);
  });

  it('changes nothing when the session ends during the request', async () => {
    const { employee, accessToken, cookie } = await signedIn();
    const before = await stored(employee._id);
    afterVerification = () => app.client.logout(cookie);

    const response = await api.change(accessToken, PASSWORD);

    expect(errorOf(response).code).toBe('SESSION_REVOKED');
    await expect(stored(employee._id)).resolves.toStrictEqual(before);
    await expect(data.audits('auth.password.changed')).resolves.toStrictEqual([]);
  });

  it('verifies again after losing the version claim', async () => {
    const { employee, accessToken } = await signedIn();
    afterVerification = () =>
      runInTransaction(odm.connection, (session) => claimEmployeeVersion(employee._id, 0, session));

    expect((await api.change(accessToken, PASSWORD)).status).toBe(200);
  });

  it('lets one of two sessions win a simultaneous change', async () => {
    for (let round = 0; round < 6; round += 1) {
      const first = await signedIn();
      const second = await app.signIn(first.employee.email);
      const passwords = [NEW_PASSWORD, OTHER_PASSWORD];

      const responses = await Promise.all([
        api.change(first.accessToken, PASSWORD, NEW_PASSWORD),
        api.change(second.accessToken, PASSWORD, OTHER_PASSWORD),
      ]);

      const winners = responses.flatMap((response, index) =>
        response.status === 200 ? [index] : [],
      );
      expect(winners).toHaveLength(1);
      for (const response of responses) {
        if (response.status === 200) continue;
        expect([
          'SESSION_REVOKED',
          'CURRENT_PASSWORD_INCORRECT',
          'CONCURRENT_MODIFICATION',
        ]).toContain(errorOf(response).code);
      }
      await expect(
        data
          .raw('auditLogs')
          .countDocuments({ entityId: first.employee._id, action: 'auth.password.changed' }),
      ).resolves.toBe(1);
      const winner = passwords[winners[0] ?? -1] ?? '';
      expect((await signIn(first.employee.email, winner)).status).toBe(200);
    }
  });

  it('T-SEC-21 allows 5 attempts per employee, counting every one', async () => {
    const limited = await startAuthApp({
      rateLimits: {
        ...OPEN_LIMITS,
        changePasswordPerEmployee: DEFAULT_RATE_LIMITS.changePasswordPerEmployee,
      },
    });
    const own = accountRequests(() => limited);
    try {
      const employee = await data.employee(limited);
      const first = await limited.signIn(employee.email);
      const second = await limited.signIn(employee.email);
      const other = await data.employee(limited);
      const colleague = await limited.signIn(other.email);
      // Refused input, a wrong password, and a policy refusal all count.
      expect((await own.post('change-password', {}, first.accessToken)).status).toBe(400);
      for (let n = 0; n < 3; n += 1) {
        const wrong = await own.change(first.accessToken, 'wrong words entirely');
        expect(errorOf(wrong).code).toBe('CURRENT_PASSWORD_INCORRECT');
      }
      expect((await own.change(second.accessToken, PASSWORD, 'short')).status).toBe(400);
      const before = await data.snapshot();

      const refused = await own.change(second.accessToken, PASSWORD);

      expect(refused.status).toBe(429);
      expect(errorOf(refused).code).toBe('RATE_LIMITED');
      expect(setCookies(refused)).toStrictEqual([]);
      await expect(data.snapshot()).resolves.toStrictEqual(before);
      expect((await own.change(colleague.accessToken, PASSWORD)).status).toBe(200);
    } finally {
      limited.close();
    }
  });
});

type Revocation = 'password change' | 'password reset';

/** Prepares a revocation through the real endpoint, ready to be started. */
async function preparedRevocation(kind: Revocation, target: SignedIn) {
  if (kind === 'password change') {
    const actor = await app.signIn(target.employee.email);
    return () => api.change(actor.accessToken, PASSWORD);
  }
  const before = app.sentMail.length;
  await api.forgot(target.employee.email);
  await api.settled();
  const token = app.sentMail[before]?.token ?? '';
  return () => api.reset(token);
}

const REVOCATIONS: readonly Revocation[] = ['password change', 'password reset'];

describe('T-CON-06 sign-in racing a password change or reset', () => {
  it.each(REVOCATIONS)('refuses the old password verified before a %s', async (kind) => {
    const target = await signedIn();
    const revoke = await preparedRevocation(kind, target);
    let revoked: Response | undefined;
    // The change commits after sign-in verified the old password, before it writes.
    afterVerification = async () => {
      // Change-password verifies a password too, so the hook is already cleared.
      revoked = await revoke();
    };

    const response = await signIn(target.employee.email, PASSWORD);

    expect(revoked?.status).toBe(200);
    expect(errorOf(response).code).toBe('INVALID_CREDENTIALS');
    expect(setCookies(response)).toStrictEqual([]);
    const live = await data.raw('sessions').countDocuments({ revokedAt: null });
    expect(live).toBe(0);
  });

  it.each(REVOCATIONS)('leaves no session alive in parallel with a %s', async (kind) => {
    for (let round = 0; round < 16; round += 1) {
      const target = await signedIn();
      const revoke = await preparedRevocation(kind, target);

      const [response, revoked] = await Promise.all([
        signIn(target.employee.email, PASSWORD),
        pause(round % 8).then(revoke),
      ]);

      // A sign-in changes no version, so it cannot make the change itself fail.
      expect(revoked.status).toBe(200);
      await expect(
        data.raw('sessions').countDocuments({ employeeId: target.employee._id, revokedAt: null }),
      ).resolves.toBe(0);
      if (response.status === 200) await expectDead(credentialsOf(response));
      else expect([401, 409]).toContain(response.status);
    }
  });
});

describe('OI-08 R5 refresh racing a password change or reset', () => {
  it.each(REVOCATIONS)('ends every credential of a %s', async (kind) => {
    for (let round = 0; round < 16; round += 1) {
      const target = await signedIn();
      const revoke = await preparedRevocation(kind, target);

      const [raced, revoked] = await Promise.all([
        app.client.refresh(target.cookie),
        pause(round % 8).then(revoke),
      ]);

      expect(revoked.status).toBe(200);
      await expectDead(target);
      if (raced.status === 200) await expectDead(credentialsOf(raced));
      else expect(errorOf(raced).code).toBe('SESSION_REVOKED');
    }
  });

  it.each(REVOCATIONS)('ends credentials issued moments before a %s', async (kind) => {
    const target = await signedIn();
    const revoke = await preparedRevocation(kind, target);
    const issued = await app.client.refresh(target.cookie);

    expect((await revoke()).status).toBe(200);

    await expectDead(credentialsOf(issued));
  });
});

describe('T-SEC-26 the audit trail of the authentication endpoints', () => {
  it('is complete and holds no secret or personal value', async () => {
    const employee = await data.employee(app);
    const pendingEmployee = await data.employee(app, {
      passwordHash: null,
      activatedAt: null,
      credentialToken: credentialToken({ issuedAt: new Date(0) }),
    });
    const requests: Response[] = [];
    const keep = async (response: PromiseLike<Response>) => {
      const answered = await response;
      requests.push(answered);
      return answered;
    };
    const secrets: string[] = [PASSWORD, NEW_PASSWORD, OTHER_PASSWORD, '+972509999999'];
    const open = async (email: string, password: string) => {
      const response = await keep(signIn(email, password));
      const credentials = credentialsOf(response);
      secrets.push(credentials.accessToken, credentials.cookie.split('=')[1] ?? '');
      return credentials;
    };

    await keep(signIn(employee.email, 'wrong words entirely'));
    const first = await open(employee.email, PASSWORD);
    await keep(api.patchMe(first.accessToken, { phone: '+972509999999' }));
    await keep(api.change(first.accessToken, PASSWORD));
    const second = await open(employee.email, NEW_PASSWORD);
    await keep(app.client.refresh(second.cookie));
    app.clock.advance(11_000);
    await keep(app.client.refresh(second.cookie));
    const third = await open(employee.email, NEW_PASSWORD);
    await keep(app.client.logout(third.cookie));
    await keep(api.forgot(employee.email));
    await api.settled();
    await keep(api.reset(app.sentMail[0]?.token ?? '', OTHER_PASSWORD));
    await keep(api.forgot(pendingEmployee.email));
    await api.settled();
    await keep(api.reset(app.sentMail[1]?.token ?? '', OTHER_PASSWORD));

    const audits = (await data.audits()).sort((a, b) => String(a._id).localeCompare(String(b._id)));
    const own = employee._id.toString();
    const other = pendingEmployee._id.toString();
    expect(
      audits.map((entry): unknown[] => [
        entry['action'],
        String(entry['employeeId']),
        entry['entityType'],
        entry['entityType'] === 'Session' ? 'session' : String(entry['entityId']),
      ]),
    ).toStrictEqual([
      ['auth.login.failed', 'null', 'Employee', own],
      ['auth.login.succeeded', own, 'Employee', own],
      ['profile.updated', own, 'Employee', own],
      ['auth.password.changed', own, 'Employee', own],
      ['auth.login.succeeded', own, 'Employee', own],
      ['auth.refresh.reuse_detected', own, 'Session', 'session'],
      ['auth.login.succeeded', own, 'Employee', own],
      ['auth.logout', own, 'Session', 'session'],
      ['auth.password.reset_requested', 'null', 'Employee', own],
      ['auth.password.reset', 'null', 'Employee', own],
      ['auth.password.reset_requested', 'null', 'Employee', other],
      ['auth.account.activated', 'null', 'Employee', other],
    ]);
    // Each entry carries the identifier of the request that caused it.
    const ids = requests.map((response) => String(response.headers['x-request-id']));
    for (const entry of audits) expect(ids).toContain(entry['requestId']);
    expect(new Set(audits.map((entry): unknown => entry['requestId'])).size).toBe(audits.length);
    expect(audits.filter((entry) => entry['changes'] !== null)).toHaveLength(1);

    for (const mail of app.sentMail) secrets.push(mail.token);
    for (const document of await data.raw('employees').find().toArray()) {
      secrets.push(String(document['passwordHash']));
    }
    const trail = JSON.stringify(audits);
    const log = app.logLines.join('\n');
    for (const secret of [...secrets, employee.email, pendingEmployee.email]) {
      expect(trail.includes(secret)).toBe(false);
      expect(log.includes(secret)).toBe(false);
    }
  });

  it('T-SEC-15, 27 returns no credential field from any endpoint', async () => {
    const target = await signedIn();
    const responses = [
      target.response,
      await api.me(target.accessToken),
      await api.patchMe(target.accessToken, { firstName: 'Changed' }),
      await app.client.refresh(target.cookie),
      await api.forgot(target.employee.email),
    ];
    await api.settled();
    responses.push(await api.reset(app.sentMail[0]?.token ?? ''));

    for (const response of responses) {
      expect(response.status).toBeLessThan(300);
      expect(response.text).not.toMatch(
        /passwordHash|credentialToken|tokenHash|"version"|\$2b\$|activatedAt|passwordChangedAt/,
      );
    }
    await expect(EmployeeModel.findById(target.employee._id).lean()).resolves.toMatchObject({
      email: target.employee.email,
    });
  });
});
