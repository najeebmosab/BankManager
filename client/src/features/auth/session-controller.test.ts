import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { z } from 'zod';
import { ApiError, SESSION_CHANGED } from '@/lib/api-error';
import {
  credentials,
  createTestSession,
  fakeApi,
  type FakeApi,
  fakeBrowser,
  held,
  ok,
  refusal,
  signedInApi,
  syntheticUser,
} from '@/test/session';
import type { SessionController } from './session-controller';

const REFRESH = 'POST /auth/refresh';
const LOGOUT = 'POST /auth/logout';
const LOGIN = 'POST /auth/login';
const ME = 'GET /auth/me';
const DATA = 'GET /customers';

const OTHER = syntheticUser({ id: 'employee-two' });
const INPUT = { email: 'rami.khoury@bank.example', password: 'synthetic words', rememberMe: false };

let written: unknown[][] = [];

beforeEach(() => {
  written = [];
  vi.spyOn(console, 'error').mockImplementation((...args: unknown[]) => {
    written.push(args);
  });
});

afterEach(() => {
  vi.useRealTimers();
});

const reaches = (session: SessionController, status: string) =>
  vi.waitFor(() => {
    expect(session.getState().status).toBe(status);
  });

const sentTimes = (api: FakeApi, route: string, times: number) =>
  vi.waitFor(() => {
    expect(api.count(route)).toBe(times);
  });

async function signedIn(api: FakeApi = signedInApi()) {
  const boundary = vi.fn();
  const browser = fakeBrowser();
  const session = createTestSession(api, { tabs: browser.tab(), onUserBoundary: boundary });
  session.start();
  await reaches(session, 'signed-in');
  return { api, session, boundary, browser };
}

const load = (session: SessionController) =>
  session.api.request('/customers', { schema: z.object({ value: z.string() }) });

const bearer = (api: FakeApi) =>
  api.sent.filter((r) => r.path === '/customers').map((r) => r.headers['authorization']);

/** Business data that needs the token `access-2`; `access-1` has expired. */
function expiringData(api: FakeApi) {
  api.on(DATA, ({ headers }) =>
    headers['authorization'] === 'Bearer access-2'
      ? ok({ value: 'fresh' })
      : refusal(401, 'TOKEN_EXPIRED'),
  );
}

