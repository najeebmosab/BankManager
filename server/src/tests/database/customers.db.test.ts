/**
 * API-09 to 13 on the real replica set (Stage 06): T-DOM-01, T-DOM-02 (Stage 06 share,
 * with account fixtures), T-DOM-11 (customers), the permission matrix of every endpoint,
 * masking and sensitive data (OI-10, OI-24, BR-AUD-03), search (S6-04), concurrency
 * (BR-CUS-02, BR-CON-01), and live permission checks (I-03). All data is synthetic.
 */
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { AccountModel } from '../../modules/accounts/account.model.js';
import type { AuthenticatedActor } from '../../modules/auth/identity.js';
import { touchActiveCustomer } from '../../modules/customers/customer.coordination.js';
import { CustomerModel } from '../../modules/customers/customer.model.js';
import { createCustomerService } from '../../modules/customers/customer.service.js';
import { EmployeeModel } from '../../modules/employees/employee.model.js';
import { readRoleAuthority } from '../../modules/roles/role.authority-reader.js';
import { odm, Types } from '../../shared/odm.js';
import { runInTransaction } from '../../shared/transaction-runner.js';
import type { PermissionKey } from '../../modules/roles/permission-catalog.js';
import { errorOf } from '../support/auth-requests.js';
import { type AuthApp, authData, startAuthApp } from './support/auth.js';
import { administrationTools } from './support/administration.js';
import { accountDocument, customerDocument, newId, type ObjectId } from './support/fixtures.js';
import { useTestDatabase } from './support/harness.js';

const data = authData(useTestDatabase());
let app: AuthApp;
const admin = administrationTools(data, () => app);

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

const ALL_CUSTOMER_KEYS: readonly PermissionKey[] = [
  'customers.view',
  'customers.create',
  'customers.update',
  'customers.manageStatus',
];

/** Fields that only the detail form carries, and internals no form carries. */
const INTERNAL = /activityVersion|createdBy|"_id"|"__v"/;

interface CustomerBody {
  id: string;
  customerNumber: string;
  firstName: string;
  lastName: string;
  nationalId: string;
  email: string;
  phone: string;
  dateOfBirth?: string;
  address?: string;
  status: string;
  createdAt: string;
  updatedAt: string;
}

const dataOf = (response: { body: unknown }) => (response.body as { data: CustomerBody }).data;
const listOf = (response: { body: unknown }) =>
  response.body as {
    data: CustomerBody[];
    pagination: { page: number; pageSize: number; totalItems: number; totalPages: number };
  };
/** Sign-in writes its own entries; only the customer actions matter here. */
const customerAudits = () => data.raw('auditLogs').find({ entityType: 'Customer' }).toArray();
const stored = (id: ObjectId) => data.raw('customers').findOne({ _id: id });

/** The exact keys of the answer to an actor without `customers.view` (P6-04). */
const ACKNOWLEDGEMENT_KEYS = ['customerNumber', 'id', 'status', 'updatedAt'];

/** The version an edit names: the record's `updatedAt` as stored now (P6-03). */
async function versionOf(id: ObjectId): Promise<{ expectedUpdatedAt: string }> {
  const record = await stored(id);
  if (record === null) throw new Error('The test customer is missing.');
  return { expectedUpdatedAt: (record['updatedAt'] as Date).toISOString() };
}

/** The version of a customer inserted from the fixture, before any change. */
const versionAt = (customer: { updatedAt: Date }) => ({
  expectedUpdatedAt: customer.updatedAt.toISOString(),
});

function newCustomer(overrides: Record<string, unknown> = {}) {
  return {
    firstName: 'Synthetic',
    lastName: 'Customer',
    nationalId: '300000001',
    email: 'synthetic.customer@example.test',
    phone: '+972500000009',
    dateOfBirth: '1985-03-04',
    address: '9 Example Avenue',
    ...overrides,
  };
}

async function insertCustomer(overrides: Record<string, unknown> = {}) {
  const customer = customerDocument(overrides);
  await data.raw('customers').insertOne(customer);
  return customer;
}

async function openAccount(customerId: ObjectId, status: 'active' | 'frozen' | 'closed') {
  await AccountModel.create(
    accountDocument({
      customerId,
      status,
      closedAt: status === 'closed' ? new Date('2026-02-01T10:00:00.000Z') : null,
    }),
  );
}

describe('the permission matrix of API-09 to 13', () => {
  /** Each endpoint with the one key it needs. */
  const ENDPOINTS: readonly [string, PermissionKey][] = [
    ['list', 'customers.view'],
    ['get', 'customers.view'],
    ['create', 'customers.create'],
    ['update', 'customers.update'],
    ['status', 'customers.manageStatus'],
  ];

  async function attempt(endpoint: string, token: string, customerId: ObjectId, n: number) {
    const id = customerId.toString();
    switch (endpoint) {
      case 'list':
        return admin.code('get', '/customers', token);
      case 'get':
        return admin.code('get', `/customers/${id}`, token);
      case 'create':
        return admin.code(
          'post',
          '/customers',
          token,
          newCustomer({ nationalId: String(400_000_000 + n) }),
        );
      case 'update':
        return admin.code('patch', `/customers/${id}`, token, {
          ...(await versionOf(customerId)),
          firstName: `Name${String(n)}`,
        });
      default:
        return admin.code('patch', `/customers/${id}/status`, token, { status: 'suspended' });
    }
  }

  it.each(ENDPOINTS)(
    '%s is allowed with %s alone and refused without it',
    async (endpoint, key) => {
      const customer = await insertCustomer();
      const holder = await admin.actorWith([key]);
      await expect(attempt(endpoint, holder.token, customer._id, 1)).resolves.toBe('OK');

      // Every other customer key, and unrelated keys, do not suffice.
      const others = ALL_CUSTOMER_KEYS.filter((other) => other !== key);
      const lacking = await admin.actorWith([...others, 'accounts.view', 'employees.view']);
      const fresh = await insertCustomer();
      await expect(attempt(endpoint, lacking.token, fresh._id, 2)).resolves.toBe('FORBIDDEN');
      // A refused mutation changes nothing and audits nothing (G3-QA-8).
      expect(await stored(fresh._id)).toStrictEqual(fresh);
      const audited = await customerAudits();
      expect(
        audited.filter((entry) => String(entry['entityId']) === String(fresh._id)),
      ).toHaveLength(0);
    },
  );

  it('refuses a request without a token on every endpoint', async () => {
    const customer = await insertCustomer();
    for (const endpoint of ENDPOINTS.map(([name]) => name)) {
      await expect(attempt(endpoint, 'not-a-token', customer._id, 3)).resolves.toBe(
        'UNAUTHENTICATED',
      );
    }
    expect(await customerAudits()).toHaveLength(0);
  });

  it('applies a permission removed from the role on the next request', async () => {
    const actor = await admin.actorWith(['customers.view', 'customers.update']);
    const customer = await insertCustomer();
    await expect(
      admin.code('patch', `/customers/${customer._id.toString()}`, actor.token, {
        ...versionAt(customer),
        firstName: 'First',
      }),
    ).resolves.toBe('OK');
    await data
      .raw('roles')
      .updateOne(
        { _id: actor.role._id },
        { $set: { permissionIds: data.ids(['customers.view']) } },
      );
    await expect(
      admin.code('patch', `/customers/${customer._id.toString()}`, actor.token, {
        ...(await versionOf(customer._id)),
        firstName: 'Second',
      }),
    ).resolves.toBe('FORBIDDEN');
    expect((await stored(customer._id))?.['firstName']).toBe('First');
  });

  it('refuses a mutation from a session that has been revoked', async () => {
    const actor = await admin.actorWith(['customers.create']);
    await data
      .raw('sessions')
      .updateOne(
        { _id: new Types.ObjectId(actor.sessionId) },
        { $set: { revokedAt: new Date(), revokedReason: 'logout' } },
      );
    await expect(admin.code('post', '/customers', actor.token, newCustomer())).resolves.toBe(
      'SESSION_REVOKED',
    );
    expect(await data.raw('customers').countDocuments()).toBe(0);
  });
});

