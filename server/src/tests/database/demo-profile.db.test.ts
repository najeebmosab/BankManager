/**
 * The hosted-demo profile on the real replica set: persona sign-in over the real HTTP
 * stack, the deny list, authorization that stays in force, ledger consistency of the
 * demo dataset, and the reset. Everything happens on the disposable test database.
 */
import { randomBytes, randomUUID } from 'node:crypto';
import { once } from 'node:events';
import type { Server } from 'node:http';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createApp } from '../../app.js';
import { parseAuthEnv } from '../../config/auth-env.js';
import { parseEnv } from '../../config/env.js';
import {
  assertDemoTarget,
  DemoTargetError,
  emptyDemoCollections,
  seedOrRebuildDemoDatabase,
  seedDemoDatabase,
} from '../../demo/bootstrap.js';
import { DEMO_PERSONAS } from '../../demo/personas.js';
import { DEFAULT_RATE_LIMITS } from '../../middlewares/rate-limit.js';
import { createAuthDependencies } from '../../modules/auth/dependencies.js';
import { disabledMailSender } from '../../modules/auth/mail.js';
import { createLogger } from '../../shared/logger.js';
import { createClock } from '../support/auth-app.js';
import { rawCollection, useTestDatabase } from './support/harness.js';

const ORIGIN = 'https://bankmanager-demo.example.test';
const database = useTestDatabase({ defaultUser: 'owner' });
const SECURE = { 'X-Forwarded-Proto': 'https' } as const;
const CSRF = { Origin: ORIGIN, 'X-BankManager-CSRF': '1', ...SECURE } as const;

let server: Server;
const lines: string[] = [];

function demoEnv() {
  return {
    APP_BASE_URL: ORIGIN,
    JWT_ACCESS_SECRET: randomBytes(32).toString('base64url'),
    REFRESH_TOKEN_HMAC_SECRET: randomBytes(32).toString('base64url'),
    JWT_ISSUER: 'bankmanager-demo-test',
    JWT_AUDIENCE: 'bankmanager-demo-test-client',
    PASSWORD_BLOCKLIST_MODE: 'rules-only',
    MAIL_TRANSPORT: 'disabled',
  };
}

const logger = createLogger('silent', (line) => lines.push(line));
const clock = createClock();

async function startDemoApp(
  profile: 'demo' | 'standard',
  limits?: { readonly demoEntryPerIp?: number },
) {
  const config = parseEnv(
    profile === 'demo'
      ? {
          NODE_ENV: 'production',
          DEPLOYMENT_PROFILE: 'demo',
          HOST: '0.0.0.0',
          CLIENT_ORIGIN: ORIGIN,
        }
      : { NODE_ENV: 'test', CLIENT_ORIGIN: 'http://localhost:5173' },
  );
  const auth = await createAuthDependencies(
    profile === 'demo'
      ? parseAuthEnv(demoEnv(), 'production', 'demo')
      : parseAuthEnv(
          {
            ...demoEnv(),
            APP_BASE_URL: 'http://localhost:5173',
            MAIL_TRANSPORT: 'file',
            MAIL_OUTBOX_DIR: '.local/mail-outbox/unit-tests',
            BCRYPT_COST: '4',
          },
          'test',
        ),
    {
      mail: disabledMailSender,
      now: clock.now,
      rateLimits: {
        ...DEFAULT_RATE_LIMITS,
        authenticatedPerEmployee: 10_000,
        otherPerIp: 10_000,
        loginPerIp: 10_000,
        demoEntryPerIp: limits?.demoEntryPerIp ?? 10_000,
        loginPerIpAndEmail: 10_000,
      },
    },
  );
  const listening = createApp(config, logger, { auth }).listen(0, '127.0.0.1');
  await once(listening, 'listening');
  return { auth, listening };
}

const api = (path: string) => `/api/v1${path}`;

async function enter(persona: string) {
  const response = await request(server).post(api('/demo/session')).set(CSRF).send({ persona });
  expect(response.status).toBe(200);
  const body = response.body as { data: { accessToken: string; user: { permissions?: string[] } } };
  return { token: body.data.accessToken, response, user: body.data.user };
}
const bearer = (token: string) => ({ Authorization: `Bearer ${token}`, ...CSRF });

