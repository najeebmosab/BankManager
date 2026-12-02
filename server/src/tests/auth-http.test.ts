/**
 * The authentication routes without a database: everything here is decided before the
 * database is read. No connection exists, so a read would fail with a 500.
 */
import { createHmac } from 'node:crypto';
import { SignJWT } from 'jose';
import request from 'supertest';
import { describe, expect, it, vi } from 'vitest';
import { EmployeeModel } from '../modules/employees/employee.model.js';
import { SessionModel } from '../modules/auth/session.model.js';
import { buildTestAuth, createClock } from './support/auth-app.js';
import { authTestEnv } from './support/auth-env.js';
import {
  authClient,
  CSRF_HEADERS,
  errorOf,
  FIXTURE_ROUTES,
  setCookies,
} from './support/auth-requests.js';
import { buildTestApp, TEST_ORIGIN } from './test-app.js';

const EMPLOYEE = 'a'.repeat(24);
const SESSION = 'b'.repeat(24);
const CLEARED = 'bm_refresh=; Max-Age=0; Path=/api/v1/auth; HttpOnly; SameSite=Strict';

/** Fails the test if a route reaches the database. */
function watchDatabase() {
  return [
    vi.spyOn(SessionModel, 'findById'),
    vi.spyOn(SessionModel, 'findOneAndUpdate'),
    vi.spyOn(SessionModel, 'updateOne'),
    vi.spyOn(EmployeeModel, 'findOne'),
    vi.spyOn(EmployeeModel, 'findById'),
  ];
}
const untouched = (spies: ReturnType<typeof watchDatabase>) => {
  for (const spy of spies) expect(spy).not.toHaveBeenCalled();
};

const POSTS = ['login', 'refresh', 'logout'] as const;
const body = { email: 'someone@example.test', password: 'Synthetic words for one test' };

describe('T-SEC-12 CSRF and Origin', () => {
  const variants: readonly [string, Record<string, string>][] = [
    ['no Origin', { 'X-BankManager-CSRF': '1' }],
    ['a foreign Origin', { ...CSRF_HEADERS, Origin: 'https://evil.example' }],
    ['the null Origin', { ...CSRF_HEADERS, Origin: 'null' }],
    ['a look-alike Origin', { ...CSRF_HEADERS, Origin: `${TEST_ORIGIN}.evil.example` }],
    ['another port', { ...CSRF_HEADERS, Origin: 'http://localhost:5174' }],
    ['another scheme', { ...CSRF_HEADERS, Origin: 'https://localhost:5173' }],
    ['the loopback address', { ...CSRF_HEADERS, Origin: 'http://127.0.0.1:5173' }],
    ['a trailing slash', { ...CSRF_HEADERS, Origin: `${TEST_ORIGIN}/` }],
    ['only a Referer', { Referer: `${TEST_ORIGIN}/`, 'X-BankManager-CSRF': '1' }],
    ['no custom header', { Origin: TEST_ORIGIN }],
    ['the header value 0', { ...CSRF_HEADERS, 'X-BankManager-CSRF': '0' }],
    ['the header value true', { ...CSRF_HEADERS, 'X-BankManager-CSRF': 'true' }],
    ['a repeated header value', { ...CSRF_HEADERS, 'X-BankManager-CSRF': '1, 1' }],
    ['neither', {}],
  ];

  it.each(variants)('rejects sign-in, refresh, and logout with %s', async (_label, headers) => {
    const spies = watchDatabase();
    const { app, auth } = buildTestApp();
    const cookie = `bm_refresh=${auth.refreshTokens.issue(SESSION).token}`;

    for (const path of POSTS) {
      const call = request(app).post(`/api/v1/auth/${path}`).set(headers).set('Cookie', cookie);
      const response = await (path === 'login' ? call.send(body) : call);

      expect(response.status, path).toBe(403);
      expect(errorOf(response).code, path).toBe('CSRF_REJECTED');
      // Nothing is issued, and the cookie is neither set nor cleared.
      expect(setCookies(response), path).toStrictEqual([]);
    }
    untouched(spies);
  });

  it.each<[string, string, number, string]>([
    ['a foreign page', 'https://evil.example', 403, 'CSRF_REJECTED'],
    ['the client origin', TEST_ORIGIN, 400, 'MALFORMED_REQUEST'],
  ])('rejects a form submission from %s', async (_label, origin, status, code) => {
    const spies = watchDatabase();
    const response = await request(buildTestApp().app)
      .post('/api/v1/auth/logout')
      .set('Origin', origin)
      .type('form')
      .send('a=1');

    expect(response.status).toBe(status);
    expect(errorOf(response).code).toBe(code);
    expect(setCookies(response)).toStrictEqual([]);
    untouched(spies);
  });

  it('allows the custom header in a preflight from the client origin only', async () => {
    const { app } = buildTestApp();
    const preflight = (origin: string) =>
      request(app)
        .options('/api/v1/auth/refresh')
        .set('Origin', origin)
        .set('Access-Control-Request-Method', 'POST')
        .set('Access-Control-Request-Headers', 'x-bankmanager-csrf');

    const own = await preflight(TEST_ORIGIN);
    expect(own.headers['access-control-allow-headers']).toBe('x-bankmanager-csrf');
    expect((await preflight('https://evil.example')).headers).not.toHaveProperty(
      'access-control-allow-origin',
    );
  });
});