describe('the live re-check inside each mutation transaction (I-03, G1-F1)', () => {
  /**
   * The requester as the route guards loaded it, before the change below: only the
   * check inside the transaction can still refuse the request.
   */
  async function loadedRequester(keys: readonly PermissionKey[]) {
    const actor = await admin.actorWith(keys);
    const employee = await EmployeeModel.findById(actor.employee._id).lean();
    if (employee === null) throw new Error('The test employee is missing.');
    const authority = await readRoleAuthority(employee.roleId);
    const requester: AuthenticatedActor = {
      sessionId: actor.sessionId,
      employee,
      authority,
      permissions: new Set(authority.permissions),
    };
    return { actor, requester };
  }

  const service = () => createCustomerService({ now: app.clock.now });

  const MUTATIONS: readonly [string, PermissionKey][] = [
    ['create', 'customers.create'],
    ['update', 'customers.update'],
    ['status', 'customers.manageStatus'],
  ];

  async function mutate(name: string, requester: AuthenticatedActor, customerId: ObjectId) {
    const customers = service();
    switch (name) {
      case 'create':
        return customers.create(requester, newCustomer(), 'request-live-1');
      case 'update':
        return customers.update(
          requester,
          customerId,
          { ...(await versionOf(customerId)), firstName: 'Changed' },
          'request-live-2',
        );
      default:
        return customers.changeStatus(requester, customerId, 'suspended', 'request-live-3');
    }
  }

  it.each(MUTATIONS)('%s refuses a session revoked after the guards passed', async (name, key) => {
    const customer = await insertCustomer({ nationalId: '300000901' });
    const { actor, requester } = await loadedRequester([key]);
    await data
      .raw('sessions')
      .updateOne(
        { _id: new Types.ObjectId(actor.sessionId) },
        { $set: { revokedAt: new Date(), revokedReason: 'logout' } },
      );
    await expect(mutate(name, requester, customer._id)).rejects.toMatchObject({
      code: 'SESSION_REVOKED',
    });
    expect(await data.raw('customers').countDocuments()).toBe(1);
    expect(await stored(customer._id)).toStrictEqual(customer);
    expect(await customerAudits()).toHaveLength(0);
  });

  it.each(MUTATIONS)('%s refuses a key removed after the guards passed', async (name, key) => {
    const customer = await insertCustomer({ nationalId: '300000902' });
    const { actor, requester } = await loadedRequester([key, 'customers.view']);
    await data
      .raw('roles')
      .updateOne(
        { _id: actor.role._id },
        { $set: { permissionIds: data.ids(['customers.view']) } },
      );
    await expect(mutate(name, requester, customer._id)).rejects.toMatchObject({
      code: 'FORBIDDEN',
    });
    expect(await data.raw('customers').countDocuments()).toBe(1);
    expect(await stored(customer._id)).toStrictEqual(customer);
    expect(await customerAudits()).toHaveLength(0);
  });

  it('chooses the answer form from the permissions read in the transaction', async () => {
    const customer = await insertCustomer({ nationalId: '300000903' });
    const { actor, requester } = await loadedRequester(['customers.update', 'customers.view']);
    await data
      .raw('roles')
      .updateOne(
        { _id: actor.role._id },
        { $set: { permissionIds: data.ids(['customers.update']) } },
      );
    const answer = await service().update(
      requester,
      customer._id,
      { ...versionAt(customer), firstName: 'X' },
      'req-4',
    );
    // The edit applied; the answer is only the acknowledgement (P6-04).
    expect(Object.keys(answer).sort()).toStrictEqual(ACKNOWLEDGEMENT_KEYS);
    expect(JSON.stringify(answer)).not.toMatch(/300000903|Synthetic|"X"|example/);
    expect((await stored(customer._id))?.['firstName']).toBe('X');
  });

  it('answers the full record when customers.view is added during the session', async () => {
    const customer = await insertCustomer({ nationalId: '300000904' });
    const { actor, requester } = await loadedRequester(['customers.update']);
    await data
      .raw('roles')
      .updateOne(
        { _id: actor.role._id },
        { $set: { permissionIds: data.ids(['customers.update', 'customers.view']) } },
      );
    const answer = await service().update(
      requester,
      customer._id,
      { ...versionAt(customer), firstName: 'Y' },
      'req-5',
    );
    expect(answer).toMatchObject({ firstName: 'Y', nationalId: '300000904' });
  });
});

