/**
 * Sign-in on the real replica set: T-SEC-01, 02, 06, 15, 21 (success counting), and
 * T-CON-06 for deactivation.
 */
import { createHash } from 'node:crypto';
import type { Response } from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { DEFAULT_RATE_LIMITS } from '../../middlewares/rate-limit.js';
import { AuditLogModel } from '../../modules/audit-logs/audit-log.model.js';
import type { AuthDependencies } from '../../modules/auth/dependencies.js';
import { revokeEmployeeSessions } from '../../modules/auth/session.service.js';
import { claimEmployeeVersion } from '../../modules/employees/employee.coordination.js';
import { deactivateEmployeeAccess } from '../../modules/employees/employee.deactivation.js';
import { EmployeeModel } from '../../modules/employees/employee.model.js';
import { odm } from '../../shared/odm.js';
import { runInTransaction } from '../../shared/transaction-runner.js';
import { cookieOf, errorOf, setCookies } from '../support/auth-requests.js';
import { type AuthApp, authData, OPEN_LIMITS, PASSWORD, startAuthApp } from './support/auth.js';
import { createGate } from './support/coordination.js';
import { credentialToken, type ObjectId } from './support/fixtures.js';
import { useTestDatabase } from './support/harness.js';

const data = authData(useTestDatabase());

/** Runs after each password comparison, before sign-in continues. */
let afterVerification: (() => Promise<void>) | undefined;
let comparisons = 0;

const observed = (auth: AuthDependencies): AuthDependencies => ({
  ...auth,
  passwords: {
    ...auth.passwords,
    async verify(password, storedHash) {
      comparisons += 1;
      const matched = await auth.passwords.verify(password, storedHash);
      await afterVerification?.();
      return matched;
    },
  },
});

let app: AuthApp;

beforeAll(async () => {
  app = await startAuthApp({ wrap: observed });
});

afterAll(() => {
  app.close();
});

beforeEach(async () => {
  await data.reset();
  app.clock.reset();
  app.logLines.length = 0;
  afterVerification = undefined;
  comparisons = 0;
});

const login = (email: string, password = PASSWORD, cookie?: string) =>
  app.client.login({ email, password }, cookie);

const deactivate = (employeeId: ObjectId, version = 0) =>
  runInTransaction(odm.connection, (session) =>
    deactivateEmployeeAccess(employeeId, version, app.clock.now(), session),
  );

const storedEmployee = (id: ObjectId) => data.raw('employees').findOne({ _id: id });

/** Everything about a response except what differs between any two requests. */
function comparable(response: Response) {
  const headers: Record<string, unknown> = { ...response.headers };
  for (const name of ['date', 'x-request-id', 'etag', 'connection', 'keep-alive']) {
    Reflect.deleteProperty(headers, name);
  }
  const { code, message } = errorOf(response);
  return { status: response.status, headers, code, message };
}

/** No session of the employee can be used. */
async function liveSessions(employeeId: ObjectId) {
  const sessions = await data.sessions();
  const id = employeeId.toString();
  return sessions.filter((s) => s['revokedAt'] === null && String(s['employeeId']) === id);
}