describe('request validation (10, section 3)', () => {
  const rejected: readonly [string, object | undefined][] = [
    ['no body', undefined],
    ['an empty object', {}],
    ['no password', { email: body.email }],
    ['an empty password', { ...body, password: '' }],
    ['a password above 1,024 characters', { ...body, password: 'x'.repeat(1025) }],
    ['a malformed email', { ...body, email: 'do-not-echo' }],
    ['an email operator object', { ...body, email: { $ne: null } }],
    ['a password operator object', { ...body, password: { $gt: '' } }],
    ['an array', [body]],
    ['a text rememberMe', { ...body, rememberMe: 'true' }],
    ['an unknown field', { ...body, doNotEcho: 'do-not-echo' }],
    ['a privileged field', { ...body, roleId: EMPLOYEE }],
  ];

  it.each(rejected)('refuses %s without echoing it', async (_label, value) => {
    const spies = watchDatabase();
    const { app, logLines } = buildTestApp();
    const response = await authClient(app).login(value);

    expect(response.status).toBe(400);
    const error = errorOf(response);
    expect(error.code).toBe('VALIDATION_ERROR');
    expect(error.details?.length).toBeGreaterThan(0);
    expect(response.text + logLines.join('\n')).not.toMatch(
      /do-not-echo|doNotEcho|Synthetic words|xxxxxxxx/,
    );
    expect(setCookies(response)).toStrictEqual([]);
    untouched(spies);
  });

  it('names the field of a refusal with a fixed message', async () => {
    const response = await authClient(buildTestApp().app).login({ ...body, email: 'nobody' });

    expect(errorOf(response).details).toStrictEqual([{ field: 'email', message: 'Is not valid.' }]);
  });

  it.each(POSTS)('refuses a query parameter on %s', async (path) => {
    const spies = watchDatabase();
    const response = await request(buildTestApp().app)
      .post(`/api/v1/auth/${path}?token=do-not-echo`)
      .set(CSRF_HEADERS)
      .send(path === 'login' ? body : undefined);

    expect(errorOf(response).code).toBe('VALIDATION_ERROR');
    expect(response.text).not.toContain('do-not-echo');
    untouched(spies);
  });

  it.each(['refresh', 'logout'] as const)('refuses a field in the body of %s', async (path) => {
    const spies = watchDatabase();
    const response = await request(buildTestApp().app)
      .post(`/api/v1/auth/${path}`)
      .set(CSRF_HEADERS)
      .send({ refreshToken: 'do-not-echo' });

    expect(errorOf(response).code).toBe('VALIDATION_ERROR');
    // Logout clears the cookie in every answer past the CSRF check.
    expect(setCookies(response)).toStrictEqual(path === 'logout' ? [CLEARED] : []);
    untouched(spies);
  });
});

