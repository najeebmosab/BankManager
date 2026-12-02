/**
 * Forgot password, reset, and activation on the real replica set: T-SEC-16, 19, 25,
 * T-CON-04 and 07, decision D2, and the limits that need a database.
 */
import { randomUUID } from 'node:crypto';
import { readdir, readFile, rm } from 'node:fs/promises';
import path from 'node:path';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { connectDatabase, disconnectDatabase } from '../../config/database.js';
import { REPOSITORY_ROOT } from '../../config/local-files.js';
import { DEFAULT_RATE_LIMITS } from '../../middlewares/rate-limit.js';
import { AuditLogModel } from '../../modules/audit-logs/audit-log.model.js';
import { createBlocklistSource } from '../../modules/auth/blocklist.js';
import { hashCredentialToken } from '../../modules/auth/credential-token.js';
import { createFileMailSender } from '../../modules/auth/file-mail.js';
import type { CredentialMail, MailSender } from '../../modules/auth/mail.js';
import { claimEmployeeVersion } from '../../modules/employees/employee.coordination.js';
import { deactivateEmployeeAccess } from '../../modules/employees/employee.deactivation.js';
import { odm } from '../../shared/odm.js';
import { runInTransaction } from '../../shared/transaction-runner.js';
import { errorOf, setCookies } from '../support/auth-requests.js';
import { authTestEnv } from '../support/auth-env.js';
import { type AuthApp, authData, OPEN_LIMITS, PASSWORD, startAuthApp } from './support/auth.js';
import { createGate } from './support/coordination.js';
import { credentialToken, type ObjectId, settingsDocument } from './support/fixtures.js';
import { testConfig, useTestDatabase } from './support/harness.js';
import { accountRequests, NEW_PASSWORD, OTHER_PASSWORD, pause } from './support/recovery.js';

const data = authData(useTestDatabase());

/** Replaces delivery for one test; by default messages are collected. */
let deliver: MailSender['send'] | undefined;
let app: AuthApp;
const api = accountRequests(() => app);

beforeAll(async () => {
  app = await startAuthApp({
    wrap: (auth) => ({
      ...auth,
      mail: { send: (message) => (deliver ?? auth.mail.send.bind(auth.mail))(message) },
    }),
  });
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
  deliver = undefined;
});

const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
const ACCEPTED = {
  success: true,
  data: { message: 'If the account exists, instructions have been sent.' },
};

const stored = (id: ObjectId) => data.raw('employees').findOne({ _id: id });
const storedToken = async (id: ObjectId) =>
  (await stored(id))?.['credentialToken'] as Record<string, unknown> | undefined;

/** An employee who has never set a password. */
const pending = (changes: Record<string, unknown> = {}) =>
  data.employee(app, { passwordHash: null, activatedAt: null, ...changes });

const signIn = (email: string, password: string) => app.client.login({ email, password });

function expectInvalidToken(response: Awaited<ReturnType<typeof api.reset>>): void {
  expect(response.status).toBe(400);
  expect(errorOf(response)).toStrictEqual({
    code: 'INVALID_OR_EXPIRED_TOKEN',
    message: 'The link is invalid or has expired.',
    requestId: response.headers['x-request-id'],
  });
}