describe('API-11 create (T-DOM-01, BR-CUS-01, 02)', () => {
  it('creates an active customer with a generated number and an atomic, redacted audit', async () => {
    const actor = await admin.actorWith(['customers.create', 'customers.view']);
    const response = await admin.call(
      'post',
      '/customers',
      actor.token,
      newCustomer({ email: '  Synthetic.Customer@Example.TEST ', firstName: '  Synthetic ' }),
    );

    expect(response.status).toBe(201);
    const created = dataOf(response);
    expect(created).toMatchObject({
      firstName: 'Synthetic',
      nationalId: '300000001',
      email: 'synthetic.customer@example.test',
      dateOfBirth: '1985-03-04',
      address: '9 Example Avenue',
      status: 'active',
    });
    expect(created.customerNumber).toMatch(/^CUS-[0-9A-HJKMNP-TV-Z]{8}$/);
    expect(response.text).not.toMatch(INTERNAL);

    const record = await data.raw('customers').findOne({ customerNumber: created.customerNumber });
    expect(record).toMatchObject({ status: 'active', activityVersion: 0 });
    expect(String(record?.['createdBy'])).toBe(actor.id);

    const audits = await data.audits('customer.created');
    expect(audits).toHaveLength(1);
    expect(audits[0]).toMatchObject({
      entityType: 'Customer',
      changes: {
        customerNumber: { to: created.customerNumber },
        firstName: { to: 'Synthetic' },
        lastName: { to: 'Customer' },
        status: { to: 'active' },
        nationalId: '[REDACTED]',
        email: '[REDACTED]',
        phone: '[REDACTED]',
        dateOfBirth: '[REDACTED]',
        address: '[REDACTED]',
      },
    });
    expect(String(audits[0]?.['entityId'])).toBe(created.id);
    expect(String(audits[0]?.['employeeId'])).toBe(actor.id);
    expect(JSON.stringify(audits)).not.toMatch(/300000001|example\.test|Example Avenue|1985/);
  });

  it('answers only an acknowledgement to an actor without customers.view (P6-04)', async () => {
    const actor = await admin.actorWith(['customers.create']);
    const response = await admin.call('post', '/customers', actor.token, newCustomer());
    expect(response.status).toBe(201);
    const created = dataOf(response);
    expect(Object.keys(created).sort()).toStrictEqual(ACKNOWLEDGEMENT_KEYS);
    expect(created).toMatchObject({ status: 'active' });
    expect(response.text).not.toMatch(
      /Synthetic|300000001|example\.test|Example Avenue|1985-03-04|\+972/,
    );
    // The customer was created in full.
    expect(
      await data.raw('customers').findOne({ _id: new Types.ObjectId(created.id) }),
    ).toMatchObject({ firstName: 'Synthetic', nationalId: '300000001' });
  });

  it('refuses client-set fields and invalid values without echoing them', async () => {
    const actor = await admin.actorWith(['customers.create']);
    for (const extra of [
      { customerNumber: 'CUS-AAAAAAAA' },
      { status: 'inactive' },
      { createdBy: actor.id },
      { activityVersion: 9 },
    ]) {
      const response = await admin.call('post', '/customers', actor.token, {
        ...newCustomer(),
        ...extra,
      });
      expect(errorOf(response).code).toBe('VALIDATION_ERROR');
    }
    const invalid = await admin.call(
      'post',
      '/customers',
      actor.token,
      newCustomer({ nationalId: '30000000X', email: 'leak@', dateOfBirth: '1700-01-01' }),
    );
    expect(errorOf(invalid).code).toBe('VALIDATION_ERROR');
    expect(invalid.text).not.toMatch(/30000000X|leak@|1700-01-01/);
    expect(await data.raw('customers').countDocuments()).toBe(0);
    expect(await customerAudits()).toHaveLength(0);
  });

  it('refuses a duplicate national ID without echoing it, and writes nothing', async () => {
    const existing = await insertCustomer({ nationalId: '300000001' });
    const actor = await admin.actorWith(['customers.create', 'customers.view']);
    const response = await admin.call('post', '/customers', actor.token, newCustomer());
    expect(response.status).toBe(409);
    expect(errorOf(response).code).toBe('DUPLICATE_NATIONAL_ID');
    expect(response.text).not.toContain('300000001');
    expect(await data.raw('customers').countDocuments()).toBe(1);
    expect(await stored(existing._id)).toStrictEqual(existing);
    expect(await customerAudits()).toHaveLength(0);
  });

  it('creates exactly one customer from concurrent requests with one national ID', async () => {
    const actor = await admin.actorWith(['customers.create']);
    const codes = await Promise.all(
      Array.from({ length: 6 }, (_, n) =>
        admin.code(
          'post',
          '/customers',
          actor.token,
          newCustomer({ firstName: `Racer${String(n)}`, email: `racer${String(n)}@example.test` }),
        ),
      ),
    );
    expect(codes.filter((code) => code === 'OK')).toHaveLength(1);
    expect(
      codes.filter((code) => code !== 'OK').every((code) => code === 'DUPLICATE_NATIONAL_ID'),
    ).toBe(true);
    expect(await data.raw('customers').countDocuments({ nationalId: '300000001' })).toBe(1);
    expect(await data.audits('customer.created')).toHaveLength(1);
  });
});

describe('API-10 details', () => {
  it('returns every field and embeds nothing', async () => {
    const customer = await insertCustomer({ status: 'suspended' });
    await openAccount(customer._id, 'active');
    const actor = await admin.actorWith(['customers.view']);
    const response = await admin.call('get', `/customers/${customer._id.toString()}`, actor.token);
    expect(response.status).toBe(200);
    expect(dataOf(response)).toStrictEqual({
      id: customer._id.toString(),
      customerNumber: customer.customerNumber,
      firstName: customer.firstName,
      lastName: customer.lastName,
      nationalId: customer.nationalId,
      email: customer.email,
      phone: customer.phone,
      dateOfBirth: customer.dateOfBirth,
      address: customer.address,
      status: 'suspended',
      createdAt: customer.createdAt.toISOString(),
      updatedAt: customer.updatedAt.toISOString(),
    });
  });

  it('answers CUSTOMER_NOT_FOUND for an unknown ID and 400 for a malformed one', async () => {
    const actor = await admin.actorWith(['customers.view']);
    await expect(admin.code('get', `/customers/${newId().toString()}`, actor.token)).resolves.toBe(
      'CUSTOMER_NOT_FOUND',
    );
    await expect(admin.code('get', '/customers/not-an-id', actor.token)).resolves.toBe(
      'VALIDATION_ERROR',
    );
    await expect(
      admin.code('get', `/customers/${newId().toString()}?expand=accounts`, actor.token),
    ).resolves.toBe('VALIDATION_ERROR');
  });
});