describe('restoration', () => {
  it('sends one refresh however often it is started, with the cookie and CSRF header', async () => {
    const api = signedInApi();
    const session = createTestSession(api);
    expect(session.getState()).toEqual({ status: 'restoring' });

    session.start();
    session.start();
    await reaches(session, 'signed-in');
    session.start();

    expect(api.sent).toEqual([
      {
        method: 'POST',
        path: '/auth/refresh',
        headers: { accept: 'application/json', 'x-bankmanager-csrf': '1' },
        body: undefined,
        credentials: 'include',
      },
    ]);
  });

  it('still restores when a sign-in that was refused came before the start', async () => {
    const api = signedInApi();
    api.on(LOGIN, () => refusal(401, 'INVALID_CREDENTIALS'));
    const session = createTestSession(api);
    await expect(session.signIn(INPUT)).rejects.toMatchObject({ code: 'INVALID_CREDENTIALS' });
    expect(session.getState()).toEqual({ status: 'restoring' });

    session.start();
    await reaches(session, 'signed-in');

    expect(api.count(REFRESH)).toBe(1);
  });

  it('does not renew a session that signed in before the start', async () => {
    const api = signedInApi();
    api.on(LOGIN, () => credentials());
    const session = createTestSession(api);
    await session.signIn(INPUT);

    session.start();
    // One later task: a refresh started above would have been sent by now.
    await new Promise((resolve) => setTimeout(resolve, 0));

    expect(session.getState()).toMatchObject({ status: 'signed-in' });
    expect(api.count(REFRESH)).toBe(0);
  });

  it.each([
    ['UNAUTHENTICATED', 'none'],
    ['SESSION_REVOKED', 'session-expired'],
    ['REFRESH_REUSE_DETECTED', 'session-expired'],
  ])('signs out on a definitive %s with reason %s', async (code, reason) => {
    const api = fakeApi({ [REFRESH]: () => refusal(401, code) });
    const session = createTestSession(api);

    session.start();
    await reaches(session, 'signed-out');

    expect(session.getState()).toEqual({ status: 'signed-out', reason });
    expect(api.count(REFRESH)).toBe(1);
    expect(written).toEqual([]);
  });

  it.each([
    ['no answer', () => Promise.reject(new TypeError('offline')), 'NETWORK_ERROR'],
    ['an unavailable service', () => refusal(503, 'SERVICE_UNAVAILABLE'), 'SERVICE_UNAVAILABLE'],
    ['a rate limit', () => refusal(429, 'RATE_LIMITED'), 'RATE_LIMITED'],
    ['a proxy error page', () => new Response('', { status: 500 }), 'INVALID_RESPONSE'],
    ['a CSRF refusal', () => refusal(403, 'CSRF_REJECTED'), 'CSRF_REJECTED'],
    ['an unexplained 401', () => new Response('', { status: 401 }), 'INVALID_RESPONSE'],
  ])('does not sign out after %s, and retries on request', async (_name, answer, code) => {
    const api = fakeApi({ [REFRESH]: answer });
    const session = createTestSession(api);
    session.start();
    await reaches(session, 'unavailable');
    expect(session.getState()).toMatchObject({ error: { code }, retrying: false });
    expect(api.count(REFRESH)).toBe(1);

    api.on(REFRESH, () => credentials());
    session.retry();
    expect(session.getState()).toMatchObject({ status: 'unavailable', retrying: true });
    session.retry();
    await reaches(session, 'signed-in');

    expect(api.count(REFRESH)).toBe(2);
  });

  it('retries a refresh conflict, and succeeds with the newer cookie', async () => {
    const answers = [refusal(409, 'REFRESH_CONFLICT_RETRY'), credentials()];
    const api = fakeApi({ [REFRESH]: () => answers.shift() ?? refusal(500, 'INTERNAL_ERROR') });
    const session = createTestSession(api);

    session.start();
    await reaches(session, 'signed-in');

    expect(api.count(REFRESH)).toBe(2);
  });

  it('retries a conflict at most twice and then stays undecided, not signed out', async () => {
    const api = fakeApi({ [REFRESH]: () => refusal(409, 'REFRESH_CONFLICT_RETRY') });
    const session = createTestSession(api);

    session.start();
    await reaches(session, 'unavailable');

    expect(api.count(REFRESH)).toBe(3);
    expect(written).toEqual([]);
  });

  it('treats an unanswered call as unavailable after the timeout', async () => {
    vi.useFakeTimers();
    const api = fakeApi();
    const unanswered: typeof fetch = (_input, init) =>
      new Promise((_resolve, reject) => {
        init?.signal?.addEventListener('abort', () => {
          reject(new DOMException('aborted', 'AbortError'));
        });
      });
    const session = createTestSession({ ...api, fetch: unanswered });

    session.start();
    await vi.advanceTimersByTimeAsync(20_000);

    expect(session.getState()).toMatchObject({
      status: 'unavailable',
      error: { code: 'NETWORK_ERROR', status: 0 },
    });
  });
});

