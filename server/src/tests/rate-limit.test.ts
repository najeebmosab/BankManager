/**
 * T-SEC-21 without a database: addresses, counting rules, order, and probes of the
 * library. Per-employee limits and successful sign-ins are in the database tests.
 */
import express from 'express';
import { ipKeyGenerator, type Options, rateLimit } from 'express-rate-limit';
import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { errorHandler } from '../middlewares/error-handler.js';
import { limitUnverifiedBearer } from '../middlewares/ip-rate-limit.js';
import {
  createRateLimiters,
  DEFAULT_RATE_LIMITS,
  type RateLimitSettings,
  SIGN_IN_COUNTING,
} from '../middlewares/rate-limit.js';
import { AppError } from '../shared/errors.js';
import { createLogger } from '../shared/logger.js';
import { mongo } from '../shared/odm.js';
import { buildTestAuth } from './support/auth-app.js';
import { authClient, CSRF_HEADERS, errorOf, setCookies } from './support/auth-requests.js';
import { buildTestApp, TEST_ORIGIN } from './test-app.js';

const SESSION = 'b'.repeat(24);

async function limitedApp(limits: Partial<RateLimitSettings>) {
  const { auth } = await buildTestAuth({ rateLimits: { ...DEFAULT_RATE_LIMITS, ...limits } });
  const { app, logLines } = buildTestApp({}, { auth });
  return { app, auth, logLines, client: authClient(app) };
}

/** Refused by validation, so it needs no database and counts as a failed sign-in. */
const failing = (email = 'someone@example.test') => ({ email });

async function statuses(count: number, send: () => PromiseLike<{ status: number }>) {
  const result: number[] = [];
  for (let index = 0; index < count; index += 1) result.push((await send()).status);
  return result;
}

const times = (count: number, status: number) => Array<number>(count).fill(status);