describe('API-09 list (T-DOM-11, OI-10, S6-04)', () => {
  async function list(token: string, query = '') {
    const response = await admin.call('get', `/customers${query}`, token);
    expect(response.status, query).toBe(200);
    return listOf(response);
  }

  it('masks the national ID and never returns the address or date of birth', async () => {
    await insertCustomer({ nationalId: '300000123' });
    const actor = await admin.actorWith(['customers.view']);
    const response = await admin.call('get', '/customers', actor.token);
    const [item] = listOf(response).data;
    expect(item?.nationalId).toBe('*****0123');
    expect(Object.keys(item ?? {}).sort()).toStrictEqual(
      [
        'id',
        'customerNumber',
        'firstName',
        'lastName',
        'nationalId',
        'email',
        'phone',
        'status',
        'createdAt',
        'updatedAt',
      ].sort(),
    );
    expect(response.text).not.toMatch(/300000123|Example Street|1990-05-17/);
    expect(response.text).not.toMatch(INTERNAL);
  });

  it('searches prefixes of number, names, email, and phone without case', async () => {
    const dana = await insertCustomer({ firstName: 'Dana', lastName: 'Levi' });
    const omer = await insertCustomer({
      firstName: 'Omer',
      lastName: 'Dahan',
      email: 'omer.dahan@example.test',
      phone: '+972541112233',
    });
    await insertCustomer({ firstName: 'Noa', lastName: 'Cohen' });
    const actor = await admin.actorWith(['customers.view']);
    const ids = async (search: string) =>
      (await list(actor.token, `?search=${encodeURIComponent(search)}&sort=lastName`)).data.map(
        ({ id }) => id,
      );

    expect(await ids('da')).toStrictEqual([omer._id.toString(), dana._id.toString()]);
    expect(await ids('LEV')).toStrictEqual([dana._id.toString()]);
    expect(await ids('OMER.D')).toStrictEqual([omer._id.toString()]);
    expect(await ids('+97254')).toStrictEqual([omer._id.toString()]);
    expect(await ids(dana.customerNumber.toLowerCase())).toStrictEqual([dana._id.toString()]);
    // Prefix only: a middle part matches nothing.
    expect(await ids('evi')).toStrictEqual([]);
    expect(await ids('ahan')).toStrictEqual([]);
  });

  it('matches a national ID only as the whole nine digits', async () => {
    const customer = await insertCustomer({ nationalId: '312345678', phone: '+972500000000' });
    const actor = await admin.actorWith(['customers.view']);
    const ids = async (search: string) =>
      (await list(actor.token, `?search=${search}`)).data.map(({ id }) => id);
    expect(await ids('312345678')).toStrictEqual([customer._id.toString()]);
    for (const partial of ['3', '3123', '31234567', '5678', '2345678', '3123456789']) {
      expect(await ids(partial), partial).toStrictEqual([]);
    }
  });

  it('refuses control characters in search, and keeps the term out of the log (G1-F3, F5)', async () => {
    await insertCustomer({ nationalId: '312345679' });
    const actor = await admin.actorWith(['customers.view']);
    for (const search of ['%00', 'a%00b', 'a%0Ab', '%7F']) {
      await expect(admin.code('get', `/customers?search=${search}`, actor.token)).resolves.toBe(
        'VALIDATION_ERROR',
      );
    }
    app.logLines.length = 0;
    const found = await list(actor.token, '?search=312345679');
    expect(found.data).toHaveLength(1);
    expect(app.logLines.join(' ')).not.toContain('312345679');
    expect(app.logLines.join(' ')).toContain('/customers');
  });

  it('treats regular-expression characters as text', async () => {
    await insertCustomer({ firstName: 'Plain' });
    const special = await insertCustomer({ firstName: 'A.*(b)' });
    const actor = await admin.actorWith(['customers.view']);
    for (const search of ['.*', '.', '(', '[', '\\', '^', '$', '|', '?']) {
      const result = await list(actor.token, `?search=${encodeURIComponent(search)}`);
      expect(result.data, search).toStrictEqual([]);
    }
    const literal = await list(actor.token, `?search=${encodeURIComponent('a.*(B')}`);
    expect(literal.data.map(({ id }) => id)).toStrictEqual([special._id.toString()]);
  });

  it('filters by status and business dates, and refuses invalid parameters', async () => {
    const early = await insertCustomer({ createdAt: new Date('2026-03-01T21:59:59.000Z') });
    const onDay = await insertCustomer({ createdAt: new Date('2026-03-01T22:00:00.000Z') });
    const late = await insertCustomer({
      createdAt: new Date('2026-03-02T21:59:59.999Z'),
      status: 'suspended',
    });
    await insertCustomer({ createdAt: new Date('2026-03-02T22:00:00.000Z') });
    const actor = await admin.actorWith(['customers.view']);

    const day = await list(actor.token, '?from=2026-03-02&to=2026-03-02&sort=createdAt&order=asc');
    expect(day.data.map(({ id }) => id)).toStrictEqual([onDay._id.toString(), late._id.toString()]);
    const suspended = await list(actor.token, '?status=suspended');
    expect(suspended.data.map(({ id }) => id)).toStrictEqual([late._id.toString()]);
    const before = await list(actor.token, '?to=2026-03-01');
    expect(before.data.map(({ id }) => id)).toStrictEqual([early._id.toString()]);

    for (const query of [
      '?from=2026-03-03&to=2026-03-02',
      '?from=2026-02-30',
      '?status=deleted',
      '?sort=nationalId',
      '?search[$ne]=x',
      '?status=active&status=inactive',
      `?search=${'a'.repeat(101)}`,
      '?pageSize=101',
      '?page=0',
      '?expand=accounts',
    ]) {
      await expect(admin.code('get', `/customers${query}`, actor.token), query).resolves.toBe(
        'VALIDATION_ERROR',
      );
    }
  });

  it('sorts deterministically with _id and reports pagination totals', async () => {
    const sameTime = new Date('2026-04-01T08:00:00.000Z');
    const created = [];
    for (let n = 0; n < 5; n += 1) {
      created.push(
        await insertCustomer({ lastName: 'Same', firstName: 'Same', createdAt: sameTime }),
      );
    }
    const actor = await admin.actorWith(['customers.view']);
    const byId = created.map(({ _id }) => _id.toString()).sort();

    const page1 = await list(actor.token, '?sort=lastName&pageSize=2');
    const page2 = await list(actor.token, '?sort=lastName&pageSize=2&page=2');
    const page3 = await list(actor.token, '?sort=lastName&pageSize=2&page=3');
    expect([...page1.data, ...page2.data, ...page3.data].map(({ id }) => id)).toStrictEqual(byId);
    expect(page1.pagination).toStrictEqual({ page: 1, pageSize: 2, totalItems: 5, totalPages: 3 });

    const newest = await list(actor.token, '');
    expect(newest.data.map(({ id }) => id)).toStrictEqual([...byId].reverse());
    // P6-02: the unique customer number alone orders every page, both ways.
    const numbers = created.map(({ customerNumber }) => customerNumber).sort();
    const byNumber = await list(actor.token, '?sort=customerNumber');
    expect(byNumber.data.map(({ customerNumber }) => customerNumber)).toStrictEqual(numbers);
    for (const [order, expected] of [
      ['asc', numbers],
      ['desc', [...numbers].reverse()],
    ] as const) {
      const pages = [];
      for (const page of [1, 2, 3]) {
        const result = await list(
          actor.token,
          `?sort=customerNumber&order=${order}&pageSize=2&page=${String(page)}`,
        );
        pages.push(...result.data.map(({ customerNumber }) => customerNumber));
      }
      expect(pages).toStrictEqual(expected);
    }
    const empty = await list(actor.token, '?page=9&pageSize=2');
    expect(empty).toMatchObject({ data: [], pagination: { totalItems: 5, totalPages: 3 } });
  });
});

