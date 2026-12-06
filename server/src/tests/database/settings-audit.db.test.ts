/**
 * Settings and the audit viewer on the real replica set (Stage 10): API-47 to 49,
 * T-DOM-08 (settings read, read-only currency and time zone), T-DOM-09 (filters, read
 * only, atomic writes), T-SEC-26 (redacted entries). All data is synthetic.
 */
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { type AuthApp, authData, startAuthApp } from './support/auth.js';
import { financialTools, type Teller } from './support/financial.js';
import { auditDocument, newId, settingsDocument } from './support/fixtures.js';
import { useTestDatabase } from './support/harness.js';

const data = authData(useTestDatabase());
let app: AuthApp;
const tools = financialTools(data, () => app);

beforeAll(async () => {
  app = await startAuthApp();
});
afterAll(() => {
  app.close();
});

type Method = 'get' | 'patch' | 'post' | 'delete' | 'put';
const call = (method: Method, path: string, token: string, body?: object) => {
  const pending = request(app.server)
    [method](`/api/v1${path}`)
    .set('Authorization', `Bearer ${token}`);
  return body === undefined ? pending : pending.send(body);
};
interface Reference {
  id: string;
  employeeNumber: string;
  firstName: string;
  lastName: string;
}
interface SettingsData {
  bankName: string;
  currency: string;
  timezone: string;
  updatedBy?: Reference | null;
  updatedAt?: string;
}
interface AuditItem {
  id: string;
  employee: Reference | null;
  action: string;
  entityType: string;
  entityId: string | null;
  changes: Record<string, unknown> | null;
  requestId: string;
  createdAt: string;
}
interface AuditPage {
  data: AuditItem[];
  pagination: { page: number; pageSize: number; totalItems: number; totalPages: number };
}
const settingsOf = (response: { body: unknown }) => (response.body as { data: SettingsData }).data;
const auditPage = (response: { body: unknown }) => response.body as AuditPage;