let standard: Awaited<ReturnType<typeof startDemoApp>>;

beforeAll(async () => {
  const demo = await startDemoApp('demo');
  server = demo.listening;
  await seedDemoDatabase(demo.auth, logger);
  standard = await startDemoApp('standard');
}, 180_000);

afterAll(() => {
  for (const s of [server, standard.listening]) {
    s.closeAllConnections();
    s.close();
  }
});

describe('demo entry', () => {
  it('lists the personas and refuses plain http', async () => {
    const response = await request(server).get(api('/demo/config')).set(SECURE);
    expect(response.status).toBe(200);
    expect((response.body as { data: { personas: unknown[] } }).data.personas).toHaveLength(
      DEMO_PERSONAS.length,
    );
    const insecure = await request(server).get(api('/demo/config'));
    expect(insecure.status).toBe(308);
    expect(insecure.headers['location']).toBe(`${ORIGIN}${api('/demo/config')}`);
    const post = await request(server).post(api('/demo/session')).send({ persona: 'teller' });
    expect(post.status).toBe(403);
  });

  it('signs a persona in with secure cookies and never exposes credentials', async () => {
    const { response } = await enter('teller');
    const cookie = (response.headers['set-cookie'] as unknown as string[]).join(';');
    expect(cookie).toMatch(/HttpOnly/i);
    expect(cookie).toMatch(/Secure/i);
    const text = JSON.stringify(response.body);
    expect(text).not.toMatch(/passwordHash|\$2[aby]\$/);
  });

  it('ends a persona session two hours after it began, however often it is refreshed', async () => {
    const { response } = await enter('auditor');
    const cookies = (response.headers['set-cookie'] as unknown as string[]).map(
      (line) => line.split(';')[0] ?? '',
    );
    const stored = await rawCollection(database.owner(), 'sessions')
      .find({})
      .sort({ _id: -1 })
      .limit(1)
      .next();
    const lifetime =
      (stored?.['expiresAt'] as Date).getTime() - (stored?.['createdAt'] as Date).getTime();
    expect(lifetime).toBeLessThanOrEqual(2 * 60 * 60 * 1000);
    const refresh = () =>
      request(server).post(api('/auth/refresh')).set(CSRF).set('Cookie', cookies.join('; '));
    expect((await refresh()).status).toBe(200);
    clock.advance(2 * 60 * 60 * 1000 + 60_000);
    try {
      expect((await refresh()).status).toBe(401);
    } finally {
      clock.reset();
    }
  });

  it('counts every persona entry against the address limit, successful or not', async () => {
    const limited = await startDemoApp('demo', { demoEntryPerIp: 3 });
    try {
      const entry = () =>
        request(limited.listening).post(api('/demo/session')).set(CSRF).send({ persona: 'teller' });
      for (let i = 0; i < 3; i += 1) expect((await entry()).status).toBe(200);
      const refused = await entry();
      expect(refused.status).toBe(429);
      expect((refused.body as { error: { code: string } }).error.code).toBe('RATE_LIMITED');
    } finally {
      limited.listening.closeAllConnections();
      limited.listening.close();
    }
  });

  it('refuses restricted changes whatever the letter case of the path', async () => {
    const { token } = await enter('administrator');
    for (const [method, path] of [
      ['patch', '/Settings'],
      ['post', '/EMPLOYEES'],
      ['delete', '/Roles/000000000000000000000001'],
      ['patch', '/Auth/Me'],
    ] as const) {
      const response = await request(server)[method](api(path)).set(bearer(token)).send({});
      expect(response.status, `${method} ${path}`).toBe(403);
      expect((response.body as { error: { code: string } }).error.code).toBe('DEMO_RESTRICTED');
    }
  });

  it('requires the client origin and the CSRF header', async () => {
    const noHeader = await request(server)
      .post(api('/demo/session'))
      .set(SECURE)
      .set('Origin', ORIGIN)
      .send({ persona: 'teller' });
    expect(noHeader.status).toBe(403);
    const wrongOrigin = await request(server)
      .post(api('/demo/session'))
      .set({ ...CSRF, Origin: 'https://evil.example.test' })
      .send({ persona: 'teller' });
    expect(wrongOrigin.status).toBe(403);
  });

  it('rejects unknown personas and extra fields', async () => {
    for (const body of [{ persona: 'root' }, { persona: 'teller', email: 'x@y.test' }, {}]) {
      const response = await request(server).post(api('/demo/session')).set(CSRF).send(body);
      expect(response.status).toBe(400);
    }
  });

  it('grants each persona exactly its role permissions', async () => {
    const auditor = await enter('auditor');
    const teller = await enter('teller');
    const ok = await request(server).get(api('/customers')).set(bearer(auditor.token));
    expect(ok.status).toBe(200);
    const denied = await request(server)
      .post(api('/customers'))
      .set(bearer(auditor.token))
      .send({});
    expect(denied.status).toBe(403);
    expect((denied.body as { error: { code: string } }).error.code).toBe('FORBIDDEN');
    const tellerEmployees = await request(server).get(api('/employees')).set(bearer(teller.token));
    expect(tellerEmployees.status).toBe(403);
  });
});

