/**
 * Refresh and logout on the real replica set: T-SEC-05, 06, 07 and the OI-08 cases
 * R1 to R8 that apply before the password endpoints exist.
 */
import type { Response } from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { AuditLogModel } from '../../modules/audit-logs/audit-log.model.js';
import { SessionModel } from '../../modules/auth/session.model.js';
import { deactivateEmployeeAccess } from '../../modules/employees/employee.deactivation.js';
import { odm } from '../../shared/odm.js';
import { runInTransaction } from '../../shared/transaction-runner.js';
import { cookieOf, errorOf, setCookies } from '../support/auth-requests.js';
import { type AuthApp, authData, startAuthApp } from './support/auth.js';
import type { ObjectId } from './support/fixtures.js';
import { useTestDatabase } from './support/harness.js';

const data = authData(useTestDatabase());
let app: AuthApp;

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

const SECOND = 1_000;
const HOUR = 3_600 * SECOND;
const DAY = 24 * HOUR;
const CLEARED = 'bm_refresh=; Max-Age=0; Path=/api/v1/auth; HttpOnly; SameSite=Strict';

const accessTokenOf = (response: Response) =>
  (response.body as { data: { accessToken: string } }).data.accessToken;

async function signedIn(options: { rememberMe?: boolean } = {}) {
  const employee = await data.employee(app);
  return { employee, ...(await app.signIn(employee.email, options)) };
}

/** A successful refresh: fails the test otherwise. */
async function rotate(cookie: string) {
  const response = await app.client.refresh(cookie);
  expect(response.status).toBe(200);
  return { response, cookie: cookieOf(response), accessToken: accessTokenOf(response) };
}

/** A refusal: the code, no credential, and the cookie neither set nor cleared (OI-08). */
function expectRefusal(response: Response, status: number, code: string): void {
  expect(response.status).toBe(status);
  expect(errorOf(response).code).toBe(code);
  expect(response.body).not.toHaveProperty('data');
  expect(response.text).not.toContain('accessToken');
  expect(setCookies(response)).toStrictEqual([]);
}

async function expectDeadAccessToken(accessToken: string): Promise<void> {
  const response = await app.client.get('/fixture/signed-in', accessToken);
  expect(response.status).toBe(401);
  expect(errorOf(response).code).toBe('SESSION_REVOKED');
}

const deactivate = (employeeId: ObjectId) =>
  runInTransaction(odm.connection, (session) =>
    deactivateEmployeeAccess(employeeId, 0, app.clock.now(), session),
  );

describe('a session that ends between the read of a refresh and its rotation', () => {
  /** Runs `change` once, after everything was read and before the rotation is written. */
  function beforeRotation(change: () => Promise<unknown>) {
    const updateOne = SessionModel.updateOne.bind(SessionModel);
    const state = { ran: false };
    const spy = vi.spyOn(SessionModel, 'updateOne').mockImplementationOnce((...args) => {
      const query = updateOne(...args);
      const exec = query.exec.bind(query);
      query.exec = async () => {
        await change();
        state.ran = true;
        return exec();
      };
      return query;
    });
    return { state, spy };
  }

  it.each([
    ['revoked', () => ({ revokedAt: app.clock.now(), revokedReason: 'logout' })],
    ['expired', () => ({ expiresAt: new Date(app.clock.now().getTime() - SECOND) })],
  ])('rotates nothing when the session was %s', async (_label, change) => {
    const { cookie, sessionId } = await signedIn();
    const before = await data.session(sessionId);
    if (before === null) throw new Error('The session was not stored.');
    app.clock.advance(5 * SECOND);
    const { state, spy } = beforeRotation(() =>
      data.raw('sessions').updateOne({ _id: before._id }, { $set: change() }),
    );

    try {
      const response = await app.client.refresh(cookie);

      expect(state.ran).toBe(true);
      expectRefusal(response, 401, 'SESSION_REVOKED');
      await expect(data.session(sessionId)).resolves.toMatchObject({
        rotationCount: 0,
        refreshTokenHash: before['refreshTokenHash'] as unknown,
      });
    } finally {
      spy.mockRestore();
    }
  });
});