describe('API-12 edit (BR-CUS-01, 02, BR-AUD-03, S6-06)', () => {
  it('writes the changed fields only, and audits personal fields as redacted', async () => {
    const customer = await insertCustomer({ nationalId: '300000201' });
    const actor = await admin.actorWith(['customers.update', 'customers.view']);
    const response = await admin.call(
      'patch',
      `/customers/${customer._id.toString()}`,
      actor.token,
      {
        ...versionAt(customer),
        firstName: customer.firstName,
        lastName: 'Renamed',
        nationalId: '300000202',
        address: '2 Other Road',
      },
    );
    expect(response.status).toBe(200);
    expect(dataOf(response)).toMatchObject({
      lastName: 'Renamed',
      nationalId: '300000202',
      address: '2 Other Road',
    });
    const record = await stored(customer._id);
    expect(record).toMatchObject({
      lastName: 'Renamed',
      nationalId: '300000202',
      address: '2 Other Road',
      customerNumber: customer.customerNumber,
      status: 'active',
      activityVersion: 0,
    });
    const audits = await data.audits('customer.updated');
    expect(audits).toHaveLength(1);
    expect(audits[0]?.['changes']).toStrictEqual({
      lastName: { from: 'Customer', to: 'Renamed' },
      nationalId: '[REDACTED]',
      address: '[REDACTED]',
    });
    expect(JSON.stringify(audits)).not.toMatch(/30000020[12]|Example Street|Other Road/);
  });

  it('writes and audits nothing for an unchanged request', async () => {
    const customer = await insertCustomer();
    const actor = await admin.actorWith(['customers.update']);
    const response = await admin.call(
      'patch',
      `/customers/${customer._id.toString()}`,
      actor.token,
      {
        ...versionAt(customer),
        firstName: customer.firstName,
        email: customer.email,
        nationalId: customer.nationalId,
      },
    );
    expect(response.status).toBe(200);
    expect(await stored(customer._id)).toStrictEqual(customer);
    expect(await customerAudits()).toHaveLength(0);
  });

  it.each(['suspended', 'inactive'] as const)('edits a %s customer', async (status) => {
    const customer = await insertCustomer({ status });
    const actor = await admin.actorWith(['customers.update']);
    await expect(
      admin.code('patch', `/customers/${customer._id.toString()}`, actor.token, {
        ...versionAt(customer),
        phone: '+972500000777',
      }),
    ).resolves.toBe('OK');
    expect(await stored(customer._id)).toMatchObject({ phone: '+972500000777', status });
  });

  it('refuses a national ID of another customer, and unknown or internal fields', async () => {
    const other = await insertCustomer({ nationalId: '300000301' });
    const customer = await insertCustomer({ nationalId: '300000302' });
    const actor = await admin.actorWith(['customers.update']);
    const path = `/customers/${customer._id.toString()}`;
    const duplicate = await admin.call('patch', path, actor.token, {
      ...versionAt(customer),
      nationalId: '300000301',
    });
    expect(errorOf(duplicate).code).toBe('DUPLICATE_NATIONAL_ID');
    expect(duplicate.text).not.toContain('300000301');
    const version = versionAt(customer);
    for (const body of [
      {},
      version,
      { firstName: 'X' },
      { ...version, status: 'inactive' },
      { ...version, customerNumber: 'CUS-AAAAAAAA' },
      { ...version, createdBy: actor.id },
      { ...version, activityVersion: 0 },
      { ...version, updatedAt: version.expectedUpdatedAt },
      { ...version, firstName: { $set: 'x' } },
      { expectedUpdatedAt: { $ne: null }, firstName: 'X' },
    ]) {
      await expect(admin.code('patch', path, actor.token, body)).resolves.toBe('VALIDATION_ERROR');
    }
    await expect(
      admin.code('patch', `/customers/${newId().toString()}`, actor.token, {
        ...version,
        firstName: 'X',
      }),
    ).resolves.toBe('CUSTOMER_NOT_FOUND');
    expect(await stored(customer._id)).toStrictEqual(customer);
    expect(await stored(other._id)).toStrictEqual(other);
    expect(await customerAudits()).toHaveLength(0);
  });

  it('gives one national ID to one customer when concurrent edits race for it (G1-F5)', async () => {
    const first = await insertCustomer({ nationalId: '300000401' });
    const second = await insertCustomer({ nationalId: '300000402' });
    const actor = await admin.actorWith(['customers.update']);
    const codes = await Promise.all(
      [first, second].map((customer) =>
        admin.code('patch', `/customers/${customer._id.toString()}`, actor.token, {
          ...versionAt(customer),
          nationalId: '300000499',
        }),
      ),
    );
    expect([...codes].sort()).toStrictEqual(['DUPLICATE_NATIONAL_ID', 'OK']);
    expect(await data.raw('customers').countDocuments({ nationalId: '300000499' })).toBe(1);
    expect(await data.audits('customer.updated')).toHaveLength(1);
  });
});