describe('T-SEC-21 the limits of 11, section 11', () => {
  it('uses the approved numbers and a 15-minute window', () => {
    // Written by hand from the table.
    expect(DEFAULT_RATE_LIMITS).toStrictEqual({
      windowMs: 900_000,
      loginPerIpAndEmail: 5,
      loginPerIp: 100,
      forgotPasswordPerIpAndEmail: 3,
      forgotPasswordPerIp: 30,
      resetPasswordPerIp: 50,
      changePasswordPerEmployee: 5,
      refreshPerSession: 60,
      refreshPerIp: 1000,
      logoutPerIp: 300,
      expiredTokenPerIp: 1000,
      authenticatedPerEmployee: 1000,
      otherPerIp: 300,
    });
  });

  it('applies the default sign-in limit per address and email: 5', async () => {
    const client = authClient(buildTestApp().app);

    await expect(statuses(6, () => client.login(failing()))).resolves.toStrictEqual([
      ...times(5, 400),
      429,
    ]);
  });

  it('answers a refusal in the standard envelope, issuing nothing', async () => {
    const { client } = await limitedApp({ loginPerIpAndEmail: 1 });
    await client.login(failing());

    const response = await client.login(failing());

    expect(response.status).toBe(429);
    expect(errorOf(response)).toStrictEqual({
      code: 'RATE_LIMITED',
      message: 'Too many requests. Try again later.',
      requestId: response.headers['x-request-id'],
    });
    expect(response.headers['cache-control']).toBe('no-store');
    expect(setCookies(response)).toStrictEqual([]);
  });

  it('keys the sign-in limit on the normalized email', async () => {
    const { client } = await limitedApp({ loginPerIpAndEmail: 2 });
    await client.login(failing('someone@example.test'));
    await client.login(failing('  SomeOne@Example.TEST '));

    expect((await client.login(failing('SOMEONE@EXAMPLE.TEST'))).status).toBe(429);
    expect((await client.login(failing('another@example.test'))).status).toBe(400);
  });

  it('limits failed sign-ins per address, whatever the email', async () => {
    const { client } = await limitedApp({ loginPerIp: 3 });
    let n = 0;

    await expect(
      statuses(4, () => client.login(failing(`user${String((n += 1))}@example.test`))),
    ).resolves.toStrictEqual([400, 400, 400, 429]);
  });

  it.each<[string, string, string]>([
    ['malformed JSON', 'application/json', '{'],
    ['a refused content type', 'text/plain', 'x'],
    ['a refused charset', 'application/json; charset=utf-16le', '{}'],
  ])('counts %s before any body is read (D1)', async (_label, type, sent) => {
    const { app } = await limitedApp({ loginPerIp: 2 });
    const send = () =>
      request(app)
        .post('/api/v1/auth/login')
        .set(CSRF_HEADERS)
        .set('Content-Type', type)
        .send(sent);

    await expect(statuses(3, send)).resolves.toStrictEqual([400, 400, 429]);
  });

  it('refuses a limited address before reading an oversized body', async () => {
    const { client } = await limitedApp({ loginPerIp: 1 });
    await client.login(failing());

    const response = await client.login({ password: 'x'.repeat(200_000) });

    expect(response.status).toBe(429);
  });

  it('applies the address limit to every spelling that reaches the route', async () => {
    const { app } = await limitedApp({ loginPerIp: 2, otherPerIp: 100 });
    const send = (path: string) => () => request(app).post(path).set(CSRF_HEADERS).send(failing());
    await send('/api/v1/auth/login/')();
    await send('/API/V1/Auth/LOGIN')();

    expect((await send('/api/v1/auth/login?x=1')()).status).toBe(429);
  });

  it('does not count a 403 or a server error as a failed sign-in (S4-11)', async () => {
    const { app, client } = await limitedApp({ loginPerIp: 1, loginPerIpAndEmail: 1 });
    const withoutCsrf = () => request(app).post('/api/v1/auth/login').send(failing());
    // No database exists here, so a valid request ends with a server error.
    const valid = () => client.login({ ...failing(), password: 'Synthetic words' });

    for (const status of await statuses(3, withoutCsrf)) expect(status).toBe(403);
    for (const status of await statuses(3, valid)) expect(status).toBeGreaterThanOrEqual(500);
    // The budget of one failure is still unused.
    await expect(statuses(2, () => client.login(failing()))).resolves.toStrictEqual([400, 429]);
  });

  it('checks CSRF before the email limit, which therefore stays unused', async () => {
    const { app, client } = await limitedApp({ loginPerIpAndEmail: 1 });
    // The client's origin without the custom header.
    await request(app).post('/api/v1/auth/login').set('Origin', TEST_ORIGIN).send(failing());

    expect((await client.login(failing())).status).toBe(400);
  });

  it('counts every refresh per address', async () => {
    const { client } = await limitedApp({ refreshPerIp: 2 });

    await expect(statuses(3, () => client.refresh())).resolves.toStrictEqual([401, 401, 429]);
  });

  it('counts every refresh per verified session, before the database', async () => {
    const { client, auth } = await limitedApp({ refreshPerSession: 2 });
    const cookie = `bm_refresh=${auth.refreshTokens.issue(SESSION).token}`;
    const otherCookie = `bm_refresh=${auth.refreshTokens.issue('c'.repeat(24)).token}`;

    const first = await statuses(3, () => client.refresh(cookie));

    expect(first[0]).toBeGreaterThanOrEqual(500);
    expect(first[2]).toBe(429);
    expect((await client.refresh(otherCookie)).status).not.toBe(429);
  });

  it('never keys the session limit on an unverified token', async () => {
    const { client, auth } = await limitedApp({ refreshPerSession: 1 });
    const genuine = auth.refreshTokens.issue(SESSION).token;
    const forged = `bm_refresh=${SESSION}.${'A'.repeat(43)}.${'A'.repeat(43)}`;

    await expect(statuses(3, () => client.refresh(forged))).resolves.toStrictEqual(times(3, 401));
    // Knowing the session identifier did not use up its budget.
    expect((await client.refresh(`bm_refresh=${genuine}`)).status).not.toBe(429);
  });

  it.each<[string, 'get' | 'post' | 'delete', string]>([
    ['an unmatched path', 'get', '/missing'],
    ['health', 'get', '/health'],
    ['documentation', 'get', '/api/openapi.json'],
    ['an unmatched method', 'delete', '/api/v1/auth/login'],
    ['a Bearer route without a token', 'get', '/api/v1/fixture'],
  ])('counts %s against the "other" limit', async (_label, method, path) => {
    const { app } = await limitedApp({ otherPerIp: 2 });
    const send = () => request(app)[method](path).set('Origin', TEST_ORIGIN);

    expect((await statuses(3, send))[2]).toBe(429);
    // One shared budget.
    expect((await request(app).get('/another')).status).toBe(429);
  });

  it('counts a path that cannot be decoded', async () => {
    const { auth } = await buildTestAuth({
      rateLimits: { ...DEFAULT_RATE_LIMITS, otherPerIp: 1 },
    });
    const { app } = buildTestApp(
      {},
      {
        auth,
        additionalRoutes: [
          { method: 'get', path: '/fixture/:id', access: { kind: 'authenticated' }, handlers: [] },
        ],
      },
    );
    const send = () => request(app).get('/api/v1/fixture/%E0%A4%A');

    await expect(statuses(2, send)).resolves.toStrictEqual([400, 429]);
  });

  it('limits sign-out on its own budget, apart from "other"', async () => {
    const { app, client } = await limitedApp({ otherPerIp: 1, logoutPerIp: 2 });
    await request(app).get('/missing');
    expect((await request(app).get('/missing')).status).toBe(429);

    await expect(statuses(3, () => client.logout())).resolves.toStrictEqual([200, 200, 429]);
  });

  it('keeps the routes with their own row out of the "other" limit', async () => {
    const { app, client } = await limitedApp({ otherPerIp: 1 });
    await request(app).get('/missing');

    expect((await client.login(failing())).status).toBe(400);
    expect((await client.refresh()).status).toBe(401);
  });

  it('does not trust forwarding headers', async () => {
    const { app, logLines } = await limitedApp({ otherPerIp: 2 });
    let n = 0;
    const send = () => {
      n += 1;
      return request(app)
        .get('/missing')
        .set('X-Forwarded-For', `203.0.113.${String(n)}`)
        .set('Forwarded', `for=203.0.113.${String(n)}`)
        .set('X-Real-IP', `203.0.113.${String(n)}`);
    };

    expect((await statuses(3, send))[2]).toBe(429);
    expect(logLines.join('\n')).not.toContain('rate limiter report');
  });

  it('keeps separate counters in each application instance', async () => {
    const { auth } = await buildTestAuth({
      rateLimits: { ...DEFAULT_RATE_LIMITS, otherPerIp: 1 },
    });
    const first = buildTestApp({}, { auth }).app;
    const second = buildTestApp({}, { auth }).app;
    await request(first).get('/missing');

    expect((await request(first).get('/missing')).status).toBe(429);
    expect((await request(second).get('/missing')).status).toBe(404);
  });

  it('allows requests again after the window', async () => {
    // Long enough that the first two requests share a window on a busy machine.
    const { app } = await limitedApp({ otherPerIp: 1, windowMs: 2_000 });
    await request(app).get('/missing');
    expect((await request(app).get('/missing')).status).toBe(429);

    await new Promise((resolve) => setTimeout(resolve, 2_200));

    expect((await request(app).get('/missing')).status).toBe(404);
  });

  it('reports no library misconfiguration while building an application', async () => {
    const { logLines } = await limitedApp({});

    expect(logLines).toStrictEqual([]);
  });
});

