/**
 * API-04 to 08 where no database is needed: refusals that are decided before it is
 * read. No connection exists, so a read would fail with a 500.
 */
import request from 'supertest';
import { describe, expect, it, vi } from 'vitest';
import { DEFAULT_RATE_LIMITS, type RateLimitSettings } from '../middlewares/rate-limit.js';
import { EmployeeModel } from '../modules/employees/employee.model.js';
import { SessionModel } from '../modules/auth/session.model.js';
import { buildTestAuth } from './support/auth-app.js';
import { errorOf, setCookies } from './support/auth-requests.js';
import { buildTestApp, TEST_ORIGIN } from './test-app.js';

const BASE = '/api/v1/auth';
const PUBLIC_POSTS = ['forgot-password', 'reset-password'] as const;
const NEW_ROUTES = [
  ['get', 'me'],
  ['patch', 'me'],
  ['post', 'forgot-password'],
  ['post', 'reset-password'],
  ['post', 'change-password'],
] as const;

function watchDatabase() {
  return [
    vi.spyOn(EmployeeModel, 'findOne'),
    vi.spyOn(EmployeeModel, 'findById'),
    vi.spyOn(EmployeeModel, 'updateOne'),
    vi.spyOn(SessionModel, 'findById'),
  ];
}
/** A POST as the client application sends it: from the client's origin. */
const postFrom = (app: Parameters<typeof request>[0], path: string) =>
  request(app).post(path).set('Origin', TEST_ORIGIN);

const untouched = (spies: ReturnType<typeof watchDatabase>) => {
  for (const spy of spies) expect(spy).not.toHaveBeenCalled();
};

async function limitedApp(limits: Partial<RateLimitSettings>) {
  const { auth } = await buildTestAuth({ rateLimits: { ...DEFAULT_RATE_LIMITS, ...limits } });
  return buildTestApp({}, { auth }).app;
}

describe('T-SEC-13 and T-SEC-14 strict input on the public recovery routes', () => {
  const valid = {
    'forgot-password': { email: 'someone@example.test' },
    'reset-password': { token: 'a'.repeat(43), newPassword: 'do-not-echo words' },
  };

  const cases: readonly [string, (typeof PUBLIC_POSTS)[number], unknown][] = [
    ['no body', 'forgot-password', undefined],
    ['an empty object', 'forgot-password', {}],
    ['an array', 'forgot-password', [valid['forgot-password']]],
    ['an email operator', 'forgot-password', { email: { $ne: null } }],
    ['an email list', 'forgot-password', { email: ['a@example.test'] }],
    ['a pattern for an email', 'forgot-password', { email: '.*' }],
    ['an extra field', 'forgot-password', { email: 'a@example.test', employeeId: 'do-not-echo' }],
    ['no body', 'reset-password', undefined],
    ['no token', 'reset-password', { newPassword: 'do-not-echo words' }],
    ['an empty token', 'reset-password', { ...valid['reset-password'], token: '' }],
    ['a huge token', 'reset-password', { ...valid['reset-password'], token: 'a'.repeat(257) }],
    ['a token operator', 'reset-password', { ...valid['reset-password'], token: { $ne: '' } }],
    ['no password', 'reset-password', { token: 'a'.repeat(43) }],
    ['a password operator', 'reset-password', { token: 'a', newPassword: { $gt: '' } }],
    ['a chosen purpose', 'reset-password', { ...valid['reset-password'], purpose: 'activation' }],
    ['an email', 'reset-password', { ...valid['reset-password'], email: 'a@example.test' }],
    ['a status', 'reset-password', { ...valid['reset-password'], status: 'active' }],
  ];

  it.each(cases)('refuses %s on %s without echoing it', async (_label, path, body) => {
    const spies = watchDatabase();
    const { app, logLines, auth } = buildTestApp();
    const call = postFrom(app, `${BASE}/${path}`);

    const response = await (body === undefined ? call : call.send(body as object));

    expect(response.status).toBe(400);
    expect(errorOf(response).code).toBe('VALIDATION_ERROR');
    expect(response.text + logLines.join('\n')).not.toMatch(/do-not-echo|aaaaaaaa/);
    await auth.tasks.settle(1_000);
    untouched(spies);
  });

  it.each(PUBLIC_POSTS)('refuses a query parameter on %s', async (path) => {
    const { app } = buildTestApp();
    const response = await postFrom(app, `${BASE}/${path}?token=do-not-echo`).send(valid[path]);

    expect(errorOf(response).code).toBe('VALIDATION_ERROR');
    expect(response.text).not.toContain('do-not-echo');
  });
});

