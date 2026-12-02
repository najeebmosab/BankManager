/**
 * Every Bearer request on the real replica set: T-SEC-03, 05, 08, 09, the verified
 * limits of T-SEC-21, and an unavailable database.
 */
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { connectDatabase, disconnectDatabase } from '../../config/database.js';
import { SessionModel } from '../../modules/auth/session.model.js';
import { Types } from '../../shared/odm.js';
import type { PermissionKey } from '../../modules/roles/permission-catalog.js';
import { errorOf, setCookies } from '../support/auth-requests.js';
import { type AuthApp, authData, OPEN_LIMITS, PASSWORD, startAuthApp } from './support/auth.js';
import { newId } from './support/fixtures.js';
import { testConfig, useTestDatabase } from './support/harness.js';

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

async function signedIn(keys: readonly PermissionKey[] = ['customers.view', 'accounts.view']) {
  const role = await data.role(keys);
  const employee = await data.employee(app, { roleId: role._id });
  return { role, employee, ...(await app.signIn(employee.email)) };
}

async function codeFor(path: string, accessToken: string): Promise<string> {
  const response = await app.client.get(path, accessToken);
  return response.status === 200 ? 'OK' : errorOf(response).code;
}

const SIGNED_IN = '/fixture/signed-in';
const ACCOUNTS = '/fixture/accounts';

describe('authentication of each request', () => {
  it('gives the handler the session, the employee, and the current permissions', async () => {
    const { employee, sessionId, accessToken } = await signedIn(['roles.view']);

    const response = await app.client.get(SIGNED_IN, accessToken);

    expect(response.body).toStrictEqual({
      success: true,
      data: { sessionId, employeeId: employee._id.toString(), permissions: ['roles.view'] },
    });
    expect(response.headers['cache-control']).toBe('no-store');
  });

  it('T-SEC-03 rejects the token when its 15 minutes are over', async () => {
    app.clock.freeze();
    const { accessToken } = await signedIn();
    app.clock.advance(899_000);
    await expect(codeFor(SIGNED_IN, accessToken)).resolves.toBe('OK');
    app.clock.advance(1_000);

    await expect(codeFor(SIGNED_IN, accessToken)).resolves.toBe('TOKEN_EXPIRED');
  });

  it.each([
    ['revoked', { revokedAt: new Date(), revokedReason: 'logout' }],
    ['expired', { expiresAt: new Date(Date.now() - 1_000) }],
  ])('T-SEC-05 rejects a %s session at once', async (_label, change) => {
    const { sessionId, accessToken } = await signedIn();
    await expect(codeFor(SIGNED_IN, accessToken)).resolves.toBe('OK');
    await data
      .raw('sessions')
      .updateOne({ _id: (await data.session(sessionId))?._id ?? newId() }, { $set: change });

    await expect(codeFor(SIGNED_IN, accessToken)).resolves.toBe('SESSION_REVOKED');
  });

  it('rejects a session that was removed', async () => {
    const { accessToken } = await signedIn();
    await data.raw('sessions').deleteMany({});

    await expect(codeFor(SIGNED_IN, accessToken)).resolves.toBe('SESSION_REVOKED');
  });

  it('rejects a genuine token that names another employee’s session', async () => {
    const mine = await signedIn();
    const theirs = await signedIn();
    // Signed with the real secret: only the owner check can refuse it.
    const { token } = await app.auth.accessTokens.issue({
      employeeId: mine.employee._id.toString(),
      sessionId: theirs.sessionId,
    });

    await expect(codeFor(SIGNED_IN, token)).resolves.toBe('SESSION_REVOKED');
  });

  it.each([
    ['inactive', { status: 'inactive' }],
    ['not activated', { activatedAt: null }],
  ])('rejects an employee who is %s, with a live session', async (_label, change) => {
    const { employee, accessToken } = await signedIn();
    await data.raw('employees').updateOne({ _id: employee._id }, { $set: change });

    await expect(codeFor(SIGNED_IN, accessToken)).resolves.toBe('SESSION_REVOKED');
  });

  it('rejects an employee who no longer exists', async () => {
    const { accessToken } = await signedIn();
    await data.raw('employees').deleteMany({});

    await expect(codeFor(SIGNED_IN, accessToken)).resolves.toBe('SESSION_REVOKED');
  });
});