describe('refresh tokens are verified before any database read (OI-08, R7)', () => {
  const forgeries = (genuine: string): [string, string | undefined][] => {
    const [, random = '', mac = ''] = genuine.split('.');
    const wrongKey = createHmac('sha256', 'w'.repeat(32))
      .update(`${SESSION}.${random}`)
      .digest('base64url');
    const flipped = `${mac.startsWith('A') ? 'B' : 'A'}${mac.slice(1)}`;
    return [
      ['no cookie', undefined],
      ['an empty cookie', 'bm_refresh='],
      ['another cookie name', `refresh=${genuine}`],
      ['a session identifier alone', `bm_refresh=${SESSION}`],
      ['an altered MAC', `bm_refresh=${SESSION}.${random}.${flipped}`],
      ['another session identifier', `bm_refresh=${'c'.repeat(24)}.${random}.${mac}`],
      ['a MAC made with another secret', `bm_refresh=${SESSION}.${random}.${wrongKey}`],
      ['a truncated token', `bm_refresh=${genuine.slice(0, -1)}`],
    ];
  };

  it('answers every forgery with 401, issuing and changing nothing', async () => {
    const spies = watchDatabase();
    const { app, auth } = buildTestApp();

    for (const [label, cookie] of forgeries(auth.refreshTokens.issue(SESSION).token)) {
      const response = await authClient(app).refresh(cookie);

      expect(response.status, label).toBe(401);
      expect(errorOf(response).code, label).toBe('UNAUTHENTICATED');
      expect(setCookies(response), label).toStrictEqual([]);
      expect(response.body, label).not.toHaveProperty('data');
    }
    untouched(spies);
  });

  it('answers logout with a forged or missing cookie, clearing it and writing nothing', async () => {
    const spies = watchDatabase();
    const { app, auth } = buildTestApp();

    for (const [label, cookie] of forgeries(auth.refreshTokens.issue(SESSION).token)) {
      const response = await authClient(app).logout(cookie);

      expect(response.status, label).toBe(200);
      expect(response.body, label).toStrictEqual({ success: true, data: {} });
      expect(setCookies(response), label).toStrictEqual([CLEARED]);
      expect(response.headers['cache-control'], label).toBe('no-store');
    }
    untouched(spies);
  });
});

describe('T-SEC-03 and T-SEC-04 access tokens at a protected route', () => {
  const env = authTestEnv();
  const clock = createClock();

  async function setup() {
    const { auth } = await buildTestAuth({ env, now: clock.now });
    const { app } = buildTestApp({}, { auth, additionalRoutes: FIXTURE_ROUTES });
    return { auth, client: authClient(app), app };
  }

  const claims = (changes: { secret?: string; issuer?: string; audience?: string } = {}) =>
    new SignJWT({ sid: SESSION })
      .setProtectedHeader({ alg: 'HS256' })
      .setSubject(EMPLOYEE)
      .setIssuer(changes.issuer ?? 'bankmanager-api')
      .setAudience(changes.audience ?? 'bankmanager-client')
      .setIssuedAt()
      .setExpirationTime('5 minutes')
      .setJti('synthetic')
      .sign(Buffer.from(changes.secret ?? env['JWT_ACCESS_SECRET'] ?? ''));

  const unsigned = async () => {
    const [, payload = ''] = (await claims()).split('.');
    return `${Buffer.from('{"alg":"none"}').toString('base64url')}.${payload}.`;
  };

  it.each<[string, () => Promise<string>]>([
    ['alg none', unsigned],
    ['an unsigned token with a signature', async () => `${await unsigned()}c2ln`],
    ['a wrong secret', () => claims({ secret: 'w'.repeat(43) })],
    ['the refresh secret', () => claims({ secret: env['REFRESH_TOKEN_HMAC_SECRET'] ?? '' })],
    ['a wrong issuer', () => claims({ issuer: 'someone-else' })],
    ['a wrong audience', () => claims({ audience: 'someone-else' })],
    ['an altered signature', async () => `${await claims()}x`],
    ['text that is no token', () => Promise.resolve('not-a-token')],
  ])('refuses %s as UNAUTHENTICATED', async (_label, token) => {
    const spies = watchDatabase();
    const { client } = await setup();

    const response = await client.get('/fixture/signed-in', await token());

    expect(response.status).toBe(401);
    expect(errorOf(response).code).toBe('UNAUTHENTICATED');
    expect(response.headers['cache-control']).toBe('no-store');
    untouched(spies);
  });

  it.each(['Basic dXNlcjpwYXNz', 'Bearer', 'Bearer two words', ''])(
    'refuses the authorization header "%s"',
    async (header) => {
      const { app } = await setup();
      const response = await request(app)
        .get('/api/v1/fixture/signed-in')
        .set('Authorization', header);

      expect(errorOf(response).code).toBe('UNAUTHENTICATED');
    },
  );

  it('reports an expired token as TOKEN_EXPIRED, at the second it expires', async () => {
    const spies = watchDatabase();
    const { auth, client } = await setup();
    const { token, expiresInSeconds } = await auth.accessTokens.issue({
      employeeId: EMPLOYEE,
      sessionId: SESSION,
    });
    expect(expiresInSeconds).toBe(900);
    clock.advance(900_000);

    const response = await client.get('/fixture/signed-in', token);

    expect(response.status).toBe(401);
    expect(errorOf(response).code).toBe('TOKEN_EXPIRED');
    untouched(spies);
    clock.reset();
  });
});