describe('demo restrictions', () => {
  it('refuses every credential flow, even with a valid persona email', async () => {
    const persona = DEMO_PERSONAS[0];
    for (const [path, body] of [
      ['/auth/login', { email: persona?.email, password: 'x', rememberMe: false }],
      ['/auth/forgot-password', { email: persona?.email }],
      ['/auth/reset-password', { token: 'x', newPassword: 'y' }],
    ] as const) {
      const response = await request(server).post(api(path)).set(CSRF).send(body);
      expect(response.status, path).toBe(403);
      expect((response.body as { error: { code: string } }).error.code).toBe('DEMO_RESTRICTED');
    }
    const admin = await enter('administrator');
    const change = await request(server)
      .post(api('/auth/change-password'))
      .set(bearer(admin.token))
      .send({});
    expect(change.status).toBe(403);
    const profile = await request(server).patch(api('/auth/me')).set(bearer(admin.token)).send({});
    expect(profile.status).toBe(403);
  });

  it('lets the administrator read but never change employees, roles, or settings', async () => {
    const admin = await enter('administrator');
    for (const path of ['/employees', '/roles', '/settings']) {
      expect((await request(server).get(api(path)).set(bearer(admin.token))).status, path).toBe(
        200,
      );
    }
    for (const [method, path] of [
      ['post', '/employees'],
      ['post', '/roles'],
      ['patch', '/settings'],
      ['put', '/settings'],
    ] as const) {
      const response = await request(server)[method](api(path)).set(bearer(admin.token)).send({});
      expect(response.status, `${method} ${path}`).toBe(403);
      expect((response.body as { error: { code: string } }).error.code).toBe('DEMO_RESTRICTED');
    }
  });

  it('does not exist outside the demo profile', async () => {
    const response = await request(standard.listening)
      .post(api('/demo/session'))
      .set({ Origin: 'http://localhost:5173', 'X-BankManager-CSRF': '1' })
      .send({ persona: 'teller' });
    expect(response.status).toBe(404);
    await expect(
      standard.auth.config.deploymentProfile === 'demo'
        ? Promise.resolve()
        : Promise.reject(new Error('standard')),
    ).rejects.toThrow('standard');
  });
});