describe('API-01 successful sign-in', () => {
  it('answers exactly the contract, with the cookie and a stored session', async () => {
    const role = await data.role(['accounts.view', 'customers.view']);
    const employee = await data.employee(app, { roleId: role._id });
    app.clock.freeze();
    const at = app.clock.now();

    const response = await login(`  ${employee.email.toUpperCase()} `);

    expect(response.status).toBe(200);
    const { accessToken } = (response.body as { data: { accessToken: string } }).data;
    expect(response.body).toStrictEqual({
      success: true,
      data: {
        accessToken,
        expiresInSeconds: 900,
        user: {
          id: employee._id.toString(),
          employeeNumber: employee.employeeNumber,
          firstName: employee.firstName,
          lastName: employee.lastName,
          email: employee.email,
          phone: employee.phone,
          role: { id: role._id.toString(), name: role.name },
          permissions: ['customers.view', 'accounts.view'],
          lastLoginAt: at.toISOString(),
        },
      },
    });
    expect(response.headers['cache-control']).toBe('no-store');

    const [cookie = ''] = setCookies(response);
    const token = cookieOf(response).slice('bm_refresh='.length);
    expect(cookie.split('; ').slice(1)).toStrictEqual([
      'Path=/api/v1/auth',
      'HttpOnly',
      'SameSite=Strict',
    ]);

    const [session, ...others] = await data.sessions();
    expect(others).toStrictEqual([]);
    expect(session).toMatchObject({
      employeeId: employee._id,
      refreshTokenHash: createHash('sha256').update(token).digest('hex'),
      previousTokenHash: null,
      rotationCount: 0,
      rememberMe: false,
      expiresAt: new Date(at.getTime() + 24 * 3_600_000),
      revokedAt: null,
    });
    // Sign-in writes `lastLoginAt` only: no version change and no profile timestamp.
    await expect(storedEmployee(employee._id)).resolves.toStrictEqual({
      ...employee,
      lastLoginAt: at,
    });
    const audits = await data.audits();
    expect(audits).toHaveLength(1);
    expect(audits[0]).toMatchObject({
      action: 'auth.login.succeeded',
      employeeId: employee._id,
      entityType: 'Employee',
      entityId: employee._id,
      changes: null,
      requestId: response.headers['x-request-id'],
    });
  });

  it('with Remember Me lasts 7 days, and the cookie for the same time', async () => {
    const employee = await data.employee(app);
    app.clock.freeze();

    const { response } = await app.signIn(employee.email, { rememberMe: true });

    expect(setCookies(response)[0]?.split('; ').slice(1)).toStrictEqual([
      'Max-Age=604800',
      'Path=/api/v1/auth',
      'HttpOnly',
      'SameSite=Strict',
    ]);
    const [session] = await data.sessions();
    expect(session).toMatchObject({
      rememberMe: true,
      expiresAt: new Date(app.clock.now().getTime() + 7 * 24 * 3_600_000),
    });
  });

  it('marks the cookie Secure when the application URL is HTTPS', async () => {
    const secure = await startAuthApp({ env: { APP_BASE_URL: 'https://localhost:5173' } });
    try {
      const employee = await data.employee(secure);
      const { response } = await secure.signIn(employee.email);

      expect(setCookies(response)[0]).toContain('; Secure;');
    } finally {
      secure.close();
    }
  });

  it('accepts the other Unicode form of the same password', async () => {
    const password = 'Une phrase très secrète à retenir';
    const employee = await data.employee(app, {
      passwordHash: await app.auth.passwords.hash(password.normalize('NFC')),
    });

    expect((await login(employee.email, password.normalize('NFD'))).status).toBe(200);
  });
});