describe('T-DOM-08 settings (API-48, API-49)', () => {
  let reader: Teller;
  let manager: Teller;

  beforeEach(async () => {
    await data.reset();
    await data.raw('settings').insertOne(settingsDocument({ bankName: 'Synthetic Bank' }));
    reader = await tools.teller(['customers.view']);
    manager = await tools.teller(['settings.manage']);
  });

  it('shows every employee the display fields only, and a manager the update metadata', async () => {
    const plain = await call('get', '/settings', reader.token);
    expect(plain.status).toBe(200);
    expect(settingsOf(plain)).toStrictEqual({
      bankName: 'Synthetic Bank',
      currency: 'ILS',
      timezone: 'Asia/Jerusalem',
    });
    const managed = await call('get', '/settings', manager.token);
    expect(Object.keys(settingsOf(managed)).sort()).toStrictEqual(
      ['bankName', 'currency', 'timezone', 'updatedAt', 'updatedBy'].sort(),
    );
    expect(settingsOf(managed).updatedBy).toBeNull();
  });

  it('refuses a read without authentication', async () => {
    expect((await request(app.server).get('/api/v1/settings')).status).toBe(401);
  });

  it('refuses an update without settings.manage and changes nothing', async () => {
    const response = await call('patch', '/settings', reader.token, { bankName: 'Other' });
    expect(response.status).toBe(403);
    expect((await data.raw('settings').findOne({}))?.['bankName']).toBe('Synthetic Bank');
    expect(await data.audits('settings.updated')).toHaveLength(0);
  });

  it.each([
    ['currency', { bankName: 'Other', currency: 'USD' }],
    ['timezone', { bankName: 'Other', timezone: 'UTC' }],
    ['an identifier', { bankName: 'Other', _id: 'x' }],
    ['updatedBy', { bankName: 'Other', updatedBy: 'x' }],
    ['no field', {}],
    ['only a currency', { currency: 'ILS' }],
    ['a short name', { bankName: 'A' }],
    ['a long name', { bankName: 'B'.repeat(101) }],
    ['a blank name', { bankName: '   ' }],
    ['a multi-line name', { bankName: 'Line\nBreak' }],
    ['a non-text name', { bankName: 42 }],
    ['an operator', { bankName: { $ne: 'x' } }],
  ])('answers 400 for %s', async (_label, payload) => {
    const response = await call('patch', '/settings', manager.token, payload);
    expect(response.status).toBe(400);
    expect((await data.raw('settings').findOne({}))?.['bankName']).toBe('Synthetic Bank');
    expect(await data.audits('settings.updated')).toHaveLength(0);
  });

  it('changes the bank name, records who and what, and audits it atomically', async () => {
    const response = await call('patch', '/settings', manager.token, { bankName: '  New Bank  ' });
    expect(response.status).toBe(200);
    expect(settingsOf(response).bankName).toBe('New Bank');
    expect(settingsOf(response).updatedBy?.id).toBe(manager.employeeId.toHexString());
    expect(settingsOf(response).updatedBy).not.toHaveProperty('email');
    const stored = await data.raw('settings').findOne({});
    expect(stored?.['bankName']).toBe('New Bank');
    expect(stored?.['currency']).toBe('ILS');
    expect(stored?.['timezone']).toBe('Asia/Jerusalem');
    const audits = await data.audits('settings.updated');
    expect(audits).toHaveLength(1);
    expect(audits[0]).toMatchObject({
      employeeId: manager.employeeId,
      entityType: 'settings',
      entityId: null,
      changes: { bankName: { from: 'Synthetic Bank', to: 'New Bank' } },
    });
    // Every employee now reads the new name.
    expect(settingsOf(await call('get', '/settings', reader.token)).bankName).toBe('New Bank');
  });

  it('treats the stored name as a no-op: no write, no audit entry, same answer', async () => {
    const before = await data.raw('settings').findOne({});
    const response = await call('patch', '/settings', manager.token, {
      bankName: 'Synthetic Bank',
    });
    expect(response.status).toBe(200);
    expect(await data.raw('settings').findOne({})).toStrictEqual(before);
    expect(await data.audits('settings.updated')).toHaveLength(0);
  });

  it('serializes concurrent updates: both succeed, each is audited, the last write stands', async () => {
    const other = await tools.teller(['settings.manage']);
    const results = await Promise.all([
      call('patch', '/settings', manager.token, { bankName: 'First Bank' }),
      call('patch', '/settings', other.token, { bankName: 'Second Bank' }),
    ]);
    const statuses = results.map((result) => result.status).sort();
    // A transaction conflict may surface as 409; never as a partial change.
    for (const status of statuses) expect([200, 409]).toContain(status);
    const audits = await data.audits('settings.updated');
    const succeeded = results.filter((result) => result.status === 200).length;
    expect(audits).toHaveLength(succeeded);
    const stored: unknown = (await data.raw('settings').findOne({}))?.['bankName'];
    expect(['First Bank', 'Second Bank']).toContain(stored);
  });

  it('refuses a stale session even with the permission (revoked session)', async () => {
    await data
      .raw('sessions')
      .updateMany({}, { $set: { revokedAt: new Date(), revokedReason: 'logout' } });
    expect(
      (await call('patch', '/settings', manager.token, { bankName: 'Late Bank' })).status,
    ).toBe(401);
    expect((await data.raw('settings').findOne({}))?.['bankName']).toBe('Synthetic Bank');
  });
});