describe('API-12 optimistic concurrency (P6-03)', () => {
  const edit = (token: string, customerId: ObjectId, body: Record<string, unknown>) =>
    admin.call('patch', `/customers/${customerId.toString()}`, token, body);

  it('refuses an edit prepared from an older version, and keeps the newer data', async () => {
    const customer = await insertCustomer();
    const actor = await admin.actorWith(['customers.update', 'customers.view']);
    const first = await edit(actor.token, customer._id, {
      ...versionAt(customer),
      lastName: 'Newer',
    });
    expect(first.status).toBe(200);
    const afterFirst = await stored(customer._id);

    // A second form opened before the first edit, on another field and on the same one.
    for (const body of [{ phone: '+972500000555' }, { lastName: 'Stale' }]) {
      const stale = await edit(actor.token, customer._id, { ...versionAt(customer), ...body });
      expect(stale.status).toBe(409);
      expect(errorOf(stale).code).toBe('CONCURRENT_MODIFICATION');
      // The request id is random hex and may contain "555" by chance: leave it out.
      const visible = JSON.stringify({ ...errorOf(stale), requestId: undefined });
      expect(visible).not.toMatch(/Stale|Newer|555/);
    }
    expect(await stored(customer._id)).toStrictEqual(afterFirst);
    expect(await data.audits('customer.updated')).toHaveLength(1);
  });

  it('applies exactly one of concurrent edits prepared from the same version', async () => {
    const customer = await insertCustomer();
    const actor = await admin.actorWith(['customers.update']);
    const version = versionAt(customer);
    const codes = await Promise.all([
      edit(actor.token, customer._id, { ...version, firstName: 'Left' }),
      edit(actor.token, customer._id, { ...version, phone: '+972500000888' }),
      edit(actor.token, customer._id, { ...version, firstName: 'Right' }),
    ]).then((responses) =>
      responses.map((response) => (response.status === 200 ? 'OK' : errorOf(response).code)),
    );
    expect(codes.filter((code) => code === 'OK')).toHaveLength(1);
    expect(codes.filter((code) => code === 'CONCURRENT_MODIFICATION')).toHaveLength(2);
    expect(await data.audits('customer.updated')).toHaveLength(1);
    const record = await stored(customer._id);
    const applied = [
      record?.['firstName'] === 'Left',
      record?.['firstName'] === 'Right',
      record?.['phone'] === '+972500000888',
    ];
    expect(applied.filter(Boolean)).toHaveLength(1);
  });

  it('refuses an edit whose transaction meets a competing write, and keeps that write', async () => {
    const customer = await insertCustomer();
    const actor = await admin.actorWith(['customers.update']);
    // Another change holds an uncommitted write to the customer while the edit runs: the
    // edit's snapshot still shows the old version, so only the write conflict and the
    // rerun of the body can refuse it (review finding R-B2).
    const competing = await odm.connection.startSession();
    competing.startTransaction();
    await CustomerModel.updateOne(
      { _id: customer._id },
      {
        $set: {
          lastName: 'Competing',
          updatedAt: new Date(customer.updatedAt.getTime() + 5),
        },
      },
      { session: competing, timestamps: false },
    );
    const editing = edit(actor.token, customer._id, {
      ...versionAt(customer),
      lastName: 'Late',
    }).then((response) => response);
    await new Promise((resolve) => setTimeout(resolve, 150));
    await competing.commitTransaction();
    await competing.endSession();

    const response = await editing;
    expect(response.status).toBe(409);
    expect(errorOf(response).code).toBe('CONCURRENT_MODIFICATION');
    expect(await stored(customer._id)).toMatchObject({ lastName: 'Competing' });
    expect(await customerAudits()).toHaveLength(0);
  });

  it('treats a status change as a newer version', async () => {
    const customer = await insertCustomer();
    const actor = await admin.actorWith(['customers.update', 'customers.manageStatus']);
    await expect(
      admin.code('patch', `/customers/${customer._id.toString()}/status`, actor.token, {
        status: 'suspended',
      }),
    ).resolves.toBe('OK');
    const stale = await edit(actor.token, customer._id, { ...versionAt(customer), firstName: 'A' });
    expect(errorOf(stale).code).toBe('CONCURRENT_MODIFICATION');
    expect(await data.audits('customer.updated')).toHaveLength(0);

    const current = await edit(actor.token, customer._id, {
      ...(await versionOf(customer._id)),
      firstName: 'A',
    });
    expect(current.status).toBe(200);
    expect(await stored(customer._id)).toMatchObject({ firstName: 'A', status: 'suspended' });
  });

  it('does not treat account activity as a change of the record (08 §7)', async () => {
    const customer = await insertCustomer();
    // What an account opening or a deposit writes to the customer.
    await runInTransaction(odm.connection, (session) => touchActiveCustomer(customer._id, session));
    expect(await stored(customer._id)).toMatchObject({
      activityVersion: 1,
      updatedAt: customer.updatedAt,
    });
    const actor = await admin.actorWith(['customers.update']);
    const response = await edit(actor.token, customer._id, {
      ...versionAt(customer),
      firstName: 'Kept',
    });
    expect(response.status).toBe(200);
    // The edit does not write the coordination field.
    expect(await stored(customer._id)).toMatchObject({ firstName: 'Kept', activityVersion: 1 });
  });

  it('refuses an unchanged request on an older version, and accepts it on the current one', async () => {
    const customer = await insertCustomer();
    const actor = await admin.actorWith(['customers.update']);
    await expect(
      admin.code('patch', `/customers/${customer._id.toString()}`, actor.token, {
        ...versionAt(customer),
        lastName: 'Moved',
      }),
    ).resolves.toBe('OK');
    const after = await stored(customer._id);
    const same = { firstName: customer.firstName, lastName: 'Moved' };

    const stale = await edit(actor.token, customer._id, { ...versionAt(customer), ...same });
    expect(errorOf(stale).code).toBe('CONCURRENT_MODIFICATION');
    const current = await edit(actor.token, customer._id, {
      ...(await versionOf(customer._id)),
      ...same,
    });
    expect(current.status).toBe(200);
    expect(await stored(customer._id)).toStrictEqual(after);
    expect(await data.audits('customer.updated')).toHaveLength(1);
  });

  it('checks authorization and existence before the version', async () => {
    const customer = await insertCustomer();
    const stale = { expectedUpdatedAt: '2000-01-01T00:00:00.000Z', firstName: 'X' };
    const lacking = await admin.actorWith(['customers.view', 'customers.manageStatus']);
    await expect(
      admin.code('patch', `/customers/${customer._id.toString()}`, lacking.token, stale),
    ).resolves.toBe('FORBIDDEN');
    const holder = await admin.actorWith(['customers.update']);
    await expect(
      admin.code('patch', `/customers/${newId().toString()}`, holder.token, stale),
    ).resolves.toBe('CUSTOMER_NOT_FOUND');
    await expect(
      admin.code('patch', `/customers/${customer._id.toString()}`, 'not-a-token', stale),
    ).resolves.toBe('UNAUTHENTICATED');
    expect(await stored(customer._id)).toStrictEqual(customer);
    expect(await customerAudits()).toHaveLength(0);
  });

  it('gives every change a strictly later version, even when the clock stands still', async () => {
    app.clock.freeze();
    const customer = await insertCustomer();
    const actor = await admin.actorWith(['customers.update', 'customers.manageStatus']);
    const versions = [customer.updatedAt.getTime()];
    for (const firstName of ['One', 'Two']) {
      const response = await edit(actor.token, customer._id, {
        ...(await versionOf(customer._id)),
        firstName,
      });
      expect(response.status).toBe(200);
      // The answer names the version the next edit must send.
      expect(dataOf(response).updatedAt).toBe((await versionOf(customer._id)).expectedUpdatedAt);
      versions.push(Date.parse(dataOf(response).updatedAt));
    }
    await expect(
      admin.code('patch', `/customers/${customer._id.toString()}/status`, actor.token, {
        status: 'suspended',
      }),
    ).resolves.toBe('OK');
    versions.push(Date.parse((await versionOf(customer._id)).expectedUpdatedAt));
    for (let index = 1; index < versions.length; index += 1) {
      expect(versions[index]).toBeGreaterThan(versions[index - 1] ?? Infinity);
    }
  });
});