describe('business requests', () => {
  it('carry the Bearer token', async () => {
    const { api, session } = await signedIn();
    api.on(DATA, () => ok({ value: 'one' }));

    await expect(load(session)).resolves.toEqual({ value: 'one' });
    expect(bearer(api)).toEqual(['Bearer access-1']);
  });

  it('share one refresh when the token expires, and are each retried once', async () => {
    const { api, session, boundary } = await signedIn();
    expiringData(api);
    api.on(REFRESH, () => credentials('access-2'));

    const results = await Promise.all([load(session), load(session), load(session)]);

    expect(results).toEqual(Array(3).fill({ value: 'fresh' }));
    expect(api.count(REFRESH)).toBe(2);
    expect(api.count(DATA)).toBe(6);
    expect(boundary).not.toHaveBeenCalled();
  });

  it('are retried at most once', async () => {
    const { api, session } = await signedIn();
    api.on(DATA, () => refusal(401, 'TOKEN_EXPIRED'));
    api.on(REFRESH, () => credentials('access-2'));

    await expect(load(session)).rejects.toMatchObject({ code: 'TOKEN_EXPIRED' });

    expect(api.count(DATA)).toBe(2);
    expect(api.count(REFRESH)).toBe(2);
    expect(session.getState().status).toBe('signed-in');
  });

  it('repeat the same method, body, and headers after renewal', async () => {
    const { api, session } = await signedIn();
    api.on('POST /things', ({ headers }) =>
      headers['authorization'] === 'Bearer access-2' ? ok({}) : refusal(401, 'TOKEN_EXPIRED'),
    );
    api.on(REFRESH, () => credentials('access-2'));

    await session.api.request('/things', {
      schema: z.object({}),
      method: 'POST',
      body: { value: 1 },
      headers: { 'Idempotency-Key': 'synthetic-key' },
    });

    const sent = api.sent.filter((r) => r.path === '/things');
    expect(sent.map((r) => [r.body, r.headers['idempotency-key']])).toEqual([
      ['{"value":1}', 'synthetic-key'],
      ['{"value":1}', 'synthetic-key'],
    ]);
  });

  it.each(['UNAUTHENTICATED', 'SESSION_REVOKED'])(
    'end the session exactly once on %s, however many fail',
    async (code) => {
      const { api, session, boundary } = await signedIn();
      api.on(DATA, () => refusal(401, code));
      const states: string[] = [];
      session.subscribe(() => states.push(session.getState().status));

      await Promise.allSettled([load(session), load(session), load(session)]);

      expect(states).toEqual(['signed-out']);
      expect(session.getState()).toEqual({ status: 'signed-out', reason: 'session-expired' });
      expect(boundary).toHaveBeenCalledTimes(1);
      expect(api.count(REFRESH)).toBe(1);
    },
  );

  it('end the session when renewal is definitively refused', async () => {
    const { api, session, boundary } = await signedIn();
    expiringData(api);
    api.on(REFRESH, () => refusal(401, 'REFRESH_REUSE_DETECTED'));

    await expect(load(session)).rejects.toMatchObject({ code: 'REFRESH_REUSE_DETECTED' });

    expect(session.getState()).toEqual({ status: 'signed-out', reason: 'session-expired' });
    expect(boundary).toHaveBeenCalledTimes(1);
    expect(api.count(DATA)).toBe(1);
  });

  it('keep the employee signed in when renewal fails for a transient reason', async () => {
    const { api, session, boundary } = await signedIn();
    expiringData(api);
    api.on(REFRESH, () => refusal(503, 'SERVICE_UNAVAILABLE'));

    await expect(load(session)).rejects.toMatchObject({ code: 'SERVICE_UNAVAILABLE' });

    expect(session.getState().status).toBe('signed-in');
    expect(boundary).not.toHaveBeenCalled();
  });

  it('are refused without being sent when nobody is signed in', async () => {
    const api = fakeApi();
    const session = createTestSession(api);

    await expect(load(session)).rejects.toMatchObject({ code: SESSION_CHANGED });
    expect(api.sent).toEqual([]);
  });

  it('reload the identity once after refusals with 403 (OI-20)', async () => {
    const { api, session } = await signedIn();
    api.on(DATA, () => refusal(403, 'FORBIDDEN'));
    api.on(ME, () => ok(syntheticUser({ permissions: ['reports.view'] })));

    await Promise.allSettled([load(session), load(session)]);

    await vi.waitFor(() => {
      expect(session.getState()).toMatchObject({
        permissionsChanged: true,
        user: { permissions: ['reports.view'] },
      });
    });
    expect(api.count(ME)).toBe(1);
    session.dismissPermissionsNotice();
    expect(session.getState()).toMatchObject({ permissionsChanged: false });
  });

  it.each(['PRIVILEGE_ESCALATION_DENIED', 'SELF_OPERATION_FORBIDDEN'])(
    'reload the identity after an administration refusal %s (05 section 8)',
    async (code) => {
      const { api, session } = await signedIn();
      api.on(DATA, () => refusal(403, code));
      api.on(ME, () => ok(syntheticUser({ permissions: ['reports.view'] })));

      await expect(load(session)).rejects.toMatchObject({ code });

      await vi.waitFor(() => {
        expect(session.getState()).toMatchObject({ permissionsChanged: true });
      });
      expect(api.count(ME)).toBe(1);
    },
  );

  it('say nothing about permissions when the reloaded identity grants the same', async () => {
    const { api, session } = await signedIn();
    api.on(DATA, () => refusal(403, 'FORBIDDEN'));
    api.on(ME, () => ok(syntheticUser()));

    await expect(load(session)).rejects.toMatchObject({ code: 'FORBIDDEN' });
    await sentTimes(api, ME, 1);
    await new Promise((resolve) => setTimeout(resolve, 10));

    expect(session.getState()).toMatchObject({ status: 'signed-in', permissionsChanged: false });
  });

  it('do not loop when the identity read itself is refused', async () => {
    const { api, session } = await signedIn();
    api.on(DATA, () => refusal(403, 'FORBIDDEN'));
    api.on(ME, () => refusal(403, 'FORBIDDEN'));

    await expect(load(session)).rejects.toMatchObject({ code: 'FORBIDDEN' });
    await sentTimes(api, ME, 1);
    await new Promise((resolve) => setTimeout(resolve, 10));

    expect(api.count(ME)).toBe(1);
    expect(session.getState()).toMatchObject({ status: 'signed-in', permissionsChanged: false });
  });

  it('ignore permission keys this client does not know', async () => {
    const api = fakeApi({
      [REFRESH]: () =>
        credentials('access-1', {
          ...syntheticUser(),
          permissions: ['reports.view', 'unknown.key' as 'reports.view'],
        }),
    });
    const { session } = await signedIn(api);

    expect(session.getState()).toMatchObject({ user: { permissions: ['reports.view'] } });
  });
});