describe('T-SEC-21 requests of other websites never use a limit (M-1)', () => {
  const FOREIGN = 'https://evil.example';
  const CLIENT_ONLY = ['login', 'refresh', 'logout', 'forgot-password', 'reset-password'];
  const ONE_EACH: Partial<RateLimitSettings> = {
    loginPerIp: 1,
    refreshPerIp: 1,
    forgotPasswordPerIp: 1,
    resetPasswordPerIp: 1,
    logoutPerIp: 1,
    otherPerIp: 1,
  };
  /** What a browser can be made to send, and what it adds by itself. */
  const FOREIGN_POSTS: [string, Record<string, string>][] = [
    ['no Origin', {}],
    ['a foreign Origin', { Origin: FOREIGN }],
    ['an opaque Origin', { Origin: 'null' }],
    ['a look-alike Origin', { Origin: `${TEST_ORIGIN}.evil.example` }],
    ['a cross-site mark', { Origin: FOREIGN, 'Sec-Fetch-Site': 'cross-site' }],
    ['a same-site mark', { Origin: 'http://localhost:8080', 'Sec-Fetch-Site': 'same-site' }],
  ];

  it.each(FOREIGN_POSTS)('refuses and does not count a POST with %s', async (_label, headers) => {
    const { app, client } = await limitedApp(ONE_EACH);

    for (const path of CLIENT_ONLY) {
      const send = () =>
        request(app)
          .post(`/api/v1/auth/${path}`)
          .set(headers)
          .set('X-BankManager-CSRF', '1')
          .send({});
      const response = await send();

      expect(errorOf(response).code, path).toBe('CSRF_REJECTED');
      expect(setCookies(response), path).toStrictEqual([]);
      await expect(statuses(3, send), path).resolves.toStrictEqual(times(3, 403));
    }

    // Every budget of the client is still whole.
    expect((await client.login(failing())).status).toBe(400);
    expect((await client.refresh()).status).toBe(401);
    expect((await client.logout()).status).toBe(200);
  });

  it.each<[string, string]>([
    ['an unmatched path', '/missing'],
    ['a Bearer route', '/api/v1/auth/change-password'],
  ])('does not count a foreign POST to %s without fetch metadata', async (_label, path) => {
    const { app } = await limitedApp({ otherPerIp: 1 });
    const foreign = () => request(app).post(path).set('Origin', FOREIGN);

    await expect(statuses(3, foreign)).resolves.toStrictEqual(times(3, 403));
    expect((await request(app).get('/missing')).status).toBe(404);
  });

  it('refuses a foreign POST before reading its body', async () => {
    const { app } = await limitedApp(ONE_EACH);

    const response = await request(app)
      .post('/api/v1/auth/forgot-password')
      .set('Origin', FOREIGN)
      .set('Content-Type', 'application/json')
      .send(`"${'x'.repeat(200_000)}"`);

    expect(errorOf(response).code).toBe('CSRF_REJECTED');
  });

  it.each<[string, string]>([
    ['an unmatched path', '/missing'],
    ['health', '/health'],
    ['documentation', '/api/openapi.json'],
    ['a Bearer route', '/api/v1/auth/me'],
    ['a path that cannot be decoded', '/api/v1/auth/%E0%A4%A'],
  ])('does not count a cross-site GET of %s', async (_label, path) => {
    const { app } = await limitedApp({ otherPerIp: 1 });
    // An image or a link: no Origin, only the browser's own mark.
    const foreign = () => request(app).get(path).set('Sec-Fetch-Site', 'cross-site');

    await expect(statuses(3, foreign)).resolves.toStrictEqual(times(3, 403));
    expect((await request(app).get('/missing')).status).toBe(404);
  });

  it.each(['same-origin', 'none'])('counts a request marked %s as before', async (site) => {
    const { app } = await limitedApp({ otherPerIp: 1 });
    const send = () => request(app).get('/missing').set('Sec-Fetch-Site', site);

    await expect(statuses(2, send)).resolves.toStrictEqual([404, 429]);
  });

  it('accepts the client origin when the browser marks it as another site', async () => {
    const { app } = await limitedApp({ loginPerIp: 1 });
    const send = () =>
      request(app)
        .post('/api/v1/auth/login')
        .set(CSRF_HEADERS)
        .set('Sec-Fetch-Site', 'same-site')
        .send(failing());

    await expect(statuses(2, send)).resolves.toStrictEqual([400, 429]);
  });
});