describe('T-SEC-01 and T-SEC-02 every credential failure is the same', () => {
  it('answers, compares, and audits alike for each cause', async () => {
    const active = await data.employee(app);
    const inactive = await data.employee(app, { status: 'inactive' });
    const pending = await data.employee(app, { activatedAt: null, passwordHash: null });
    const unactivated = await data.employee(app, { activatedAt: null });
    const cases: readonly [string, string, string, ObjectId | null][] = [
      ['unknown email', 'nobody@example.test', PASSWORD, null],
      ['wrong password', active.email, `${PASSWORD}x`, active._id],
      ['inactive employee', inactive.email, PASSWORD, inactive._id],
      ['pending employee', pending.email, PASSWORD, pending._id],
      ['not activated', unactivated.email, PASSWORD, unactivated._id],
      ['over 72 bytes', active.email, PASSWORD.padEnd(73, 'x'), active._id],
      ['72 bytes exceeded by Arabic text', active.email, 'م'.repeat(37), active._id],
      ['a NUL character', active.email, `${PASSWORD}\0`, active._id],
    ];

    const answers = [];
    for (const [label, email, password, entityId] of cases) {
      await data.raw('auditLogs').deleteMany({});
      comparisons = 0;
      const response = await login(email, password);
      answers.push(comparable(response));

      expect(comparisons, label).toBe(1);
      const audits = await data.audits();
      expect(audits, label).toHaveLength(1);
      expect(audits[0], label).toMatchObject({
        action: 'auth.login.failed',
        employeeId: null,
        entityType: 'Employee',
        entityId,
        changes: null,
      });
      expect(JSON.stringify(audits), label).not.toContain('@example.test');
    }

    const [first] = answers;
    expect(first).toMatchObject({
      status: 401,
      code: 'INVALID_CREDENTIALS',
      message: 'The email or password is incorrect.',
    });
    expect(first?.headers).not.toHaveProperty('set-cookie');
    for (const answer of answers) expect(answer).toStrictEqual(first);
    await expect(data.sessions()).resolves.toStrictEqual([]);
  });

  it('answers the same when the failure cannot be audited (S4-5)', async () => {
    const employee = await data.employee(app);
    const usual = await login(employee.email, 'wrong words entirely');
    vi.spyOn(AuditLogModel, 'create').mockRejectedValueOnce(new Error('do-not-log'));

    const response = await login(employee.email, 'wrong words entirely');

    expect(comparable(response)).toStrictEqual(comparable(usual));
    await expect(data.audits()).resolves.toHaveLength(1);
    const log = app.logLines.join('\n');
    expect(log).toContain('a failed sign-in could not be audited');
    expect(log).not.toMatch(/do-not-log|wrong words|@example\.test/);
  });

  it('changes nothing when the success cannot be audited (BR-AUD-01)', async () => {
    const employee = await data.employee(app);
    const earlier = await app.signIn(employee.email);
    const before = await data.snapshot();
    vi.spyOn(AuditLogModel, 'create').mockRejectedValueOnce(new Error('synthetic failure'));

    const response = await login(employee.email, PASSWORD, earlier.cookie);

    expect(response.status).toBe(500);
    expect(setCookies(response)).toStrictEqual([]);
    await expect(data.snapshot()).resolves.toStrictEqual(before);
  });
});

describe('T-SEC-06 sign-in replaces the session of a presented cookie', () => {
  it('revokes it, for a current or a superseded token', async () => {
    const employee = await data.employee(app);
    const first = await app.signIn(employee.email);
    const second = await app.signIn(employee.email);
    // Rotated, so the earlier cookie of the second session is superseded.
    expect((await app.client.refresh(second.cookie)).status).toBe(200);

    await app.signIn(employee.email, { cookie: first.cookie });
    await app.signIn(employee.email, { cookie: second.cookie });

    for (const old of [first, second]) {
      await expect(data.session(old.sessionId)).resolves.toMatchObject({
        revokedReason: 'replaced_at_sign_in',
      });
    }
    expect(errorOf(await app.client.refresh(first.cookie)).code).toBe('SESSION_REVOKED');
    await expect(liveSessions(employee._id)).resolves.toHaveLength(2);
    // The replacement is covered by the sign-in entry.
    await expect(data.audits('auth.logout')).resolves.toStrictEqual([]);
  });

  it('writes only that session when it belongs to another employee (R6)', async () => {
    const one = await data.employee(app);
    const two = await data.employee(app);
    const kept = await app.signIn(one.email);
    const replaced = await app.signIn(one.email);
    const before = await storedEmployee(one._id);

    await app.signIn(two.email, { cookie: replaced.cookie });

    await expect(data.session(replaced.sessionId)).resolves.toMatchObject({
      revokedReason: 'replaced_at_sign_in',
    });
    await expect(data.session(kept.sessionId)).resolves.toMatchObject({ revokedAt: null });
    await expect(storedEmployee(one._id)).resolves.toStrictEqual(before);
  });

  it('ignores a forged cookie, and revokes nothing on a failed sign-in', async () => {
    const employee = await data.employee(app);
    const existing = await app.signIn(employee.email);
    const forged = `bm_refresh=${existing.sessionId}.${'A'.repeat(43)}.${'A'.repeat(43)}`;

    await app.signIn(employee.email, { cookie: forged });
    const failed = await login(employee.email, 'wrong words entirely', existing.cookie);

    expect(setCookies(failed)).toStrictEqual([]);
    await expect(data.session(existing.sessionId)).resolves.toMatchObject({ revokedAt: null });
  });
});