describe('API-06 forgot password', () => {
  it('T-SEC-16 answers every case alike, and mails only the usable ones', async () => {
    const active = await data.employee(app);
    const unactivated = await pending();
    const inactive = await data.employee(app, { status: 'inactive' });
    const inactivePending = await pending({ status: 'inactive' });
    const recent = await data.employee(app, {
      credentialToken: credentialToken({
        purpose: 'password_reset',
        issuedAt: new Date(),
        expiresAt: new Date(Date.now() + HOUR),
      }),
    });

    const answers = [];
    for (const email of [
      'nobody@example.test',
      active.email,
      unactivated.email,
      inactive.email,
      inactivePending.email,
      recent.email,
    ]) {
      const response = await api.forgot(email);
      const headers: Record<string, unknown> = { ...response.headers };
      for (const name of ['date', 'x-request-id', 'etag', 'connection', 'keep-alive']) {
        Reflect.deleteProperty(headers, name);
      }
      answers.push({ status: response.status, body: response.body as unknown, headers });
    }
    await api.settled();

    expect(answers[0]).toMatchObject({ status: 202, body: ACCEPTED });
    expect(answers[0]?.headers['cache-control']).toBe('no-store');
    expect(answers[0]?.headers).not.toHaveProperty('set-cookie');
    for (const answer of answers) expect(answer).toStrictEqual(answers[0]);
    // The two pieces of work run side by side, so their order is not fixed.
    expect(app.sentMail.map(({ to, purpose }) => `${purpose} ${to}`).sort()).toStrictEqual([
      `activation ${unactivated.email}`,
      `password_reset ${active.email}`,
    ]);
    for (const employee of [inactive, inactivePending, recent]) {
      await expect(stored(employee._id)).resolves.toStrictEqual(employee);
    }
    await expect(data.audits()).resolves.toHaveLength(2);
  });

  it('answers before the work is done, so the answer cannot depend on it', async () => {
    const employee = await data.employee(app);
    const held = createGate();
    const reached = createGate();
    deliver = async () => {
      reached.open();
      await held.opened;
    };

    const response = await api.forgot(employee.email);
    await reached.opened;

    expect(response.body).toStrictEqual(ACCEPTED);
    await expect(app.auth.tasks.settle(20)).resolves.toBe(false);
    held.open();
    await api.settled();
  });

  it.each([
    ['password_reset', 15 * MINUTE],
    ['activation', 24 * HOUR],
  ] as const)('stores a %s token as a hash only, with its audit entry', async (purpose, life) => {
    app.clock.freeze();
    const employee = await (purpose === 'activation' ? pending() : data.employee(app));
    let committed: unknown;
    let mailed: CredentialMail | undefined;
    // Observed at the moment of sending: the token is already committed.
    deliver = async (message) => {
      mailed = message;
      committed = await storedToken(employee._id);
    };

    const response = await api.forgot(`  ${employee.email.toUpperCase()} `);
    await api.settled();

    const at = app.clock.now();
    expect(mailed).toStrictEqual({
      purpose,
      to: employee.email,
      token: expect.stringMatching(/^[A-Za-z0-9_-]{43}$/) as unknown,
      expiresAt: new Date(at.getTime() + life),
    });
    const token = mailed?.token ?? '';
    expect(committed).toStrictEqual({
      tokenHash: hashCredentialToken(token),
      purpose,
      expiresAt: new Date(at.getTime() + life),
      issuedAt: at,
      issuedBy: null,
    });
    await expect(stored(employee._id)).resolves.toMatchObject({ version: 1 });
    const [audit, ...others] = await data.audits();
    expect(others).toStrictEqual([]);
    expect(audit).toMatchObject({
      action: 'auth.password.reset_requested',
      employeeId: null,
      entityType: 'Employee',
      entityId: employee._id,
      changes: null,
      requestId: response.headers['x-request-id'],
    });
    expect(JSON.stringify(await data.snapshot())).not.toContain(token);
    expect(response.text + app.logLines.join('\n')).not.toContain(token);
  });

  it('T-SEC-16 issues no new token within 5 minutes, then replaces the old one', async () => {
    app.clock.freeze();
    const employee = await data.employee(app);
    const first = await api.requestToken(employee.email, 'password_reset');
    app.clock.advance(5 * MINUTE - 1);

    await api.forgot(employee.email);
    await api.settled();

    expect(app.sentMail).toHaveLength(1);
    await expect(storedToken(employee._id)).resolves.toMatchObject({
      tokenHash: hashCredentialToken(first),
    });
    app.clock.advance(1);
    const second = await api.requestToken(employee.email, 'password_reset');

    expect(second).not.toBe(first);
    expectInvalidToken(await api.reset(first));
    expect((await api.reset(second)).status).toBe(200);
  });

  it('issues one token for many simultaneous requests', async () => {
    for (let round = 0; round < 3; round += 1) {
      const employee = await data.employee(app);
      app.sentMail.length = 0;

      const responses = await Promise.all(
        Array.from({ length: 8 }, () => api.forgot(employee.email)),
      );
      await api.settled();

      expect(responses.map((response) => response.status)).toStrictEqual(Array(8).fill(202));
      expect(app.sentMail).toHaveLength(1);
      await expect(stored(employee._id)).resolves.toMatchObject({ version: 1 });
      await expect(data.raw('auditLogs').countDocuments({ entityId: employee._id })).resolves.toBe(
        1,
      );
    }
  });

  it('writes no token when the audit entry cannot be written', async () => {
    const employee = await data.employee(app);
    vi.spyOn(AuditLogModel, 'create').mockRejectedValueOnce(new Error('synthetic failure'));

    expect((await api.forgot(employee.email)).status).toBe(202);
    await api.settled();

    await expect(stored(employee._id)).resolves.toStrictEqual(employee);
    expect(app.sentMail).toStrictEqual([]);
  });
});