describe('sign-in', () => {
  async function visitor() {
    const api = fakeApi({ [REFRESH]: () => refusal(401, 'UNAUTHENTICATED') });
    const boundary = vi.fn();
    const session = createTestSession(api, { onUserBoundary: boundary });
    session.start();
    await reaches(session, 'signed-out');
    boundary.mockClear();
    return { api, session, boundary };
  }

  it('sends the credentials once with the CSRF header and signs in', async () => {
    const { api, session } = await visitor();
    api.on(LOGIN, () => credentials());

    await session.signIn(INPUT);

    expect(session.getState().status).toBe('signed-in');
    expect(api.sent.at(-1)).toMatchObject({
      path: '/auth/login',
      headers: { 'x-bankmanager-csrf': '1' },
      credentials: 'include',
      body: JSON.stringify(INPUT),
    });
    expect(api.sent.at(-1)?.headers).not.toHaveProperty('authorization');
  });

  it.each([
    [401, 'INVALID_CREDENTIALS'],
    [429, 'RATE_LIMITED'],
    [503, 'SERVICE_UNAVAILABLE'],
  ])('rejects a %i %s without retrying or changing the state', async (status, code) => {
    const { api, session } = await visitor();
    api.on(LOGIN, () => refusal(status, code));

    await expect(session.signIn(INPUT)).rejects.toMatchObject({ code });

    expect(api.count(LOGIN)).toBe(1);
    expect(session.getState()).toEqual({ status: 'signed-out', reason: 'none' });
    const reports = JSON.stringify(written);
    expect(reports).not.toContain(INPUT.password);
    expect(reports).not.toContain(INPUT.email);
    expect(written).toHaveLength(status >= 500 ? 1 : 0);
  });

  it('reports a client defect (S4-7) without credentials', async () => {
    const { api, session } = await visitor();
    api.on(LOGIN, () => refusal(403, 'CSRF_REJECTED'));

    await expect(session.signIn(INPUT)).rejects.toBeInstanceOf(ApiError);

    expect(written).toHaveLength(1);
    expect(written[0]?.[1]).toMatchObject({ source: 'session', code: 'CSRF_REJECTED' });
    expect(JSON.stringify(written)).not.toContain(INPUT.password);
  });

  it('clears the caches when a different employee signs in, not for the same one', async () => {
    const { api, session, boundary } = await visitor();
    api.on(LOGIN, () => credentials());
    api.on(LOGOUT, () => ok({}));
    await session.signIn(INPUT);
    await session.signOut();
    boundary.mockClear();
    await session.signIn(INPUT);
    expect(boundary).not.toHaveBeenCalled();
    await session.signOut();
    boundary.mockClear();

    api.on(LOGIN, () => credentials('access-9', OTHER));
    await session.signIn(INPUT);

    expect(boundary).toHaveBeenCalledTimes(1);
  });
});