describe('simultaneous sign-ins', () => {
  it('opens one audited session for each success of the same employee', async () => {
    const employee = await data.employee(app);

    const responses = await Promise.all(Array.from({ length: 6 }, () => login(employee.email)));

    const succeeded = responses.filter((response) => response.status === 200);
    for (const response of responses) {
      if (response.status === 200) continue;
      expect(errorOf(response).code).toBe('CONCURRENT_MODIFICATION');
      expect(setCookies(response)).toStrictEqual([]);
    }
    expect(succeeded.length).toBeGreaterThan(0);
    await expect(liveSessions(employee._id)).resolves.toHaveLength(succeeded.length);
    await expect(data.audits('auth.login.succeeded')).resolves.toHaveLength(succeeded.length);
    expect(new Set(succeeded.map(cookieOf)).size).toBe(succeeded.length);
  });

  it('replaces a shared old session exactly once', async () => {
    const employee = await data.employee(app);
    const old = await app.signIn(employee.email);

    const responses = await Promise.all(
      [1, 2].map(() => login(employee.email, PASSWORD, old.cookie)),
    );

    expect(responses.map((response) => response.status)).toStrictEqual([200, 200]);
    await expect(data.session(old.sessionId)).resolves.toMatchObject({
      revokedReason: 'replaced_at_sign_in',
    });
    await expect(liveSessions(employee._id)).resolves.toHaveLength(2);
  });
});

describe('T-SEC-02 deactivation revokes every session', () => {
  it('ends all of that employee’s credentials, and only theirs (R6)', async () => {
    const employee = await data.employee(app, { credentialToken: credentialToken() });
    const bystander = await data.employee(app);
    const sessions = [await app.signIn(employee.email), await app.signIn(employee.email)];
    const other = await app.signIn(bystander.email);

    await expect(deactivate(employee._id)).resolves.toBe(true);

    for (const old of sessions) {
      await expect(data.session(old.sessionId)).resolves.toMatchObject({
        revokedReason: 'employee_deactivated',
      });
      expect(errorOf(await app.client.refresh(old.cookie)).code).toBe('SESSION_REVOKED');
      const request = await app.client.get('/fixture/signed-in', old.accessToken);
      expect(errorOf(request).code).toBe('SESSION_REVOKED');
    }
    expect(errorOf(await login(employee.email)).code).toBe('INVALID_CREDENTIALS');
    const stored = await storedEmployee(employee._id);
    expect(stored).toMatchObject({ status: 'inactive', version: 1 });
    expect(stored).not.toHaveProperty('credentialToken');
    expect((await app.client.refresh(other.cookie)).status).toBe(200);
  });

  it('writes nothing for a stale version, and needs a transaction', async () => {
    const employee = await data.employee(app);
    await app.signIn(employee.email);
    const before = await data.snapshot();

    await expect(deactivate(employee._id, 5)).resolves.toBe(false);
    const session = await odm.connection.startSession();
    try {
      await expect(
        deactivateEmployeeAccess(employee._id, 0, app.clock.now(), session),
      ).rejects.toThrow('transaction');
      await expect(
        revokeEmployeeSessions(employee._id, 'password_change', app.clock.now(), session),
      ).rejects.toThrow('transaction');
    } finally {
      await session.endSession();
    }

    await expect(data.snapshot()).resolves.toStrictEqual(before);
  });
});