describe('demo money and dataset', () => {
  it('moves money through the real ledger and replays an identical request', async () => {
    const teller = await enter('teller');
    // An account of an active customer: the first synthetic customer of the seed.
    const owner = database.owner();
    const customer = await rawCollection(owner, 'customers').findOne({ nationalId: '990000001' });
    const account = await rawCollection(owner, 'accounts').findOne({
      customerId: customer?.['_id'],
      status: 'active',
    });
    const first = { id: String(account?.['_id']) };
    expect(account).not.toBeNull();
    const key = randomUUID();
    const body = {
      destinationAccountId: first.id,
      amountMinor: 1234,
      description: 'Demo test deposit',
    };
    const registered = await request(server)
      .post(api('/transactions/operations'))
      .set({ ...bearer(teller.token), 'Idempotency-Key': key })
      .send({ operation: 'deposit', ...body });
    expect(registered.status, JSON.stringify(registered.body)).toBeLessThan(300);
    const one = await request(server)
      .post(api('/transactions/deposit'))
      .set({ ...bearer(teller.token), 'Idempotency-Key': key })
      .send(body);
    const two = await request(server)
      .post(api('/transactions/deposit'))
      .set({ ...bearer(teller.token), 'Idempotency-Key': key })
      .send(body);
    expect([one.status, two.status], JSON.stringify([one.body, two.body])).toStrictEqual([
      201, 201,
    ]);
    expect(two.headers['idempotent-replayed']).toBe('true');
  });

  it('has a ledger that explains every balance, with all statuses present', async () => {
    const owner = database.owner();
    const accounts = await rawCollection(owner, 'accounts').find({}).toArray();
    const transactions = await rawCollection(owner, 'transactions').find({}).toArray();
    const delta = new Map<string, bigint>();
    const add = (id: unknown, amount: bigint) =>
      delta.set(String(id), (delta.get(String(id)) ?? 0n) + amount);
    for (const tx of transactions) {
      const amount = BigInt(tx['amountMinor'] as bigint | number);
      if (tx['destinationAccountId']) add(tx['destinationAccountId'], amount);
      if (tx['sourceAccountId']) add(tx['sourceAccountId'], -amount);
    }
    for (const account of accounts) {
      expect(
        BigInt(account['balanceMinor'] as bigint | number),
        String(account['accountNumber']),
      ).toBe(delta.get(String(account['_id'])) ?? 0n);
    }
    const statuses = new Set(accounts.map((account) => account['status'] as string));
    expect(statuses).toStrictEqual(new Set(['active', 'frozen', 'closed']));
    const customerStatuses = new Set(
      (await rawCollection(owner, 'customers').find({}).toArray()).map(
        (c) => c['status'] as string,
      ),
    );
    expect(customerStatuses).toStrictEqual(new Set(['active', 'suspended', 'inactive']));
    expect(transactions.length).toBeGreaterThan(40);
  });

  it('spreads its history over many days without breaking the ledger', async () => {
    const owner = database.owner();
    const transactions = await rawCollection(owner, 'transactions')
      .find({})
      .sort({ createdAt: 1, _id: 1 })
      .toArray();
    const accounts = new Map(
      (await rawCollection(owner, 'accounts').find({}).toArray()).map((a) => [String(a['_id']), a]),
    );
    const customers = new Map(
      (await rawCollection(owner, 'customers').find({}).toArray()).map((c) => [
        String(c['_id']),
        c,
      ]),
    );
    const day = (value: unknown) => (value as Date).toISOString().slice(0, 10);
    // At least two weeks of distinct activity days, none in the future.
    expect(new Set(transactions.map((tx) => day(tx['createdAt']))).size).toBeGreaterThanOrEqual(14);
    const newest = transactions.at(-1)?.['createdAt'] as Date;
    expect(newest.getTime()).toBeLessThanOrEqual(Date.now());
    // A record never predates the things it depends on, and each account's balance chain
    // follows the order of its own transactions.
    const running = new Map<string, bigint>();
    for (const tx of transactions) {
      for (const snapshot of tx['balanceSnapshots'] as {
        accountId: unknown;
        beforeMinor: bigint | number;
        afterMinor: bigint | number;
      }[]) {
        const id = String(snapshot.accountId);
        const account = accounts.get(id);
        expect(account, id).toBeDefined();
        expect((tx['createdAt'] as Date).getTime()).toBeGreaterThanOrEqual(
          (account?.['createdAt'] as Date).getTime(),
        );
        const customer = customers.get(String(account?.['customerId']));
        expect((account?.['createdAt'] as Date).getTime()).toBeGreaterThanOrEqual(
          (customer?.['createdAt'] as Date).getTime(),
        );
        expect(BigInt(snapshot.beforeMinor), id).toBe(running.get(id) ?? 0n);
        running.set(id, BigInt(snapshot.afterMinor));
      }
    }
    // Employees are never back-dated: the maintenance timer measures the seed's age by them.
    const firstEmployee = await rawCollection(owner, 'employees')
      .find({})
      .sort({ createdAt: 1 })
      .limit(1)
      .next();
    expect(Date.now() - (firstEmployee?.['createdAt'] as Date).getTime()).toBeLessThan(60 * 60_000);
  });

  // The ledger is back-dated, sessions are not: the TTL monitor would delete a session that
  // is born expired, in the middle of a seed on a slower (hosted) database.
  it('never gives the seed a session that is already expired', async () => {
    const seeding = await rawCollection(database.owner(), 'sessions')
      .find({ revokedReason: 'logout' })
      .toArray();
    expect(seeding.length).toBeGreaterThanOrEqual(2);
    for (const session of seeding) {
      expect((session['expiresAt'] as Date).getTime()).toBeGreaterThan(Date.now());
    }
  });

  it('is repeatable: a second seed adds nothing', async () => {
    const owner = database.owner();
    const before =
      (await rawCollection(owner, 'transactions').countDocuments({})) +
      (await rawCollection(owner, 'customers').countDocuments({}));
    const demo = { auth: await startDemoApp('demo') };
    try {
      await seedDemoDatabase(demo.auth.auth, logger);
    } finally {
      demo.auth.listening.closeAllConnections();
      demo.auth.listening.close();
    }
    const after =
      (await rawCollection(owner, 'transactions').countDocuments({})) +
      (await rawCollection(owner, 'customers').countDocuments({}));
    expect(after).toBe(before);
  }, 180_000);
});