describe('D2: the answer stays 202 when the work fails', () => {
  const failureLog = () =>
    app.logLines.find((line) => line.includes('a recovery request could not be completed'));

  function expectSafeLog(email: string): void {
    expect(failureLog()).toBeDefined();
    expect(app.logLines.join('\n')).not.toMatch(
      new RegExp(`${email}|synthetic-detail|token=|[A-Za-z0-9_-]{43}`),
    );
  }

  it('on a real write conflict that outlasts every attempt', async () => {
    const employee = await data.employee(app);
    const session = await odm.connection.startSession();
    try {
      session.startTransaction();
      await claimEmployeeVersion(employee._id, 0, session);

      const response = await api.forgot(employee.email);
      expect(response.body).toStrictEqual(ACCEPTED);
      await api.settled();

      expectSafeLog(employee.email);
      expect(failureLog()).toContain('TransactionError');
    } finally {
      await session.abortTransaction();
      await session.endSession();
    }
    await expect(stored(employee._id)).resolves.toStrictEqual(employee);
    expect(app.sentMail).toStrictEqual([]);
    await expect(data.audits()).resolves.toStrictEqual([]);
  });

  it('on a mail failure, keeping the token until the cooldown allows another', async () => {
    app.clock.freeze();
    const employee = await data.employee(app);
    deliver = () => Promise.reject(new Error(`synthetic-detail ${employee.email}`));

    expect((await api.forgot(employee.email)).body).toStrictEqual(ACCEPTED);
    await api.settled();

    expectSafeLog(employee.email);
    await expect(storedToken(employee._id)).resolves.toBeDefined();
    deliver = undefined;
    app.clock.advance(5 * MINUTE);
    await expect(api.requestToken(employee.email, 'password_reset')).resolves.toBeTruthy();
  });

  it('with an unavailable database', async () => {
    const employee = await data.employee(app);
    await disconnectDatabase();
    try {
      const response = await api.forgot(employee.email);

      expect(response.status).toBe(202);
      expect(response.body).toStrictEqual(ACCEPTED);
      await api.settled();
      expectSafeLog(employee.email);
    } finally {
      await connectDatabase(testConfig('app'));
    }
    expect(app.sentMail).toStrictEqual([]);
  });
});