describe('self-service routes need a token', () => {
  it.each([
    ['get', 'me'],
    ['patch', 'me'],
    ['post', 'change-password'],
  ] as const)('%s %s', async (method, path) => {
    const spies = watchDatabase();
    const response = await request(buildTestApp().app)[method](`${BASE}/${path}`);

    expect(response.status).toBe(401);
    expect(errorOf(response).code).toBe('UNAUTHENTICATED');
    expect(response.headers['cache-control']).toBe('no-store');
    expect(setCookies(response)).toStrictEqual([]);
    untouched(spies);
  });
});

describe('T-API-01 the body limit on the new routes', () => {
  /** A JSON object of exactly `bytes` bytes. */
  const sized = (bytes: number) => `{"x":"${'a'.repeat(bytes - 8)}"}`;

  it.each(NEW_ROUTES)('parses 102,400 bytes and refuses one more: %s %s', async (method, path) => {
    const { app, logLines } = buildTestApp();
    const send = (bytes: number) =>
      request(app)
        [method](`${BASE}/${path}`)
        .set('Origin', TEST_ORIGIN)
        .set('Content-Type', 'application/json')
        // A GET with a body is unusual but is limited like any other.
        .send(sized(bytes));

    const atLimit = await send(102_400);
    const above = await send(102_401);

    // Parsed: refused only later, by validation or authentication.
    expect([400, 401]).toContain(atLimit.status);
    expect(errorOf(atLimit).code).not.toBe('MALFORMED_REQUEST');
    expect(above.status).toBe(413);
    expect(errorOf(above).code).toBe('PAYLOAD_TOO_LARGE');
    expect(above.text + logLines.join('\n')).not.toContain('aaaaaaaa');
  });

  it.each(NEW_ROUTES)(
    'refuses other content types and compression: %s %s',
    async (method, path) => {
      const app = buildTestApp().app;
      const send = () => request(app)[method](`${BASE}/${path}`).set('Origin', TEST_ORIGIN);

      const textual = await send().set('Content-Type', 'text/plain').send('a=1');
      const compressed = await send()
        .set('Content-Type', 'application/json')
        .set('Content-Encoding', 'gzip')
        .send('{}');

      for (const response of [textual, compressed]) {
        expect(response.status).toBe(400);
        expect(errorOf(response).code).toBe('MALFORMED_REQUEST');
      }
    },
  );
});

describe('T-API-02 unmatched methods on the new routes', () => {
  it.each([
    ['post', 'me'],
    ['put', 'me'],
    ['delete', 'me'],
    ['get', 'forgot-password'],
    ['get', 'reset-password'],
    ['get', 'change-password'],
    ['patch', 'change-password'],
  ] as const)('answers %s %s with ROUTE_NOT_FOUND', async (method, path) => {
    const response = await request(buildTestApp().app)[method](`${BASE}/${path}`);

    expect(response.status).toBe(404);
    expect(errorOf(response)).toStrictEqual({
      code: 'ROUTE_NOT_FOUND',
      message: errorOf(response).message,
      requestId: response.headers['x-request-id'],
    });
  });
});

describe('T-SEC-21 address limits of the recovery routes', () => {
  async function statuses(count: number, send: () => PromiseLike<{ status: number }>) {
    const result: number[] = [];
    for (let index = 0; index < count; index += 1) result.push((await send()).status);
    return result;
  }

  it.each([
    ['forgot-password', DEFAULT_RATE_LIMITS.forgotPasswordPerIp],
    ['reset-password', DEFAULT_RATE_LIMITS.resetPasswordPerIp],
  ])('allows the approved number on %s from one address: %d', async (path, limit) => {
    const app = buildTestApp().app;

    // Refused by validation, so no database is needed; every attempt counts.
    const result = await statuses(limit + 1, () => postFrom(app, `${BASE}/${path}`).send({}));

    expect(result).toStrictEqual([...Array<number>(limit).fill(400), 429]);
  });

  it.each([
    ['forgot-password', { forgotPasswordPerIp: 2 }],
    ['reset-password', { resetPasswordPerIp: 2 }],
  ])('counts refused bodies on %s before reading them (D1)', async (path, limits) => {
    const app = await limitedApp(limits);
    const send = () => postFrom(app, `${BASE}/${path}`).set('Content-Type', 'text/plain').send('x');

    await expect(statuses(3, send)).resolves.toStrictEqual([400, 400, 429]);
  });

  it('keeps each recovery route on its own budget, apart from "other"', async () => {
    const app = await limitedApp({ forgotPasswordPerIp: 1, resetPasswordPerIp: 1, otherPerIp: 1 });
    await request(app).get('/missing');
    await postFrom(app, `${BASE}/forgot-password`).send({});

    expect((await postFrom(app, `${BASE}/reset-password`).send({})).status).toBe(400);
    expect((await postFrom(app, `${BASE}/forgot-password`).send({})).status).toBe(429);
    expect((await postFrom(app, '/API/V1/AUTH/RESET-PASSWORD/').send({})).status).toBe(429);
  });
});