describe('T-SEC-08 authorization by permission keys', () => {
  it.each<[string, readonly PermissionKey[], string]>([
    ['both permissions', ['customers.view', 'accounts.view'], 'OK'],
    ['one of the two', ['customers.view'], 'FORBIDDEN'],
    ['the other one', ['accounts.view'], 'FORBIDDEN'],
    ['unrelated permissions', ['roles.view', 'settings.manage'], 'FORBIDDEN'],
    ['none', [], 'FORBIDDEN'],
  ])('answers a role with %s: %s', async (_label, keys, expected) => {
    const { accessToken } = await signedIn(keys);

    await expect(codeFor(ACCOUNTS, accessToken)).resolves.toBe(expected);
    await expect(codeFor(SIGNED_IN, accessToken)).resolves.toBe('OK');
  });

  it('answers 403 in the standard envelope', async () => {
    const { accessToken } = await signedIn([]);

    const response = await app.client.get(ACCOUNTS, accessToken);

    expect(response.status).toBe(403);
    expect(errorOf(response)).toStrictEqual({
      code: 'FORBIDDEN',
      message: 'You are not allowed to do this.',
      requestId: response.headers['x-request-id'],
    });
  });

  it('never relies on a role name', async () => {
    const { accessToken, role } = await signedIn([]);
    await data
      .raw('roles')
      .updateOne({ _id: role._id }, { $set: { name: 'System Administrator' } });

    await expect(codeFor(ACCOUNTS, accessToken)).resolves.toBe('FORBIDDEN');
  });

  it('denies everything when the role no longer exists', async () => {
    const { accessToken } = await signedIn();
    await data.raw('roles').deleteMany({});

    await expect(codeFor(ACCOUNTS, accessToken)).resolves.toBe('FORBIDDEN');
  });
});

describe('T-SEC-09 a permission change applies to the next request', () => {
  it('removes and grants access with the same token, without revoking the session', async () => {
    const { role, accessToken, cookie } = await signedIn();
    const grant = (keys: readonly PermissionKey[]) =>
      data.raw('roles').updateOne({ _id: role._id }, { $set: { permissionIds: data.ids(keys) } });
    await expect(codeFor(ACCOUNTS, accessToken)).resolves.toBe('OK');

    await grant(['customers.view']);
    await expect(codeFor(ACCOUNTS, accessToken)).resolves.toBe('FORBIDDEN');
    await grant(['customers.view', 'accounts.view']);
    await expect(codeFor(ACCOUNTS, accessToken)).resolves.toBe('OK');

    await grant([]);
    const refreshed = await app.client.refresh(cookie);
    expect(refreshed.body).toMatchObject({ data: { user: { permissions: [] } } });
  });

  it('follows a change of the employee’s role', async () => {
    const { employee, accessToken } = await signedIn();
    const narrow = await data.role(['roles.view']);

    await data.raw('employees').updateOne({ _id: employee._id }, { $set: { roleId: narrow._id } });

    await expect(codeFor(ACCOUNTS, accessToken)).resolves.toBe('FORBIDDEN');
  });
});