describe('demo reset safeguards', () => {
  it('refuses any target that is not a hosted *_demo database', () => {
    const connection = { db: { databaseName: 'bankmanager_demo' } } as never;
    const good = { database: 'bankmanager_demo', srv: true } as const;
    expect(() => {
      assertDemoTarget(good, connection);
    }).not.toThrow();
    for (const bad of [
      { database: 'bankmanager_demo' },
      { database: 'bankmanager_dev', srv: true as const },
      { database: 'bankmanager_test', srv: true as const },
      { database: 'bankmanager', srv: true as const },
    ]) {
      expect(() => {
        assertDemoTarget(bad, connection);
      }).toThrow(DemoTargetError);
    }
    expect(() => {
      assertDemoTarget(good, { db: { databaseName: 'other_demo' } } as never);
    }).toThrow(DemoTargetError);
  });

  // The server seeds at every start, and a free host restarts it often: a visitor's edit
  // of a seeded customer must not stop the demo from starting again.
  it('rebuilds instead of failing to start after a visitor renamed a seeded customer', async () => {
    const customers = rawCollection(database.owner(), 'customers');
    await customers.updateOne({ nationalId: '990000001' }, { $set: { firstName: 'Renamed' } });
    const demo = await startDemoApp('demo');
    try {
      const db = database.owner().db;
      if (db === undefined) throw new Error('no db');
      const summary = await seedOrRebuildDemoDatabase(db, demo.auth, logger);
      expect(summary.customers).toBe(12);
    } finally {
      demo.listening.closeAllConnections();
      demo.listening.close();
    }
    expect((await customers.findOne({ nationalId: '990000001' }))?.['firstName']).toBe('Noa');
  }, 180_000);

  it('empties every application collection and seeds the same dataset again', async () => {
    const owner = database.owner();
    const db = owner.db;
    if (db === undefined) throw new Error('no db');
    await emptyDemoCollections(db);
    for (const name of [
      'customers',
      'accounts',
      'transactions',
      'employees',
      'sessions',
      'auditLogs',
    ]) {
      expect(await rawCollection(owner, name).countDocuments({}), name).toBe(0);
    }
    const demo = await startDemoApp('demo');
    try {
      const summary = await seedDemoDatabase(demo.auth, logger);
      expect(summary.personasCreated).toBe(DEMO_PERSONAS.length);
      expect(summary.customers).toBe(12);
    } finally {
      demo.listening.closeAllConnections();
      demo.listening.close();
    }
  }, 180_000);
});