/** A probe of one limiter: the answer has the status that the request asks for. */
function probe(options: Partial<Options>) {
  const app = express();
  app.use(rateLimit({ limit: 1, validate: false, ...options }));
  app.get('/:status', (req, res) => void res.status(Number(req.params.status)).end());
  return request(app);
}

describe('T-SEC-21 a signed token refused before authentication', () => {
  async function refusals(authorization: 'signed' | 'unsigned', type: string, sent: string) {
    // Three refusals are allowed only where a request would otherwise count twice.
    const { app, auth } = await limitedApp({ otherPerIp: 2 });
    const { token } = await auth.accessTokens.issue({
      employeeId: 'a'.repeat(24),
      sessionId: SESSION,
    });
    return statuses(3, () =>
      request(app)
        .post('/api/v1/auth/change-password')
        .set('Authorization', `Bearer ${authorization === 'signed' ? token : 'unsigned'}`)
        .set('Content-Type', type)
        .send(sent),
    );
  }

  const CASES: [string, string, string, number][] = [
    ['a refused content type', 'text/plain', 'x', 400],
    ['malformed JSON', 'application/json', '{', 400],
    ['a refused charset', 'application/json; charset=utf-16le', '{}', 400],
    ['an oversized body', 'application/json', `"${'x'.repeat(110_000)}"`, 413],
  ];

  it.each(CASES)('counts %s against the address', async (_label, type, sent, status) => {
    await expect(refusals('signed', type, sent)).resolves.toStrictEqual([status, status, 429]);
  });

  it.each(CASES)('counts %s once without a signed token', async (_label, type, sent, status) => {
    await expect(refusals('unsigned', type, sent)).resolves.toStrictEqual([status, status, 429]);
  });
});