describe('API-03 rotation', () => {
  it('rotates once and answers as the contract says', async () => {
    const { employee, cookie, sessionId, accessToken } = await signedIn();
    app.clock.advance(5 * SECOND);

    const rotated = await rotate(cookie);

    expect(rotated.response.body).toMatchObject({
      success: true,
      data: { expiresInSeconds: 900, user: { id: employee._id.toString() } },
    });
    const { data: issued } = rotated.response.body as { data: object };
    expect(Object.keys(issued).sort()).toStrictEqual(['accessToken', 'expiresInSeconds', 'user']);
    expect(rotated.response.headers['cache-control']).toBe('no-store');
    expect(rotated.cookie).not.toBe(cookie);
    expect(rotated.cookie.split('.')[0]).toBe(cookie.split('.')[0]);
    expect(rotated.accessToken).not.toBe(accessToken);
    await expect(data.session(sessionId)).resolves.toMatchObject({
      rotationCount: 1,
      revokedAt: null,
    });
    const used = await app.client.get('/fixture/signed-in', rotated.accessToken);
    expect(used.status).toBe(200);
    // Rotation is not a sensitive state change in the action catalog.
    await expect(data.audits()).resolves.toHaveLength(1);
  });

  it.each(['status', 'activation'] as const)(
    'gives nothing to an employee who lost their %s',
    async (kind) => {
      const { employee, cookie } = await signedIn();
      await data
        .raw('employees')
        .updateOne(
          { _id: employee._id },
          { $set: kind === 'status' ? { status: 'inactive' } : { activatedAt: null } },
        );
      const before = await data.snapshot();

      expectRefusal(await app.client.refresh(cookie), 401, 'SESSION_REVOKED');

      await expect(data.snapshot()).resolves.toStrictEqual(before);
    },
  );

  it('answers an inactive employee with the previous token the same, not a conflict', async () => {
    const { employee, cookie } = await signedIn();
    await rotate(cookie);
    await data.raw('employees').updateOne({ _id: employee._id }, { $set: { status: 'inactive' } });

    expectRefusal(await app.client.refresh(cookie), 401, 'SESSION_REVOKED');
  });
});

describe('T-SEC-07 and R1 many simultaneous refreshes with one token', () => {
  it('lets exactly one win; no other request receives anything', async () => {
    for (let round = 0; round < 5; round += 1) {
      const { cookie, sessionId } = await signedIn();

      const responses = await Promise.all(
        Array.from({ length: 12 }, () => app.client.refresh(cookie)),
      );

      const [winner, ...others] = responses.filter((response) => response.status === 200);
      expect(others).toStrictEqual([]);
      for (const response of responses) {
        if (response !== winner) expectRefusal(response, 409, 'REFRESH_CONFLICT_RETRY');
      }
      await expect(data.session(sessionId)).resolves.toMatchObject({
        rotationCount: 1,
        revokedAt: null,
      });
      if (winner === undefined) throw new Error('No request won.');
      await rotate(cookieOf(winner));
    }
    await expect(data.audits('auth.refresh.reuse_detected')).resolves.toStrictEqual([]);
  });
});

describe('R2 the previous token inside the window', () => {
  it.each([0, 1, 10 * SECOND])('answers a conflict after %d ms, issuing nothing', async (after) => {
    const { cookie, sessionId } = await signedIn();
    app.clock.freeze();
    const current = await rotate(cookie);
    app.clock.advance(after);
    const before = await data.snapshot();

    expectRefusal(await app.client.refresh(cookie), 409, 'REFRESH_CONFLICT_RETRY');

    await expect(data.snapshot()).resolves.toStrictEqual(before);
    await expect(data.session(sessionId)).resolves.toMatchObject({ revokedAt: null });
    await rotate(current.cookie);
  });

  it('gives a client that lost the response no credential, then ends the session', async () => {
    // T-SEC-07: the rotation answer never arrives, so the client still holds the old one.
    const { cookie } = await signedIn();
    app.clock.freeze();
    const lost = await rotate(cookie);
    for (const wait of [0, 2 * SECOND]) {
      app.clock.advance(wait);
      expectRefusal(await app.client.refresh(cookie), 409, 'REFRESH_CONFLICT_RETRY');
    }
    app.clock.advance(9 * SECOND);

    expectRefusal(await app.client.refresh(cookie), 401, 'REFRESH_REUSE_DETECTED');
    expectRefusal(await app.client.refresh(lost.cookie), 401, 'SESSION_REVOKED');
  });
});