describe('API-07 password reset', () => {
  it('sets the password, ends every session, and audits, without signing in', async () => {
    const employee = await data.employee(app);
    const bystander = await data.employee(app);
    const sessions = [await app.signIn(employee.email), await app.signIn(employee.email)];
    const other = await app.signIn(bystander.email);
    const token = await api.requestToken(employee.email, 'password_reset');
    app.clock.freeze();

    const response = await api.reset(token);

    expect(response.status).toBe(200);
    expect(response.body).toStrictEqual({ success: true, data: {} });
    expect(setCookies(response)).toStrictEqual([]);
    expect(response.headers['cache-control']).toBe('no-store');
    const after = await stored(employee._id);
    expect(after).toMatchObject({
      passwordChangedAt: app.clock.now(),
      activatedAt: employee.activatedAt,
      version: 2,
    });
    expect(after).not.toHaveProperty('credentialToken');
    for (const old of sessions) {
      await expect(data.session(old.sessionId)).resolves.toMatchObject({
        revokedReason: 'password_reset',
      });
      expect(errorOf(await app.client.refresh(old.cookie)).code).toBe('SESSION_REVOKED');
      expect(errorOf(await api.me(old.accessToken)).code).toBe('SESSION_REVOKED');
    }
    // R6: only this employee.
    expect((await api.me(other.accessToken)).status).toBe(200);
    expect((await app.client.refresh(other.cookie)).status).toBe(200);
    const [audit, ...others] = await data.audits('auth.password.reset');
    expect(others).toStrictEqual([]);
    expect(audit).toMatchObject({
      employeeId: null,
      entityId: employee._id,
      changes: null,
      requestId: response.headers['x-request-id'],
    });
    expect(errorOf(await signIn(employee.email, PASSWORD)).code).toBe('INVALID_CREDENTIALS');
    expect((await signIn(employee.email, NEW_PASSWORD)).status).toBe(200);
  });

  it('T-SEC-16 refuses a used, an unknown, and an expired token alike', async () => {
    app.clock.freeze();
    const used = await data.employee(app);
    const expiring = await data.employee(app);
    const usedToken = await api.requestToken(used.email, 'password_reset');
    expect((await api.reset(usedToken)).status).toBe(200);
    const lastMoment = await api.requestToken(expiring.email, 'password_reset');
    app.clock.advance(15 * MINUTE);
    const before = await data.snapshot();

    for (const token of [usedToken, lastMoment, 'A'.repeat(43), 'not a token']) {
      expectInvalidToken(await api.reset(token, OTHER_PASSWORD));
    }

    await expect(data.snapshot()).resolves.toStrictEqual(before);
    // The expiry decides, and only it: a millisecond earlier the token works.
    app.clock.advance(-1);
    expect((await api.reset(lastMoment)).status).toBe(200);
  });

  it.each([
    ['an activation token of an activated employee', 'activation', new Date()],
    ['a reset token of a pending employee', 'password_reset', null],
  ] as const)('refuses %s (wrong purpose)', async (_label, purpose, activatedAt) => {
    const token = `synthetic-${randomUUID()}`;
    const employee = await data.employee(app, {
      activatedAt,
      passwordHash: activatedAt === null ? null : await app.auth.passwords.hash(PASSWORD),
      credentialToken: credentialToken({
        tokenHash: hashCredentialToken(token),
        purpose,
        expiresAt: new Date(Date.now() + HOUR),
      }),
    });

    expectInvalidToken(await api.reset(token));

    await expect(stored(employee._id)).resolves.toStrictEqual(employee);
  });

  it('checks the token before the password', async () => {
    expectInvalidToken(await api.reset('A'.repeat(43), 'short'));
  });

  it('refuses the token of a deactivated employee, even if it was kept', async () => {
    const employee = await data.employee(app);
    const token = await api.requestToken(employee.email, 'password_reset');
    await data.raw('employees').updateOne({ _id: employee._id }, { $set: { status: 'inactive' } });

    expectInvalidToken(await api.reset(token));
  });

  const refusals: readonly [string, (email: string) => string, string][] = [
    ['too short', () => 'Fourteen chars', 'Use at least 15 characters.'],
    [
      'too long in bytes',
      () => 'م'.repeat(37),
      'This password is too long: the limit is 72 bytes, and non-Latin characters use more than one.',
    ],
    [
      'a NUL character',
      () => 'Seven quiet rivers\0cross',
      'This password contains a character that is not allowed.',
    ],
    [
      'built from the bank name',
      () => 'North Harbor North Harbor 1',
      'This password is built only from the bank name or your email address. Choose a different one.',
    ],
    [
      'built from the email address',
      (email) => `${email.split('@')[0] ?? ''}-2026-2027-2028`,
      'This password is built only from the bank name or your email address. Choose a different one.',
    ],
    [
      'a short repetition',
      () => 'abababababababab',
      'This password repeats a short pattern. Choose a different one.',
    ],
  ];

  it.each(refusals)(
    'refuses a password that is %s, with its message, and keeps the token',
    async (_label, password, message) => {
      await data.raw('settings').insertOne(settingsDocument({ bankName: 'North Harbor' }));
      const employee = await data.employee(app, { email: 'marigold.quartz@example.test' });
      const token = await api.requestToken(employee.email, 'password_reset');
      const before = await data.snapshot();
      const refused = password(employee.email);

      const response = await api.reset(token, refused);

      expect(response.status).toBe(400);
      expect(errorOf(response)).toStrictEqual({
        code: 'PASSWORD_POLICY_VIOLATION',
        message: 'The password does not meet the password policy.',
        details: [{ field: 'newPassword', message }],
        requestId: response.headers['x-request-id'],
      });
      expect(response.text + app.logLines.join('\n')).not.toContain(refused);
      await expect(data.snapshot()).resolves.toStrictEqual(before);
      expect((await api.reset(token)).status).toBe(200);
    },
  );

  it('answers 503 and keeps the token when the blocklist cannot be read', async () => {
    const employee = await data.employee(app);
    const token = await api.requestToken(employee.email, 'password_reset');
    const broken = await startAuthApp({
      wrap: (auth) => ({
        ...auth,
        // A configured index that does not exist.
        blocklist: createBlocklistSource(
          { mode: 'index', indexPath: path.join(REPOSITORY_ROOT, '.local', randomUUID()) },
          'test',
        ),
      }),
    });
    try {
      const response = await accountRequests(() => broken).reset(token);

      expect(response.status).toBe(503);
      await expect(storedToken(employee._id)).resolves.toBeDefined();
    } finally {
      broken.close();
    }
    expect((await api.reset(token)).status).toBe(200);
  });

  it('changes nothing when the audit entry cannot be written', async () => {
    const employee = await data.employee(app);
    await app.signIn(employee.email);
    const token = await api.requestToken(employee.email, 'password_reset');
    const before = await data.snapshot();
    vi.spyOn(AuditLogModel, 'create').mockRejectedValueOnce(new Error('synthetic failure'));

    expect((await api.reset(token)).status).toBe(500);

    await expect(data.snapshot()).resolves.toStrictEqual(before);
    expect((await api.reset(token)).status).toBe(200);
  });
});