describe('sign-out', () => {
  it('signs out after the server confirms, once, and clears the caches', async () => {
    const { api, session, boundary, browser } = await signedIn();
    api.on(LOGOUT, () => ok({}));

    const results = await Promise.all([session.signOut(), session.signOut()]);

    expect(results).toEqual([{ ok: true }, { ok: true }]);
    expect(session.getState()).toEqual({ status: 'signed-out', reason: 'signed-out' });
    expect(api.count(LOGOUT)).toBe(1);
    expect(api.sent.at(-1)).toMatchObject({
      headers: { 'x-bankmanager-csrf': '1' },
      credentials: 'include',
    });
    expect(boundary).toHaveBeenCalledTimes(1);
    expect(browser.messages).toEqual([{ type: 'signed-out' }]);
  });

  it.each([
    ['no answer', () => Promise.reject(new TypeError('offline'))],
    ['a server failure', () => refusal(503, 'SERVICE_UNAVAILABLE')],
    ['a rate limit', () => refusal(429, 'RATE_LIMITED')],
  ])('does not claim to have signed out after %s', async (_name, answer) => {
    const { api, session, boundary, browser } = await signedIn();
    api.on(LOGOUT, answer);

    await expect(session.signOut()).resolves.toMatchObject({ ok: false });

    expect(session.getState().status).toBe('signed-in');
    expect(boundary).not.toHaveBeenCalled();
    expect(browser.messages).toEqual([]);
    expect(api.count(LOGOUT)).toBe(1);

    api.on(LOGOUT, () => ok({}));
    await expect(session.signOut()).resolves.toEqual({ ok: true });
  });

  it('waits for a running refresh, which cannot restore the session', async () => {
    const { api, session } = await signedIn();
    const refresh = held();
    expiringData(api);
    api.on(REFRESH, () => refresh.promise);
    api.on(LOGOUT, () => ok({}));
    const request = load(session);
    await sentTimes(api, REFRESH, 2);

    const leaving = session.signOut();
    await new Promise((resolve) => setTimeout(resolve, 5));
    expect(api.count(LOGOUT)).toBe(0);
    refresh.release(credentials('access-2'));

    await expect(leaving).resolves.toEqual({ ok: true });
    await request.catch(() => undefined);
    expect(session.getState()).toEqual({ status: 'signed-out', reason: 'signed-out' });
  });

  it('is still a sign-out when a request is refused while it runs', async () => {
    const { api, session } = await signedIn();
    const logout = held();
    api.on(LOGOUT, () => logout.promise);
    api.on(DATA, () => refusal(401, 'SESSION_REVOKED'));

    const leaving = session.signOut();
    await sentTimes(api, LOGOUT, 1);
    await load(session).catch(() => undefined);
    logout.release(ok({}));
    await leaving;

    expect(session.getState()).toEqual({ status: 'signed-out', reason: 'signed-out' });
  });

  it('discards the response of an earlier session', async () => {
    const { api, session } = await signedIn();
    const data = held();
    api.on(DATA, () => data.promise);
    api.on(LOGOUT, () => ok({}));
    const request = load(session);
    await sentTimes(api, DATA, 1);

    await session.signOut();
    data.release(ok({ value: 'private' }));

    await expect(request).rejects.toMatchObject({ code: SESSION_CHANGED });
  });

  it('is not ended again, or restored, by a late failure of the earlier session', async () => {
    const { api, session } = await signedIn();
    const data = held();
    api.on(DATA, () => data.promise);
    api.on(LOGOUT, () => ok({}));
    api.on(LOGIN, () => credentials('access-9', OTHER));
    const request = load(session);
    await sentTimes(api, DATA, 1);
    await session.signOut();
    await session.signIn(INPUT);

    data.release(refusal(401, 'SESSION_REVOKED'));

    await expect(request).rejects.toMatchObject({ code: SESSION_CHANGED });
    expect(session.getState()).toMatchObject({ status: 'signed-in', user: { id: OTHER.id } });
  });
});