describe('T-SEC-06 and R3 the previous token after the window', () => {
  it('revokes the session, audits it, and ends the current credentials', async () => {
    const { employee, cookie, sessionId } = await signedIn();
    app.clock.freeze();
    const current = await rotate(cookie);
    app.clock.advance(10 * SECOND + 1);

    const response = await app.client.refresh(cookie);

    expectRefusal(response, 401, 'REFRESH_REUSE_DETECTED');
    await expect(data.session(sessionId)).resolves.toMatchObject({
      revokedReason: 'reuse_detected',
      revokedAt: app.clock.now(),
    });
    const audits = await data.audits('auth.refresh.reuse_detected');
    expect(audits).toHaveLength(1);
    expect(audits[0]).toMatchObject({
      employeeId: employee._id,
      entityType: 'Session',
      entityId: new odm.Types.ObjectId(sessionId),
      changes: null,
      requestId: response.headers['x-request-id'],
    });
    expectRefusal(await app.client.refresh(current.cookie), 401, 'SESSION_REVOKED');
    await expectDeadAccessToken(current.accessToken);
  });

  it('revokes once and audits once under simultaneous replays', async () => {
    const { cookie } = await signedIn();
    await rotate(cookie);
    app.clock.advance(11 * SECOND);

    const responses = await Promise.all(
      Array.from({ length: 8 }, () => app.client.refresh(cookie)),
    );

    const codes = responses.map((response) => errorOf(response).code).sort();
    expect(codes).toStrictEqual([
      'REFRESH_REUSE_DETECTED',
      ...Array<string>(7).fill('SESSION_REVOKED'),
    ]);
    for (const response of responses) expect(setCookies(response)).toStrictEqual([]);
    await expect(data.audits('auth.refresh.reuse_detected')).resolves.toHaveLength(1);
  });

  it('revokes nothing when the audit entry cannot be written (BR-AUD-01)', async () => {
    const { cookie, sessionId } = await signedIn();
    await rotate(cookie);
    app.clock.advance(11 * SECOND);
    const before = await data.snapshot();
    vi.spyOn(AuditLogModel, 'create').mockRejectedValueOnce(new Error('synthetic failure'));

    const failed = await app.client.refresh(cookie);

    expect(failed.status).toBe(500);
    expect(setCookies(failed)).toStrictEqual([]);
    await expect(data.snapshot()).resolves.toStrictEqual(before);
    expectRefusal(await app.client.refresh(cookie), 401, 'REFRESH_REUSE_DETECTED');
    await expect(data.session(sessionId)).resolves.toMatchObject({
      revokedReason: 'reuse_detected',
    });
  });
});

describe('R4 a token two or more rotations old', () => {
  it.each([2, 3])('is reuse even inside the window (%d rotations)', async (rotations) => {
    const { cookie, sessionId } = await signedIn();
    app.clock.freeze();
    let current = cookie;
    let accessToken = '';
    for (let n = 0; n < rotations; n += 1) {
      ({ cookie: current, accessToken } = await rotate(current));
    }

    expectRefusal(await app.client.refresh(cookie), 401, 'REFRESH_REUSE_DETECTED');

    await expect(data.session(sessionId)).resolves.toMatchObject({
      revokedReason: 'reuse_detected',
    });
    expectRefusal(await app.client.refresh(current), 401, 'SESSION_REVOKED');
    await expectDeadAccessToken(accessToken);
  });
});