describe('T-SEC-19 the activation lifecycle', () => {
  it('allows no sign-in before activation, activates once, and signs nobody in', async () => {
    const employee = await pending();
    expect(errorOf(await signIn(employee.email, NEW_PASSWORD)).code).toBe('INVALID_CREDENTIALS');
    const token = await api.requestToken(employee.email, 'activation');
    expect(errorOf(await signIn(employee.email, NEW_PASSWORD)).code).toBe('INVALID_CREDENTIALS');
    app.clock.freeze();

    const response = await api.reset(token);

    expect(response.body).toStrictEqual({ success: true, data: {} });
    expect(setCookies(response)).toStrictEqual([]);
    await expect(data.sessions()).resolves.toStrictEqual([]);
    const at = app.clock.now();
    const after = await stored(employee._id);
    expect(after).toMatchObject({ activatedAt: at, passwordChangedAt: at, status: 'active' });
    expect(after).not.toHaveProperty('credentialToken');
    const [audit] = await data.audits('auth.account.activated');
    expect(audit).toMatchObject({ employeeId: null, entityId: employee._id, changes: null });
    await expect(data.audits('auth.password.reset')).resolves.toStrictEqual([]);
    expectInvalidToken(await api.reset(token, OTHER_PASSWORD));
    expect((await signIn(employee.email, NEW_PASSWORD)).status).toBe(200);
  });

  it('expires after 24 hours and is reissued through forgot-password', async () => {
    app.clock.freeze();
    const employee = await pending();
    const first = await api.requestToken(employee.email, 'activation');
    app.clock.advance(24 * HOUR);
    expectInvalidToken(await api.reset(first));

    const second = await api.requestToken(employee.email, 'activation');
    app.clock.advance(24 * HOUR - 1);

    expect((await api.reset(second)).status).toBe(200);
  });

  it('applies the same policy, keeping the token', async () => {
    const employee = await pending();
    const token = await api.requestToken(employee.email, 'activation');

    const refused = await api.reset(token, 'short');

    expect(errorOf(refused).code).toBe('PASSWORD_POLICY_VIOLATION');
    await expect(stored(employee._id)).resolves.toMatchObject({ activatedAt: null });
    expect((await api.reset(token)).status).toBe(200);
  });
});