describe('several tabs', () => {
  async function twoTabs() {
    const api = signedInApi();
    const browser = fakeBrowser();
    const boundaries = [vi.fn(), vi.fn()] as const;
    const open = async (index: 0 | 1) => {
      const session = createTestSession(api, {
        tabs: browser.tab(),
        onUserBoundary: boundaries[index],
      });
      session.start();
      await reaches(session, 'signed-in');
      return session;
    };
    const first = await open(0);
    const second = await open(1);
    return { api, browser, boundaries, first, second };
  }

  it('refresh one after another through the shared lock', async () => {
    const api = fakeApi();
    let running = 0;
    let most = 0;
    api.on(REFRESH, async () => {
      most = Math.max(most, (running += 1));
      await new Promise((resolve) => setTimeout(resolve, 5));
      running -= 1;
      return credentials();
    });
    const browser = fakeBrowser();
    const tabs = [0, 1, 2].map(() => createTestSession(api, { tabs: browser.tab() }));

    for (const session of tabs) session.start();
    await Promise.all(tabs.map((session) => reaches(session, 'signed-in')));

    expect(api.count(REFRESH)).toBe(3);
    expect(most).toBe(1);
  });

  it('announce sign-out, which ends the other tab and clears its caches', async () => {
    const { api, boundaries, first, second } = await twoTabs();
    api.on(LOGOUT, () => ok({}));

    await first.signOut();
    await reaches(second, 'signed-out');

    expect(second.getState()).toEqual({ status: 'signed-out', reason: 'signed-out' });
    expect(boundaries[1]).toHaveBeenCalledTimes(1);
    expect(api.count(LOGOUT)).toBe(1);
    expect(api.count(REFRESH)).toBe(2);
  });

  it('do not let a refresh that was waiting restore a signed-out tab', async () => {
    const { api, first, second } = await twoTabs();
    const logout = held();
    api.on(LOGOUT, () => logout.promise);
    expiringData(api);

    const leaving = first.signOut();
    await sentTimes(api, LOGOUT, 1);
    // Queued behind the sign-out on the shared lock.
    const request = load(second).catch((error: unknown) => error);
    await sentTimes(api, DATA, 1);
    api.on(REFRESH, () => refusal(401, 'SESSION_REVOKED'));
    logout.release(ok({}));
    await leaving;
    await request;
    await reaches(second, 'signed-out');

    expect(second.getState()).toMatchObject({ status: 'signed-out' });
    expect(first.getState()).toEqual({ status: 'signed-out', reason: 'signed-out' });
  });

  it('switch to a different employee who signed in, without the old data', async () => {
    const { api, boundaries, first, second, browser } = await twoTabs();
    const data = held();
    api.on(DATA, () => data.promise);
    const oldRequest = load(second);
    await sentTimes(api, DATA, 1);
    api.on(LOGIN, () => credentials('access-9', OTHER));
    api.on(REFRESH, () => credentials('access-10', OTHER));
    const seen: string[] = [];
    second.subscribe(() => seen.push(second.getState().status));

    await first.signIn(INPUT);
    await vi.waitFor(() => {
      expect(second.getState()).toMatchObject({ status: 'signed-in', user: { id: OTHER.id } });
    });
    data.release(ok({ value: 'of the earlier employee' }));

    await expect(oldRequest).rejects.toMatchObject({ code: SESSION_CHANGED });
    // Nothing of the earlier employee stays on screen while the new one is loaded.
    expect(seen[0]).toBe('restoring');
    expect(boundaries[1]).toHaveBeenCalled();
    expect(browser.messages).toEqual([{ type: 'signed-in', employeeId: OTHER.id }]);
  });

  it('renew quietly when the same employee signed in again', async () => {
    const { api, boundaries, first, second } = await twoTabs();
    api.on(LOGIN, () => credentials('access-9'));
    api.on(REFRESH, () => credentials('access-10'));
    api.on(DATA, () => ok({ value: 'one' }));
    const seen: string[] = [];
    second.subscribe(() => seen.push(second.getState().status));

    await first.signIn(INPUT);
    await sentTimes(api, REFRESH, 3);
    await load(second);

    expect(new Set(seen)).toEqual(new Set(['signed-in']));
    expect(boundaries[1]).not.toHaveBeenCalled();
    expect(bearer(api)).toEqual(['Bearer access-10']);
  });

  it('restore a signed-out tab when another tab signs in', async () => {
    const api = fakeApi({ [REFRESH]: () => refusal(401, 'UNAUTHENTICATED') });
    const browser = fakeBrowser();
    const first = createTestSession(api, { tabs: browser.tab() });
    const second = createTestSession(api, { tabs: browser.tab() });
    first.start();
    second.start();
    await reaches(first, 'signed-out');
    await reaches(second, 'signed-out');
    api.on(LOGIN, () => credentials());
    api.on(REFRESH, () => credentials('access-2'));

    await first.signIn(INPUT);

    await reaches(second, 'signed-in');
  });

  it('never retry an earlier employee request when the refresh returns another', async () => {
    const { api, session, boundary } = await signedIn();
    expiringData(api);
    api.on(REFRESH, () => credentials('access-2', OTHER));

    await expect(load(session)).rejects.toMatchObject({ code: SESSION_CHANGED });

    expect(api.count(DATA)).toBe(1);
    expect(session.getState()).toMatchObject({ status: 'signed-in', user: { id: OTHER.id } });
    expect(boundary).toHaveBeenCalledTimes(1);
  });

  it('do not sign out a newer employee with an earlier sign-out', async () => {
    const { api, first, second } = await twoTabs();
    const login = held();
    api.on(LOGIN, () => login.promise);
    api.on(REFRESH, () => credentials('access-10', OTHER));
    api.on(LOGOUT, () => ok({}));
    const signingIn = first.signIn(INPUT);
    await sentTimes(api, LOGIN, 1);

    const leaving = second.signOut();
    login.release(credentials('access-9', OTHER));
    await signingIn;
    await leaving;

    expect(api.count(LOGOUT)).toBe(0);
    expect(first.getState().status).toBe('signed-in');
  });

  it('send no token to each other', async () => {
    const { api, first, browser } = await twoTabs();
    api.on(LOGIN, () => credentials('access-secret'));
    api.on(LOGOUT, () => ok({}));

    await first.signIn(INPUT);
    await first.signOut();

    expect(JSON.stringify(browser.messages)).not.toContain('access');
    expect(browser.messages).toHaveLength(2);
  });
});