describe('R5 refresh racing a revocation', () => {
  /** After the revocation, nothing from before or during the race works. */
  async function expectNothingWorks(cookie: string, accessToken: string, raced: Response) {
    expectRefusal(await app.client.refresh(cookie), 401, 'SESSION_REVOKED');
    await expectDeadAccessToken(accessToken);
    if (raced.status === 200) {
      expectRefusal(await app.client.refresh(cookieOf(raced)), 401, 'SESSION_REVOKED');
      await expectDeadAccessToken(accessTokenOf(raced));
    } else {
      expectRefusal(raced, 401, 'SESSION_REVOKED');
    }
  }

  it('against logout', async () => {
    for (let round = 0; round < 16; round += 1) {
      const { cookie, accessToken, sessionId } = await signedIn();

      const [raced, loggedOut] = await Promise.all([
        app.client.refresh(cookie),
        new Promise((resolve) => setTimeout(resolve, round % 8)).then(() =>
          app.client.logout(cookie),
        ),
      ]);

      expect(loggedOut.status).toBe(200);
      await expect(data.session(sessionId)).resolves.toMatchObject({ revokedReason: 'logout' });
      await expectNothingWorks(cookie, accessToken, raced);
    }
  });

  it('against deactivation', async () => {
    for (let round = 0; round < 16; round += 1) {
      const { employee, cookie, accessToken, sessionId } = await signedIn();

      const [raced] = await Promise.all([
        app.client.refresh(cookie),
        new Promise((resolve) => setTimeout(resolve, round % 8)).then(() =>
          deactivate(employee._id),
        ),
      ]);

      await expect(data.session(sessionId)).resolves.toMatchObject({
        revokedReason: 'employee_deactivated',
      });
      await expectNothingWorks(cookie, accessToken, raced);
    }
  });

  it('ends credentials issued moments before the revocation', async () => {
    const { employee, cookie } = await signedIn();
    const issued = await rotate(cookie);

    await deactivate(employee._id);

    expectRefusal(await app.client.refresh(issued.cookie), 401, 'SESSION_REVOKED');
    await expectDeadAccessToken(issued.accessToken);
  });
});

describe('R6 isolation', () => {
  it.each(['reuse', 'logout'] as const)(
    'leaves other sessions and employees untouched after %s',
    async (kind) => {
      const { employee, cookie, sessionId } = await signedIn();
      const sibling = await app.signIn(employee.email);
      const stranger = await signedIn();

      if (kind === 'logout') {
        await app.client.logout(cookie);
      } else {
        await rotate(cookie);
        app.clock.advance(11 * SECOND);
        await app.client.refresh(cookie);
      }

      await expect(data.session(sessionId)).resolves.not.toMatchObject({ revokedAt: null });
      for (const untouched of [sibling, stranger]) {
        await expect(data.session(untouched.sessionId)).resolves.toMatchObject({
          revokedAt: null,
          rotationCount: 0,
        });
        await rotate(untouched.cookie);
      }
    },
  );
});

describe('R7 forged, altered, or borrowed tokens', () => {
  it('answers 401 and writes nothing', async () => {
    const victim = await signedIn();
    const attacker = await signedIn();
    const [, random = '', mac = ''] = attacker.cookie.split('.');
    const altered = `${random.startsWith('A') ? 'B' : 'A'}${random.slice(1)}`;
    const before = await data.snapshot();

    for (const cookie of [
      `bm_refresh=${victim.sessionId}.${random}.${mac}`,
      `bm_refresh=${attacker.sessionId}.${altered}.${mac}`,
      `bm_refresh=${victim.sessionId}`,
    ]) {
      expectRefusal(await app.client.refresh(cookie), 401, 'UNAUTHENTICATED');
      expect((await app.client.logout(cookie)).status).toBe(200);
    }

    await expect(data.snapshot()).resolves.toStrictEqual(before);
  });

  it('treats an authentic token of a session that no longer exists as ended', async () => {
    const cookie = `bm_refresh=${app.auth.refreshTokens.issue('c'.repeat(24)).token}`;

    expectRefusal(await app.client.refresh(cookie), 401, 'SESSION_REVOKED');
    expect((await app.client.logout(cookie)).status).toBe(200);
    await expect(data.audits()).resolves.toStrictEqual([]);
  });
});