describe('T-CON-06 sign-in racing deactivation or a credential change', () => {
  /** Runs `change` once, between password verification and the sign-in transaction. */
  function onceAfterVerification(change: () => Promise<unknown>): void {
    afterVerification = async () => {
      afterVerification = undefined;
      await change();
    };
  }

  const bumpVersion = (id: ObjectId, changes: Record<string, unknown> = {}) =>
    runInTransaction(odm.connection, async (session) => {
      const current = await EmployeeModel.findById(id).session(session).lean();
      if (current === null) throw new Error('missing');
      if (!(await claimEmployeeVersion(id, current.version, session))) throw new Error('lost');
      await EmployeeModel.updateOne({ _id: id }, { $set: changes }, { session });
    });

  it('refuses when deactivation commits after the password was verified', async () => {
    const employee = await data.employee(app);
    onceAfterVerification(() => deactivate(employee._id));

    const response = await login(employee.email);

    expect(errorOf(response).code).toBe('INVALID_CREDENTIALS');
    expect(setCookies(response)).toStrictEqual([]);
    // Read and verified again before refusing.
    expect(comparisons).toBe(2);
    await expect(data.sessions()).resolves.toStrictEqual([]);
    await expect(data.audits('auth.login.succeeded')).resolves.toStrictEqual([]);
    await expect(data.audits('auth.login.failed')).resolves.toHaveLength(1);
  });

  it('refuses when the password changes after it was verified', async () => {
    const employee = await data.employee(app);
    const passwordHash = await app.auth.passwords.hash('another phrase altogether');
    onceAfterVerification(() => bumpVersion(employee._id, { passwordHash }));

    const response = await login(employee.email);

    expect(errorOf(response).code).toBe('INVALID_CREDENTIALS');
    await expect(data.sessions()).resolves.toStrictEqual([]);
  });

  it('verifies again and succeeds when the change keeps the employee usable', async () => {
    const employee = await data.employee(app);
    onceAfterVerification(() => bumpVersion(employee._id));

    const response = await login(employee.email);

    expect(response.status).toBe(200);
    expect(comparisons).toBe(2);
    await expect(data.sessions()).resolves.toHaveLength(1);
  });

  it('gives up after three lost claims with CONCURRENT_MODIFICATION', async () => {
    const employee = await data.employee(app);
    afterVerification = () => bumpVersion(employee._id);

    const response = await login(employee.email);

    expect(response.status).toBe(409);
    expect(errorOf(response).code).toBe('CONCURRENT_MODIFICATION');
    expect(comparisons).toBe(3);
    expect(setCookies(response)).toStrictEqual([]);
    await expect(data.sessions()).resolves.toStrictEqual([]);
  });

  it('leaves no session when the claim meets an uncommitted deactivation', async () => {
    const employee = await data.employee(app);
    const written = createGate();
    let deactivation: Promise<unknown> = Promise.resolve();
    onceAfterVerification(async () => {
      // Writes, then stays uncommitted for a moment while sign-in tries its claim.
      deactivation = runInTransaction(odm.connection, async (session) => {
        await deactivateEmployeeAccess(employee._id, 0, app.clock.now(), session);
        written.open();
        await new Promise((resolve) => setTimeout(resolve, 40));
      });
      await written.opened;
    });

    const response = await login(employee.email);
    await deactivation;

    expect([401, 409]).toContain(response.status);
    expect(setCookies(response)).toStrictEqual([]);
    await expect(data.sessions()).resolves.toStrictEqual([]);
  });

  it('revokes a session that was committed first', async () => {
    const employee = await data.employee(app);
    const signedIn = await app.signIn(employee.email);

    await deactivate(employee._id);

    await expect(liveSessions(employee._id)).resolves.toStrictEqual([]);
    expect(errorOf(await app.client.refresh(signedIn.cookie)).code).toBe('SESSION_REVOKED');
  });

  it('leaves no surviving session in truly parallel runs', async () => {
    const outcomes = new Set<number>();
    for (let round = 0; round < 24; round += 1) {
      const employee = await data.employee(app);
      const [response] = await Promise.all([
        login(employee.email),
        new Promise((resolve) => setTimeout(resolve, round % 12)).then(() =>
          deactivate(employee._id),
        ),
      ]);
      outcomes.add(response.status);

      await expect(liveSessions(employee._id)).resolves.toStrictEqual([]);
      if (response.status !== 200) continue;
      // Credentials issued moments before the revocation work no longer.
      const again = await app.client.refresh(cookieOf(response));
      expect(errorOf(again).code).toBe('SESSION_REVOKED');
      const { accessToken } = (response.body as { data: { accessToken: string } }).data;
      const request = await app.client.get('/fixture/signed-in', accessToken);
      expect(errorOf(request).code).toBe('SESSION_REVOKED');
    }
    for (const status of outcomes) expect([200, 401, 409]).toContain(status);
  });
});