describe('T-CON-04 concurrent token consumption', () => {
  it.each(['password_reset', 'activation'] as const)('succeeds once: %s', async (purpose) => {
    for (let round = 0; round < 4; round += 1) {
      const employee = await (purpose === 'activation' ? pending() : data.employee(app));
      const token = await api.requestToken(employee.email, purpose);
      const passwords = Array.from(
        { length: 6 },
        (_, index) => `${NEW_PASSWORD} number ${String(index)}`,
      );

      const responses = await Promise.all(passwords.map((password) => api.reset(token, password)));

      const winners = responses.flatMap((response, index) =>
        response.status === 200 ? [index] : [],
      );
      expect(winners).toHaveLength(1);
      for (const response of responses) {
        if (response.status !== 200) expectInvalidToken(response);
      }
      await expect(
        data.raw('auditLogs').countDocuments({
          entityId: employee._id,
          action: { $ne: 'auth.password.reset_requested' },
        }),
      ).resolves.toBe(1);
      const winner = passwords[winners[0] ?? -1] ?? '';
      expect((await signIn(employee.email, winner)).status).toBe(200);
    }
  });
});

describe('T-CON-07 token issuance racing deactivation', () => {
  /** Deactivation removed any token, and nothing that was mailed works. */
  async function expectNoUsableToken(employeeId: ObjectId): Promise<void> {
    const after = await stored(employeeId);
    expect(after).toMatchObject({ status: 'inactive' });
    expect(after).not.toHaveProperty('credentialToken');
    for (const { token } of app.sentMail) expectInvalidToken(await api.reset(token));
  }

  it('leaves none when the token is committed and mailed first', async () => {
    const employee = await data.employee(app);
    await api.requestToken(employee.email, 'password_reset');

    await api.deactivate(employee._id, 1);

    await expectNoUsableToken(employee._id);
  });

  it('leaves none when deactivation commits between issuance and delivery', async () => {
    const employee = await data.employee(app);
    deliver = async (message) => {
      await api.deactivate(employee._id, 1);
      app.sentMail.push(message);
    };

    await api.forgot(employee.email);
    await api.settled();

    expect(app.sentMail).toHaveLength(1);
    await expectNoUsableToken(employee._id);
  });

  it('writes and mails none when deactivation is uncommitted during issuance', async () => {
    const employee = await data.employee(app);
    const written = createGate();
    const deactivation = runInTransaction(odm.connection, async (session) => {
      await deactivateEmployeeAccess(employee._id, 0, app.clock.now(), session);
      written.open();
      await pause(40);
    });
    await written.opened;

    await api.forgot(employee.email);
    await deactivation;
    await api.settled();

    expect(app.sentMail).toStrictEqual([]);
    await expectNoUsableToken(employee._id);
    await expect(data.audits()).resolves.toStrictEqual([]);
  });

  it('leaves none in truly parallel runs', async () => {
    for (let round = 0; round < 24; round += 1) {
      const employee = await data.employee(app);
      app.sentMail.length = 0;

      const [, deactivated] = await Promise.all([
        api.forgot(employee.email),
        pause(round % 12).then(async () => {
          // Issuance increments the version, so the current one is read again.
          for (;;) {
            const current = (await stored(employee._id))?.['version'] as number;
            const done = await api.deactivate(employee._id, current).catch(() => false);
            if (done) return true;
          }
        }),
      ]);
      await api.settled();

      expect(deactivated).toBe(true);
      await expectNoUsableToken(employee._id);
    }
  });
});