describe('T-SEC-21 an expired access token', () => {
  async function expiredRequests(limits: Partial<RateLimitSettings>) {
    let offset = -60 * 60 * 1000;
    const { auth } = await buildTestAuth({
      rateLimits: { ...DEFAULT_RATE_LIMITS, ...limits },
      now: () => new Date(Date.now() + offset),
    });
    const { token } = await auth.accessTokens.issue({
      employeeId: 'a'.repeat(24),
      sessionId: SESSION,
    });
    offset = 0;
    const { app } = buildTestApp({}, { auth });
    const send = () => request(app).get('/api/v1/auth/me').set('Authorization', `Bearer ${token}`);
    return { app, send };
  }

  it('still asks for a renewal when the "other" limit is used up', async () => {
    const { app, send } = await expiredRequests({ otherPerIp: 1 });
    await request(app).get('/missing');
    expect((await request(app).get('/missing')).status).toBe(429);

    const response = await send();

    expect(response.status).toBe(401);
    expect(errorOf(response).code).toBe('TOKEN_EXPIRED');
  });

  it('has its own limit, which does not use the "other" one', async () => {
    const { app, send } = await expiredRequests({ otherPerIp: 1, expiredTokenPerIp: 2 });

    await expect(statuses(3, send)).resolves.toStrictEqual([401, 401, 429]);
    expect((await request(app).get('/missing')).status).toBe(404);
  });
});

describe('T-SEC-21 a server failure while a signed token is unverified (S4-11)', () => {
  /** Fails as `authenticate` would: after the token check, before an actor exists. */
  function failingApp(error: Error) {
    const logger = createLogger('silent');
    const limiters = createRateLimiters({ ...DEFAULT_RATE_LIMITS, otherPerIp: 1 }, logger);
    const app = express();
    app.get('/', (_req, res, next) => {
      const employeeId = 'a'.repeat(24);
      res.locals.accessVerification = {
        status: 'valid',
        claims: {
          employeeId,
          sessionId: SESSION,
          tokenId: 'id',
          issuedAt: new Date(),
          expiresAt: new Date(),
        },
      };
      next(error);
    });
    app.use(limitUnverifiedBearer(limiters), errorHandler(logger));
    return request(app);
  }

  it.each([
    ['an unavailable database', new mongo.MongoNetworkError('down'), 503],
    ['an unexpected failure', new Error('broken'), 500],
  ])('never counts %s against the address', async (_label, error, status) => {
    const client = failingApp(error);

    await expect(statuses(3, () => client.get('/'))).resolves.toStrictEqual(times(3, status));
  });

  it('still counts a refusal', async () => {
    const client = failingApp(new AppError(401, 'SESSION_REVOKED', 'The session has ended.'));

    await expect(statuses(2, () => client.get('/'))).resolves.toStrictEqual([401, 429]);
  });
});

describe('T-SEC-21 probes of the rate-limit library', () => {
  it.each([403, 409, 413, 429, 500, 503])(
    'by default would count a %d as a failure, unlike the sign-in rule',
    async (status) => {
      const byDefault = probe({ skipSuccessfulRequests: true });
      const signIn = probe(SIGN_IN_COUNTING);

      await byDefault.get(`/${String(status)}`);
      await signIn.get(`/${String(status)}`);

      expect((await byDefault.get('/200')).status).toBe(429);
      expect((await signIn.get('/200')).status).toBe(200);
    },
  );

  it.each([400, 401])('counts a %d as a failed sign-in', async (status) => {
    const signIn = probe(SIGN_IN_COUNTING);
    await signIn.get(`/${String(status)}`);

    expect((await signIn.get('/200')).status).toBe(429);
  });

  it('groups IPv6 addresses by subnet and unwraps mapped IPv4', () => {
    expect(ipKeyGenerator('2001:db8:abcd:1200::1')).toBe(
      ipKeyGenerator('2001:db8:abcd:12ff:ffff::2'),
    );
    expect(ipKeyGenerator('2001:db8:abcd:1200::1')).not.toBe(
      ipKeyGenerator('2001:db8:abcd:1300::1'),
    );
    expect(ipKeyGenerator('::ffff:203.0.113.7')).toBe('203.0.113.7');
    expect(ipKeyGenerator('203.0.113.7')).not.toBe(ipKeyGenerator('203.0.113.8'));
  });

  it('applies that grouping in the application limiters', async () => {
    const limiters = createRateLimiters(
      { ...DEFAULT_RATE_LIMITS, otherPerIp: 1 },
      createLogger('silent'),
    );
    const app = express();
    // Stands in for the connection address, which a local test cannot choose.
    app.use((req, _res, next) => {
      Object.defineProperty(req, 'ip', { value: req.get('test-address') });
      next();
    });
    app.use(limiters.otherByIp);
    app.get('/', (_req, res) => void res.end());
    app.use(errorHandler(createLogger('silent')));
    const from = async (address: string) =>
      (await request(app).get('/').set('test-address', address)).status;

    expect(await from('2001:db8:abcd:1200::1')).toBe(200);
    expect(await from('2001:db8:abcd:12aa::9')).toBe(429);
    expect(await from('2001:db8:abcd:3400::1')).toBe(200);
  });
});