describe('T-SEC-21 the sign-in limits with a database', () => {
  it('counts only failures: successes never use the budget', async () => {
    const limited = await startAuthApp({
      rateLimits: {
        ...OPEN_LIMITS,
        loginPerIpAndEmail: DEFAULT_RATE_LIMITS.loginPerIpAndEmail,
        loginPerIp: 7,
      },
    });
    try {
      const employee = await data.employee(limited);
      const other = await data.employee(limited);
      const attempt = (email: string, password = PASSWORD) =>
        limited.client.login({ email, password });

      for (let n = 0; n < 9; n += 1) expect((await attempt(employee.email)).status).toBe(200);
      for (let n = 0; n < 5; n += 1) {
        expect((await attempt(employee.email, 'wrong words entirely')).status).toBe(401);
      }
      const before = await data.snapshot();
      // The sixth is refused although the password is right, and is not audited.
      const refused = await attempt(employee.email);
      expect(refused.status).toBe(429);
      expect(setCookies(refused)).toStrictEqual([]);
      await expect(data.snapshot()).resolves.toStrictEqual(before);

      expect((await attempt(other.email)).status).toBe(200);
      for (let n = 0; n < 2; n += 1) {
        expect((await attempt(other.email, 'wrong words entirely')).status).toBe(401);
      }
      // Seven failures from one address: now every email is refused.
      expect((await attempt(other.email)).status).toBe(429);
    } finally {
      limited.close();
    }
  });
});

describe('T-SEC-15 nothing sensitive in responses or logs', () => {
  it('keeps credentials and personal data out of every log line', async () => {
    const employee = await data.employee(app);
    const signedIn = await app.signIn(employee.email);
    await login(employee.email, 'wrong words entirely');
    await login('nobody@example.test');
    const rotated = await app.client.refresh(signedIn.cookie);
    await app.client.get('/fixture/signed-in', signedIn.accessToken);
    await app.client.refresh(signedIn.cookie);
    await app.client.logout(cookieOf(rotated));
    vi.spyOn(EmployeeModel, 'findOne').mockImplementationOnce(() => {
      throw new Error(`${employee.email} ${PASSWORD}`);
    });
    expect((await login(employee.email)).status).toBe(500);

    const stored = await storedEmployee(employee._id);
    const hashes = (await data.sessions()).map((s) => String(s['refreshTokenHash']));
    const log = app.logLines.join('\n');
    expect(log).toContain('request completed');
    const secrets = [
      PASSWORD,
      'wrong words',
      employee.email,
      'nobody@example.test',
      employee.phone,
      signedIn.accessToken,
      signedIn.cookie.slice('bm_refresh='.length),
      cookieOf(rotated).slice('bm_refresh='.length),
      String(stored?.['passwordHash']),
      ...hashes,
      'Bearer',
      'bm_refresh',
    ];
    for (const secret of secrets) expect(log.includes(secret)).toBe(false);

    for (const body of [signedIn.response.text, rotated.text]) {
      expect(body).not.toMatch(/passwordHash|credentialToken|version|TokenHash|\$2b\$|bm_refresh/);
    }
    // The refresh token travels in the cookie only.
    expect(signedIn.response.text).not.toContain(signedIn.cookie.slice('bm_refresh='.length));
  });
});