describe('T-SEC-21 recovery limits with a database', () => {
  it('allows 3 requests per address and email, and issues nothing beyond', async () => {
    const limited = await startAuthApp({
      rateLimits: {
        ...OPEN_LIMITS,
        forgotPasswordPerIpAndEmail: DEFAULT_RATE_LIMITS.forgotPasswordPerIpAndEmail,
      },
    });
    const own = accountRequests(() => limited);
    try {
      limited.clock.freeze();
      const employee = await data.employee(limited);
      const other = await data.employee(limited);
      for (let n = 0; n < 3; n += 1) {
        expect((await own.forgot(employee.email)).status).toBe(202);
      }
      await own.settled();
      limited.clock.advance(6 * MINUTE);
      const before = await data.snapshot();

      const refused = await own.forgot(` ${employee.email.toUpperCase()}`);
      await own.settled();

      expect(refused.status).toBe(429);
      expect(errorOf(refused).code).toBe('RATE_LIMITED');
      await expect(data.snapshot()).resolves.toStrictEqual(before);
      expect(limited.sentMail).toHaveLength(1);
      expect((await own.forgot(other.email)).status).toBe(202);
      expect((await own.forgot('nobody@example.test')).status).toBe(202);
      await own.settled();
    } finally {
      limited.close();
    }
  });

  it('does not consume a token once the address is limited', async () => {
    const limited = await startAuthApp({
      rateLimits: { ...OPEN_LIMITS, resetPasswordPerIp: 1 },
    });
    const own = accountRequests(() => limited);
    try {
      const employee = await data.employee(limited);
      const token = await own.requestToken(employee.email, 'password_reset');
      expectInvalidToken(await own.reset('A'.repeat(43)));

      expect((await own.reset(token)).status).toBe(429);

      await expect(storedToken(employee._id)).resolves.toBeDefined();
    } finally {
      limited.close();
    }
  });
});

describe('T-SEC-25 the development mail adapter behind the endpoint', () => {
  it('writes the only copy of a working token into the outbox, and logs none', async () => {
    const outbox = `.local/mail-outbox/db-tests-${randomUUID()}`;
    const directory = path.join(REPOSITORY_ROOT, outbox);
    const env = authTestEnv();
    const sender = await createFileMailSender({
      config: { transport: 'file', outboxDirectory: outbox },
      appBaseUrl: env['APP_BASE_URL'] ?? '',
      nodeEnv: 'test',
    });
    deliver = (message) => sender.send(message);
    try {
      const employee = await data.employee(app);
      expect((await api.forgot(employee.email)).status).toBe(202);
      await api.settled();

      const [file, ...others] = await readdir(directory);
      expect(others).toStrictEqual([]);
      const message = JSON.parse(
        await readFile(path.join(directory, file ?? ''), 'utf8'),
      ) as Record<string, string>;
      expect(message['to']).toBe(employee.email);
      const link = new URL(message['link'] ?? '');
      expect([link.pathname, link.search]).toStrictEqual(['/reset-password', '']);
      const token = new URLSearchParams(link.hash.slice(1)).get('token') ?? '';
      expect((await api.reset(token)).status).toBe(200);

      const log = app.logLines.join('\n');
      expect(log).not.toContain(token);
      expect(log).not.toMatch(/reset-password#|@example\.test/);
      expect(JSON.stringify(await data.snapshot())).not.toContain(token);
    } finally {
      await rm(directory, { recursive: true, force: true });
    }
  });
});