describe('T-SEC-21 limits after verification', () => {
  async function withLimits(otherPerIp: number, authenticatedPerEmployee: number) {
    const limited = await startAuthApp({
      rateLimits: { ...OPEN_LIMITS, otherPerIp, authenticatedPerEmployee },
    });
    const enter = async () => {
      const employee = await data.employee(limited);
      return { employee, ...(await limited.signIn(employee.email)) };
    };
    const status = async (token?: string) => (await limited.client.get(SIGNED_IN, token)).status;
    return { limited, enter, status };
  }

  it('limits per employee across sessions, not per address', async () => {
    const { limited, enter, status } = await withLimits(100, 3);
    try {
      const first = await enter();
      const second = await limited.signIn(first.employee.email);
      const colleague = await enter();

      expect(await status(first.accessToken)).toBe(200);
      expect(await status(second.accessToken)).toBe(200);
      expect(await status(first.accessToken)).toBe(200);
      expect(await status(second.accessToken)).toBe(429);
      expect(await status(colleague.accessToken)).toBe(200);
    } finally {
      limited.close();
    }
  });

  it('counts a request before authorization, also when it is forbidden', async () => {
    const { limited, enter } = await withLimits(100, 1);
    try {
      const role = await data.role([]);
      const employee = await data.employee(limited, { roleId: role._id });
      const { accessToken } = await limited.signIn(employee.email);
      const send = async () => (await limited.client.get(ACCOUNTS, accessToken)).status;

      expect(await send()).toBe(403);
      expect(await send()).toBe(429);
      expect((await enter()).accessToken).toBeTruthy();
    } finally {
      limited.close();
    }
  });

  it('never blocks a verified employee for the failures of their address', async () => {
    const { limited, enter, status } = await withLimits(2, 100);
    try {
      const { accessToken } = await enter();
      expect(await status()).toBe(401);
      expect(await status('not-a-token')).toBe(401);
      expect(await status()).toBe(429);

      for (let n = 0; n < 4; n += 1) expect(await status(accessToken)).toBe(200);
    } finally {
      limited.close();
    }
  });

  it('counts a token whose session has ended against the address', async () => {
    const { limited, enter, status } = await withLimits(2, 100);
    try {
      const gone = await enter();
      await limited.client.logout(gone.cookie);
      // Sign-out has its own limit, so both places of "other" are still free.
      expect(await status(gone.accessToken)).toBe(401);
      expect(await status(gone.accessToken)).toBe(401);
      expect(await status(gone.accessToken)).toBe(429);
    } finally {
      limited.close();
    }
  });

  it.each([
    ['a refused content type', 'text/plain', 'x'],
    ['malformed JSON', 'application/json', '{'],
  ])('counts a live token sent with %s, and still serves it', async (_label, type, sent) => {
    const { limited, enter, status } = await withLimits(2, 100);
    try {
      const { accessToken } = await enter();
      const refused = async () =>
        (
          await request(limited.server)
            .post('/api/v1/auth/change-password')
            .set('Authorization', `Bearer ${accessToken}`)
            .set('Content-Type', type)
            .send(sent)
        ).status;

      expect([await refused(), await refused(), await refused()]).toStrictEqual([400, 400, 429]);
      // A request that is verified is never limited by its address.
      expect(await status(accessToken)).toBe(200);
    } finally {
      limited.close();
    }
  });

  it('reads nothing more for a session known to have ended', async () => {
    const { limited, enter, status } = await withLimits(2, 100);
    const reads = vi.spyOn(SessionModel, 'findById');
    try {
      const gone = await enter();
      const colleague = await enter();
      await data
        .raw('sessions')
        .updateOne(
          { _id: new Types.ObjectId(gone.sessionId) },
          { $set: { revokedAt: new Date(), revokedReason: 'logout' } },
        );
      reads.mockClear();

      const answers: number[] = [];
      for (let n = 0; n < 5; n += 1) answers.push(await status(gone.accessToken));

      expect(answers).toStrictEqual([401, 401, 429, 429, 429]);
      expect(reads).toHaveBeenCalledTimes(1);
      expect(await status(colleague.accessToken)).toBe(200);
    } finally {
      reads.mockRestore();
      limited.close();
    }
  });

  it('does not remember a refusal that the employee’s state can undo', async () => {
    const { employee, accessToken } = await signedIn();
    const setStatus = (value: string) =>
      data.raw('employees').updateOne({ _id: employee._id }, { $set: { status: value } });

    await setStatus('inactive');
    await expect(codeFor(SIGNED_IN, accessToken)).resolves.toBe('SESSION_REVOKED');
    await setStatus('active');

    await expect(codeFor(SIGNED_IN, accessToken)).resolves.toBe('OK');
  });

  it('does not count successful requests against the address', async () => {
    const { limited, enter, status } = await withLimits(1, 100);
    try {
      const { accessToken } = await enter();
      for (let n = 0; n < 3; n += 1) expect(await status(accessToken)).toBe(200);

      expect(await status()).toBe(401);
    } finally {
      limited.close();
    }
  });
});

describe('an unavailable database', () => {
  it('answers 503 on every authentication path and issues nothing', async () => {
    const { employee, accessToken, cookie } = await signedIn();
    app.logLines.length = 0;
    await disconnectDatabase();
    try {
      const responses = [
        await app.client.login({ email: employee.email, password: PASSWORD }),
        await app.client.refresh(cookie),
        await app.client.logout(cookie),
        await app.client.get(SIGNED_IN, accessToken),
      ];

      for (const response of responses) {
        expect(response.status).toBe(503);
        expect(errorOf(response).code).toBe('SERVICE_UNAVAILABLE');
        expect(response.text).not.toContain('accessToken');
      }
      const [login, refresh] = responses;
      for (const response of [login, refresh]) {
        if (response !== undefined) expect(setCookies(response)).toStrictEqual([]);
      }
      expect(app.logLines.join('\n')).not.toContain(employee.email);
    } finally {
      await connectDatabase(testConfig('app'));
    }
  });
});