describe('T-SEC-05 and R8 revoked and expired sessions', () => {
  it.each(['current', 'previous', 'older'] as const)(
    'give nothing for a %s token once revoked',
    async (age) => {
      const { cookie } = await signedIn();
      const second = await rotate(cookie);
      const third = await rotate(second.cookie);
      await app.client.logout(third.cookie);
      const before = await data.snapshot();
      const presented = { current: third.cookie, previous: second.cookie, older: cookie }[age];

      expectRefusal(await app.client.refresh(presented), 401, 'SESSION_REVOKED');

      await expect(data.snapshot()).resolves.toStrictEqual(before);
    },
  );

  it.each([
    [false, DAY],
    [true, 7 * DAY],
  ])('end absolutely (rememberMe %s), unmoved by rotation', async (rememberMe, lifetime) => {
    app.clock.freeze();
    const { cookie, sessionId } = await signedIn({ rememberMe });
    const expiresAt = new Date(app.clock.now().getTime() + lifetime);
    app.clock.advance(HOUR);
    const first = await rotate(cookie);
    // The cookie lasts for what remains, or for the browser session.
    const [header = ''] = setCookies(first.response);
    if (rememberMe) expect(header).toContain(`; Max-Age=${String((lifetime - HOUR) / SECOND)};`);
    else expect(header).not.toContain('Max-Age');
    app.clock.advance(lifetime - HOUR - 1);
    const last = await rotate(first.cookie);
    await expect(data.session(sessionId)).resolves.toMatchObject({ expiresAt });
    const used = await app.client.get('/fixture/signed-in', last.accessToken);
    expect(used.status).toBe(200);

    app.clock.advance(1);
    const before = await data.snapshot();

    // Current and superseded alike, and also the access token issued a moment ago.
    for (const presented of [last.cookie, first.cookie, cookie]) {
      expectRefusal(await app.client.refresh(presented), 401, 'SESSION_REVOKED');
    }
    await expectDeadAccessToken(last.accessToken);
    await expect(data.snapshot()).resolves.toStrictEqual(before);
  });
});

describe('API-02 logout', () => {
  it('revokes the session, clears the cookie, and audits once', async () => {
    const { employee, cookie, sessionId, accessToken } = await signedIn();

    const response = await app.client.logout(cookie);
    const again = await app.client.logout(cookie);

    for (const answer of [response, again]) {
      expect(answer.status).toBe(200);
      expect(answer.body).toStrictEqual({ success: true, data: {} });
      expect(setCookies(answer)).toStrictEqual([CLEARED]);
    }
    await expect(data.session(sessionId)).resolves.toMatchObject({ revokedReason: 'logout' });
    const audits = await data.audits('auth.logout');
    expect(audits).toHaveLength(1);
    expect(audits[0]).toMatchObject({
      employeeId: employee._id,
      entityType: 'Session',
      entityId: new odm.Types.ObjectId(sessionId),
      requestId: response.headers['x-request-id'],
    });
    await expectDeadAccessToken(accessToken);
  });

  it('T-SEC-06 accepts a superseded token, ending the session someone else rotated', async () => {
    const { cookie, sessionId } = await signedIn();
    const thief = await rotate((await rotate(cookie)).cookie);

    expect((await app.client.logout(cookie)).status).toBe(200);

    await expect(data.session(sessionId)).resolves.toMatchObject({ revokedReason: 'logout' });
    expectRefusal(await app.client.refresh(thief.cookie), 401, 'SESSION_REVOKED');
    await expectDeadAccessToken(thief.accessToken);
  });

  it('audits once under simultaneous logouts', async () => {
    const { cookie } = await signedIn();

    const responses = await Promise.all(Array.from({ length: 6 }, () => app.client.logout(cookie)));

    expect(responses.map((response) => response.status)).toStrictEqual(Array(6).fill(200));
    await expect(data.audits('auth.logout')).resolves.toHaveLength(1);
  });

  it('keeps the session when the audit fails, and still clears the cookie', async () => {
    const { cookie } = await signedIn();
    const before = await data.snapshot();
    vi.spyOn(AuditLogModel, 'create').mockRejectedValueOnce(new Error('synthetic failure'));

    const response = await app.client.logout(cookie);

    expect(response.status).toBe(500);
    expect(setCookies(response)).toStrictEqual([CLEARED]);
    await expect(data.snapshot()).resolves.toStrictEqual(before);
  });
});