describe('mutation answers by customers.view (P6-04)', () => {
  it('answers an edit with the full record or only an acknowledgement', async () => {
    const customer = await insertCustomer({ nationalId: '300000951' });
    const path = `/customers/${customer._id.toString()}`;
    const viewer = await admin.actorWith(['customers.update', 'customers.view']);
    const full = await admin.call('patch', path, viewer.token, {
      ...versionAt(customer),
      firstName: 'Seen',
    });
    expect(dataOf(full)).toMatchObject({ firstName: 'Seen', nationalId: '300000951' });

    const blind = await admin.actorWith(['customers.update']);
    const response = await admin.call('patch', path, blind.token, {
      ...(await versionOf(customer._id)),
      lastName: 'Unseen',
    });
    expect(response.status).toBe(200);
    expect(Object.keys(dataOf(response)).sort()).toStrictEqual(ACKNOWLEDGEMENT_KEYS);
    expect(response.text).not.toMatch(/Seen|Unseen|300000951|example\.test|Example Street|\+972/);
    expect(await stored(customer._id)).toMatchObject({ firstName: 'Seen', lastName: 'Unseen' });
    // The acknowledgement names the version of the next edit.
    await expect(
      admin.code('patch', path, blind.token, {
        expectedUpdatedAt: dataOf(response).updatedAt,
        lastName: 'Again',
      }),
    ).resolves.toBe('OK');
  });

  it('follows customers.view removed and restored between requests', async () => {
    const customer = await insertCustomer({ nationalId: '300000952' });
    const path = `/customers/${customer._id.toString()}`;
    const actor = await admin.actorWith([...ALL_CUSTOMER_KEYS]);
    const setKeys = (keys: readonly PermissionKey[]) =>
      data
        .raw('roles')
        .updateOne({ _id: actor.role._id }, { $set: { permissionIds: data.ids([...keys]) } });

    await setKeys(['customers.create', 'customers.update', 'customers.manageStatus']);
    const answers = [
      await admin.call('post', '/customers', actor.token, newCustomer({ nationalId: '300000953' })),
      await admin.call('patch', path, actor.token, {
        ...versionAt(customer),
        firstName: 'Blind',
      }),
      await admin.call('patch', `${path}/status`, actor.token, { status: 'suspended' }),
    ];
    for (const answer of answers) {
      expect(answer.status).toBeLessThan(300);
      expect(Object.keys(dataOf(answer)).sort()).toStrictEqual(ACKNOWLEDGEMENT_KEYS);
    }

    await setKeys(ALL_CUSTOMER_KEYS);
    const restored = await admin.call('patch', `${path}/status`, actor.token, { status: 'active' });
    expect(dataOf(restored)).toMatchObject({ firstName: 'Blind', nationalId: '300000952' });
  });
});