describe('T-DOM-09 and T-SEC-26 the audit viewer (API-47)', () => {
  let viewer: Teller;
  const actor = newId();
  const customer = newId();

  beforeEach(async () => {
    await data.reset();
    viewer = await tools.teller(['auditLogs.view']);
    await data
      .raw('employees')
      .updateOne({ _id: viewer.employeeId }, { $set: { firstName: 'Vera', lastName: 'Viewer' } });
  });

  async function seed(count: number) {
    const documents = Array.from({ length: count }, (_, index) =>
      auditDocument({
        employeeId: viewer.employeeId,
        entityId: customer,
        createdAt: new Date(Date.UTC(2027, 0, 10, 8, 0, index)),
        requestId: `req-${String(index)}`,
      }),
    );
    await data.raw('auditLogs').insertMany(documents);
    return documents;
  }

  it('needs auditLogs.view and exposes no write route', async () => {
    const other = await tools.teller(['customers.view']);
    expect((await call('get', '/audit-logs', other.token)).status).toBe(403);
    expect((await request(app.server).get('/api/v1/audit-logs')).status).toBe(401);
    for (const method of ['post', 'patch', 'put', 'delete'] as const) {
      for (const path of ['/audit-logs', `/audit-logs/${newId().toHexString()}`]) {
        const response = await call(method, path, viewer.token, {});
        expect([404, 405], `${method} ${path}`).toContain(response.status);
      }
    }
  });

  it('pages newest first with a total order and bounded pages', async () => {
    await seed(25);
    // Signing in the viewer wrote its own entry, so the seeded entries are selected.
    const scope = `entityType=Customer&entityId=${customer.toHexString()}`;
    const first = auditPage(await call('get', `/audit-logs?${scope}&pageSize=10`, viewer.token));
    expect(first.data).toHaveLength(10);
    expect(first.pagination).toMatchObject({
      page: 1,
      pageSize: 10,
      totalItems: 25,
      totalPages: 3,
    });
    const second = auditPage(
      await call('get', `/audit-logs?${scope}&pageSize=10&page=2`, viewer.token),
    );
    const third = auditPage(
      await call('get', `/audit-logs?${scope}&pageSize=10&page=3`, viewer.token),
    );
    const ids = [...first.data, ...second.data, ...third.data].map(
      (entry: { id: string }) => entry.id,
    );
    expect(new Set(ids).size).toBe(25);
    const times = [...first.data, ...second.data, ...third.data].map(
      (e: { createdAt: string }) => e.createdAt,
    );
    expect([...times].sort().reverse()).toStrictEqual(times);
    const ascending = auditPage(
      await call('get', `/audit-logs?${scope}&order=asc&pageSize=100`, viewer.token),
    );
    expect(ascending.data[0]?.requestId).toBe('req-0');
    expect((await call('get', '/audit-logs?pageSize=101', viewer.token)).status).toBe(400);
    expect((await call('get', '/audit-logs?sort=action', viewer.token)).status).toBe(400);
  });

  it('keeps ties stable by the identifier', async () => {
    const instant = new Date('2027-01-10T08:00:00.000Z');
    await data
      .raw('auditLogs')
      .insertMany(
        Array.from({ length: 6 }, () =>
          auditDocument({ employeeId: viewer.employeeId, createdAt: instant }),
        ),
      );
    const scope = 'action=customer.updated';
    const one = auditPage(
      await call('get', `/audit-logs?${scope}&pageSize=3&page=1`, viewer.token),
    ).data;
    const two = auditPage(
      await call('get', `/audit-logs?${scope}&pageSize=3&page=2`, viewer.token),
    ).data;
    const ids = [...one, ...two].map((entry: { id: string }) => entry.id);
    expect(new Set(ids).size).toBe(6);
    expect(ids).toStrictEqual([...ids].sort().reverse());
  });

  it('filters by entity, action, employee, and business dates (Asia/Jerusalem)', async () => {
    await data.raw('auditLogs').insertMany([
      auditDocument({
        employeeId: actor,
        action: 'customer.created',
        entityId: customer,
        createdAt: new Date('2027-01-10T21:59:59.999Z'),
      }),
      auditDocument({
        employeeId: viewer.employeeId,
        action: 'account.opened',
        entityType: 'Account',
        entityId: newId(),
        changes: null,
        createdAt: new Date('2027-01-10T22:00:00.000Z'),
      }),
      auditDocument({
        employeeId: null,
        action: 'auth.login.failed',
        entityType: 'Employee',
        entityId: null,
        changes: null,
        createdAt: new Date('2027-01-11T22:00:00.000Z'),
      }),
    ]);
    const list = async (query: string) =>
      auditPage(await call('get', `/audit-logs?${query}`, viewer.token));
    // 10 January local spans 2027-01-09T22:00Z up to, not including, 2027-01-10T22:00Z.
    expect((await list('from=2027-01-10&to=2027-01-10')).data.map((e) => e.action)).toStrictEqual([
      'customer.created',
    ]);
    expect((await list('from=2027-01-11&to=2027-01-11')).data.map((e) => e.action)).toStrictEqual([
      'account.opened',
    ]);
    expect((await list('from=2027-01-12')).data.map((e) => e.action)).toStrictEqual([
      'auth.login.failed',
    ]);
    expect((await list('action=account.opened')).data).toHaveLength(1);
    expect((await list(`employeeId=${actor.toHexString()}`)).data).toHaveLength(1);
    expect((await list('entityType=Account')).data).toHaveLength(1);
    expect(
      (await list(`entityType=Customer&entityId=${customer.toHexString()}`)).data,
    ).toHaveLength(1);
    // Missing or nullable references stay safe: no employee, an unknown employee.
    const all = (await list('pageSize=100')).data as { employee: unknown; action: string }[];
    expect(all.find((e) => e.action === 'auth.login.failed')?.employee).toBeNull();
    expect(all.find((e) => e.action === 'customer.created')?.employee).toBeNull();
    const known = all.find((e) => e.action === 'account.opened')?.employee;
    expect(known).toStrictEqual({
      id: viewer.employeeId.toHexString(),
      employeeNumber: expect.any(String) as string,
      firstName: 'Vera',
      lastName: 'Viewer',
    });
  });

  it.each([
    ['entityId without entityType', `entityId=${newId().toHexString()}`],
    ['an unknown action', 'action=customer.exploded'],
    ['an unknown entity type', 'entityType=Secret'],
    ['an invalid date', 'from=2027-02-30'],
    ['from after to', 'from=2027-02-02&to=2027-02-01'],
    ['an operator', 'action[$ne]=x'],
    ['an unknown parameter', 'search=x'],
    ['a repeated parameter', 'page=1&page=2'],
    ['an invalid identifier', 'employeeId=zzz'],
  ])('answers 400 for %s', async (_label, query) => {
    expect((await call('get', `/audit-logs?${query}`, viewer.token)).status).toBe(400);
  });

  it('returns stored changes without ever adding secrets, and leaves entries unchanged', async () => {
    const entry = auditDocument({
      employeeId: viewer.employeeId,
      action: 'customer.updated',
      changes: { email: '[REDACTED]', firstName: { from: 'A', to: 'B' } },
    });
    await data.raw('auditLogs').insertOne(entry);
    const before = await data.raw('auditLogs').find().toArray();
    const response = await call('get', '/audit-logs?action=customer.updated', viewer.token);
    expect(response.text).not.toMatch(/passwordHash|token|secret|idempotencyKey/i);
    expect(auditPage(response).data[0]?.changes).toStrictEqual(entry.changes);
    expect(Object.keys(auditPage(response).data[0] ?? {}).sort()).toStrictEqual([
      'action',
      'changes',
      'createdAt',
      'employee',
      'entityId',
      'entityType',
      'id',
      'requestId',
    ]);
    expect(await data.raw('auditLogs').find().toArray()).toStrictEqual(before);
  });

  it('shows the settings entry written by an update, with a null entity', async () => {
    await data.raw('settings').insertOne(settingsDocument());
    const manager = await tools.teller(['settings.manage']);
    expect(
      (await call('patch', '/settings', manager.token, { bankName: 'Audited Bank' })).status,
    ).toBe(200);
    const list = auditPage(await call('get', '/audit-logs?entityType=settings', viewer.token));
    expect(list.data).toHaveLength(1);
    expect(list.data[0]).toMatchObject({
      action: 'settings.updated',
      entityType: 'settings',
      entityId: null,
      changes: { bankName: { from: 'Synthetic Bank', to: 'Audited Bank' } },
    });
  });
});