describe('recovery calls', () => {
  it('send each request once, without the cookie or an Authorization header', async () => {
    const api = fakeApi({
      'POST /auth/forgot-password': () => ok({ message: 'If the account exists.' }, 202),
      'POST /auth/reset-password': () =>
        refusal(400, 'PASSWORD_POLICY_VIOLATION', [
          { field: 'newPassword', message: 'Use at least 15 characters.' },
        ]),
    });
    const session = createTestSession(api);

    await session.recovery.requestPasswordReset(INPUT.email);
    await expect(session.recovery.resetPassword('synthetic-token', 'short')).rejects.toMatchObject({
      code: 'PASSWORD_POLICY_VIOLATION',
      details: [{ field: 'newPassword', message: 'Use at least 15 characters.' }],
    });

    expect(api.sent.map((r) => [r.path, r.credentials, r.body])).toEqual([
      ['/auth/forgot-password', 'omit', JSON.stringify({ email: INPUT.email })],
      [
        '/auth/reset-password',
        'omit',
        JSON.stringify({ token: 'synthetic-token', newPassword: 'short' }),
      ],
    ]);
    expect(api.sent.every((r) => !('authorization' in r.headers))).toBe(true);
    expect(written).toEqual([]);
  });

  it('report a failure without the token or password', async () => {
    const api = fakeApi({
      'POST /auth/reset-password': () => refusal(500, 'INTERNAL_ERROR'),
    });
    const session = createTestSession(api);

    await session.recovery.resetPassword('synthetic-token', 'a synthetic password').catch(() => {});

    expect(written).toHaveLength(1);
    expect(JSON.stringify(written)).not.toContain('synthetic');
  });
});