describe('API-13 status (T-DOM-02 Stage 06 share, BR-CUS-04, 05)', () => {
  const change = (token: string, customerId: ObjectId, status: string) =>
    admin.code('patch', `/customers/${customerId.toString()}/status`, token, { status });

  it.each([
    ['active', 'suspended'],
    ['suspended', 'active'],
    ['active', 'inactive'],
    ['inactive', 'active'],
  ] as const)('allows %s to %s, writes the coordination field, and audits', async (from, to) => {
    const customer = await insertCustomer({ status: from, activityVersion: 4 });
    const actor = await admin.actorWith(['customers.manageStatus', 'customers.view']);
    const response = await admin.call(
      'patch',
      `/customers/${customer._id.toString()}/status`,
      actor.token,
      { status: to },
    );
    expect(response.status).toBe(200);
    expect(dataOf(response).status).toBe(to);
    expect(await stored(customer._id)).toMatchObject({ status: to, activityVersion: 5 });
    const audits = await data.audits('customer.status_changed');
    expect(audits).toHaveLength(1);
    expect(audits[0]).toMatchObject({
      entityType: 'Customer',
      changes: { status: { from, to } },
    });
  });

  it.each([
    ['suspended', 'inactive'],
    ['inactive', 'suspended'],
    ['active', 'active'],
    ['suspended', 'suspended'],
    ['inactive', 'inactive'],
  ] as const)('refuses %s to %s and changes nothing', async (from, to) => {
    const customer = await insertCustomer({ status: from });
    const actor = await admin.actorWith(['customers.manageStatus']);
    await expect(change(actor.token, customer._id, to)).resolves.toBe('INVALID_STATUS_TRANSITION');
    expect(await stored(customer._id)).toStrictEqual(customer);
    expect(await customerAudits()).toHaveLength(0);
  });

  it.each(['active', 'frozen'] as const)(
    'refuses deactivation with an %s account and leaves everything unchanged',
    async (accountStatus) => {
      const customer = await insertCustomer();
      await openAccount(customer._id, 'closed');
      await openAccount(customer._id, accountStatus);
      const accountsBefore = await data
        .raw('accounts')
        .find({}, { sort: { _id: 1 } })
        .toArray();
      const actor = await admin.actorWith(['customers.manageStatus']);
      await expect(change(actor.token, customer._id, 'inactive')).resolves.toBe(
        'CUSTOMER_HAS_OPEN_ACCOUNTS',
      );
      expect(await stored(customer._id)).toStrictEqual(customer);
      expect(
        await data
          .raw('accounts')
          .find({}, { sort: { _id: 1 } })
          .toArray(),
      ).toStrictEqual(accountsBefore);
      expect(await customerAudits()).toHaveLength(0);
    },
  );

  it('deactivates with closed accounts only, or with open accounts of others', async () => {
    const customer = await insertCustomer();
    await openAccount(customer._id, 'closed');
    await openAccount(newId(), 'active');
    const actor = await admin.actorWith(['customers.manageStatus']);
    await expect(change(actor.token, customer._id, 'inactive')).resolves.toBe('OK');
    expect((await stored(customer._id))?.['status']).toBe('inactive');
  });

  it('suspends without changing any account (BR-CUS-05)', async () => {
    const customer = await insertCustomer();
    await openAccount(customer._id, 'active');
    await openAccount(customer._id, 'frozen');
    const before = await data
      .raw('accounts')
      .find({}, { sort: { _id: 1 } })
      .toArray();
    const actor = await admin.actorWith(['customers.manageStatus']);
    await expect(change(actor.token, customer._id, 'suspended')).resolves.toBe('OK');
    expect(
      await data
        .raw('accounts')
        .find({}, { sort: { _id: 1 } })
        .toArray(),
    ).toStrictEqual(before);
  });

  it.each(['suspended', 'inactive'] as const)(
    'reactivates from %s without changing any account (BR-CUS-05, CUS-D4)',
    async (from) => {
      const customer = await insertCustomer({ status: from });
      await openAccount(customer._id, from === 'suspended' ? 'frozen' : 'closed');
      await openAccount(customer._id, 'closed');
      const before = await data
        .raw('accounts')
        .find({}, { sort: { _id: 1 } })
        .toArray();
      const actor = await admin.actorWith(['customers.manageStatus']);
      await expect(change(actor.token, customer._id, 'active')).resolves.toBe('OK');
      expect(
        await data
          .raw('accounts')
          .find({}, { sort: { _id: 1 } })
          .toArray(),
      ).toStrictEqual(before);
    },
  );

  it('applies exactly one of concurrent changes from the same status', async () => {
    const customer = await insertCustomer();
    const actor = await admin.actorWith(['customers.manageStatus']);
    const codes = await Promise.all([
      change(actor.token, customer._id, 'suspended'),
      change(actor.token, customer._id, 'inactive'),
      change(actor.token, customer._id, 'suspended'),
    ]);
    expect(codes.filter((code) => code === 'OK')).toHaveLength(1);
    expect(
      codes
        .filter((code) => code !== 'OK')
        .every(
          (code) => code === 'INVALID_STATUS_TRANSITION' || code === 'CONCURRENT_MODIFICATION',
        ),
    ).toBe(true);
    const audits = await data.audits('customer.status_changed');
    expect(audits).toHaveLength(1);
    const record = await stored(customer._id);
    expect(record?.['activityVersion']).toBe(1);
    const finalStatus = String(record?.['status']);
    expect(audits[0]?.['changes']).toStrictEqual({ status: { from: 'active', to: finalStatus } });
  });

  it('answers only an acknowledgement to an actor without customers.view (P6-04)', async () => {
    const customer = await insertCustomer();
    const actor = await admin.actorWith(['customers.manageStatus']);
    const response = await admin.call(
      'patch',
      `/customers/${customer._id.toString()}/status`,
      actor.token,
      { status: 'suspended' },
    );
    expect(response.status).toBe(200);
    expect(Object.keys(dataOf(response)).sort()).toStrictEqual(ACKNOWLEDGEMENT_KEYS);
    expect(dataOf(response)).toMatchObject({
      id: customer._id.toString(),
      customerNumber: customer.customerNumber,
      status: 'suspended',
    });
    expect(response.text).not.toMatch(
      /Synthetic|Customer"|Example Street|1990-05-17|example\.test|\+972|\*{5}/,
    );
  });

  it('answers CUSTOMER_NOT_FOUND for an unknown customer', async () => {
    const actor = await admin.actorWith(['customers.manageStatus']);
    await expect(change(actor.token, newId(), 'suspended')).resolves.toBe('CUSTOMER_NOT_FOUND');
  });
});
