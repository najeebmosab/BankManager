/**
 * API-14 and API-16 to 22 on the real replica set (Stage 07): T-DOM-02 (open-account
 * block), T-DOM-03, T-DOM-04, T-DOM-11 (accounts), T-CON-01, T-SEC-22, T-FIN-20, the
 * permission matrix of every endpoint, OI-07 summaries, D7-04 acknowledgements, audit
 * (BR-AUD-01 to 03), and live permission checks. All data is synthetic.
 */
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { creditActiveAccount } from '../../modules/accounts/account.coordination.js';
import { AccountModel } from '../../modules/accounts/account.model.js';
import { createAccountService } from '../../modules/accounts/account.service.js';
import type { AuthenticatedActor } from '../../modules/auth/identity.js';
import {
  nextUpdatedAt,
  replaceCustomerStatus,
  touchActiveCustomer,
} from '../../modules/customers/customer.coordination.js';
import { EmployeeModel } from '../../modules/employees/employee.model.js';
import type { PermissionKey } from '../../modules/roles/permission-catalog.js';
import { readRoleAuthority } from '../../modules/roles/role.authority-reader.js';
import { odm, Types } from '../../shared/odm.js';
import { errorOf } from '../support/auth-requests.js';
import { administrationTools } from './support/administration.js';
import { type AuthApp, authData, startAuthApp } from './support/auth.js';
import {
  accountDocument,
  businessNumber,
  customerDocument,
  depositDocument,
  newId,
  type ObjectId,
  transferDocument,
} from './support/fixtures.js';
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

interface AccountBody {
  id: string;
  accountNumber: string;
  customerId?: string;
  customer?: { id: string; customerNumber: string; firstName: string; lastName: string };
  accountType?: string;
  balanceMinor?: number;
  currency?: string;
  status: string;
  createdAt?: string;
  updatedAt: string;
  closedAt?: string | null;
}

const dataOf = (response: { body: unknown }) => (response.body as { data: AccountBody }).data;
const listOf = (response: { body: unknown }) =>
  response.body as {
    data: AccountBody[];
    pagination: { page: number; pageSize: number; totalItems: number; totalPages: number };
  };

const ACCOUNT_KEYS = [
  'accountNumber',
  'accountType',
  'balanceMinor',
  'closedAt',
  'createdAt',
  'currency',
  'customerId',
  'id',
  'status',
  'updatedAt',
];
const ACKNOWLEDGEMENT_KEYS = ['accountNumber', 'id', 'status', 'updatedAt'];
/** Internals and personal customer data that no account answer may carry (OI-07). */
const FORBIDDEN_CONTENT =
  /openedBy|"version"|activityVersion|nationalId|"email"|"phone"|dateOfBirth|address|"__v"|"_id"/;

const accountAudits = () => data.raw('auditLogs').find({ entityType: 'Account' }).toArray();
const storedAccount = (id: ObjectId) => data.raw('accounts').findOne({ _id: id });
const storedCustomer = (id: ObjectId) => data.raw('customers').findOne({ _id: id });

async function insertCustomer(overrides: Record<string, unknown> = {}) {
  const customer = customerDocument(overrides);
  await data.raw('customers').insertOne(customer);
  return customer;
}

async function insertAccount(overrides: Record<string, unknown> = {}) {
  const status = (overrides['status'] ?? 'active') as string;
  const account = accountDocument({
    closedAt: status === 'closed' ? new Date('2026-02-01T10:00:00.000Z') : null,
    ...overrides,
  });
  await data.raw('accounts').insertOne(account);
  return account;
}

const open = (token: string, body: object) => admin.call('post', '/accounts', token, body);
const lifecycle = (token: string, id: ObjectId, change: 'freeze' | 'unfreeze' | 'close') =>
  admin.call('post', `/accounts/${id.toString()}/${change}`, token);

describe('the permission matrix of API-14 and API-16 to 22 (T-SEC-22)', () => {
  /** Each endpoint with the keys it needs. */
  const ENDPOINTS: readonly [string, readonly PermissionKey[]][] = [
    ['customer-accounts', ['customers.view', 'accounts.view']],
    ['list', ['accounts.view']],
    ['get', ['accounts.view']],
    ['open', ['accounts.create']],
    ['freeze', ['accounts.freeze']],
    ['unfreeze', ['accounts.unfreeze']],
    ['close', ['accounts.close']],
    ['history', ['accounts.view', 'transactions.view']],
  ];

  async function attempt(endpoint: string, token: string) {
    const customer = await insertCustomer();
    const status = endpoint === 'unfreeze' ? 'frozen' : 'active';
    const account = await insertAccount({ customerId: customer._id, status });
    const id = account._id.toString();
    switch (endpoint) {
      case 'customer-accounts':
        return admin.code('get', `/customers/${customer._id.toString()}/accounts`, token);
      case 'list':
        return admin.code('get', '/accounts', token);
      case 'get':
        return admin.code('get', `/accounts/${id}`, token);
      case 'open':
        return admin.code('post', '/accounts', token, {
          customerId: customer._id.toString(),
          accountType: 'current',
        });
      case 'history':
        return admin.code('get', `/accounts/${id}/transactions`, token);
      default:
        return admin.code('post', `/accounts/${id}/${endpoint}`, token);
    }
  }

  it.each(ENDPOINTS)('%s is allowed with exactly %s', async (endpoint, keys) => {
    const holder = await admin.actorWith(keys);
    await expect(attempt(endpoint, holder.token)).resolves.toBe('OK');
  });

  it.each(ENDPOINTS)(
    '%s is refused when any one of its keys is missing',
    async (endpoint, keys) => {
      for (const key of keys) {
        // Every other key of the catalog's account and customer groups, without this one.
        const others: PermissionKey[] = [
          'customers.view',
          'customers.create',
          'customers.update',
          'customers.manageStatus',
          'accounts.view',
          'accounts.create',
          'accounts.freeze',
          'accounts.unfreeze',
          'accounts.close',
          'transactions.view',
        ];
        const lacking = await admin.actorWith(others.filter((other) => other !== key));
        const accountsBefore = await data.raw('accounts').countDocuments();
        await expect(attempt(endpoint, lacking.token)).resolves.toBe('FORBIDDEN');
        // A refused request changes no account beyond the fixtures and audits nothing.
        const fixtures = await data.raw('accounts').find().toArray();
        expect(fixtures).toHaveLength(accountsBefore + 1);
        expect(fixtures.every((account) => account['version'] === 0)).toBe(true);
      }
      expect(await accountAudits()).toHaveLength(0);
    },
  );

  it('refuses every endpoint without a token', async () => {
    for (const [endpoint] of ENDPOINTS) {
      await expect(attempt(endpoint, 'not-a-token')).resolves.toBe('UNAUTHENTICATED');
    }
  });

  it('applies a permission removed from the role on the next request', async () => {
    const actor = await admin.actorWith(['accounts.view', 'accounts.freeze', 'accounts.unfreeze']);
    const account = await insertAccount();
    expect((await lifecycle(actor.token, account._id, 'freeze')).status).toBe(200);
    await data
      .raw('roles')
      .updateOne(
        { _id: actor.role._id },
        { $set: { permissionIds: data.ids(['accounts.view', 'accounts.freeze']) } },
      );
    expect(errorOf(await lifecycle(actor.token, account._id, 'unfreeze')).code).toBe('FORBIDDEN');
    expect(await storedAccount(account._id)).toMatchObject({ status: 'frozen' });
  });
});

describe('API-18 opening (T-DOM-03, BR-ACC-01, 02, BR-ID-01)', () => {
  it('opens an active zero-balance account with a generated number and an audit entry', async () => {
    const customer = await insertCustomer({ firstName: 'Dana', lastName: 'Levi' });
    const actor = await admin.actorWith(['accounts.create', 'accounts.view', 'customers.view']);
    const response = await open(actor.token, {
      customerId: customer._id.toString(),
      accountType: 'savings',
    });

    expect(response.status).toBe(201);
    const account = dataOf(response);
    expect(Object.keys(account).sort()).toStrictEqual([...ACCOUNT_KEYS, 'customer'].sort());
    expect(account).toMatchObject({
      accountType: 'savings',
      balanceMinor: 0,
      currency: 'ILS',
      status: 'active',
      closedAt: null,
      customerId: customer._id.toString(),
      customer: {
        id: customer._id.toString(),
        customerNumber: customer.customerNumber,
        firstName: 'Dana',
        lastName: 'Levi',
      },
    });
    expect(account.accountNumber).toMatch(/^ACC-[0-9A-HJKMNP-TV-Z]{8}$/);
    expect(response.text).not.toMatch(FORBIDDEN_CONTENT);

    const stored = await data.raw('accounts').findOne({ accountNumber: account.accountNumber });
    expect(stored).toMatchObject({
      balanceMinor: 0n,
      version: 0,
      openedBy: actor.employee._id,
      status: 'active',
    });

    // The customer's coordination field is written; its edit version is not (D7-06).
    const after = await storedCustomer(customer._id);
    expect(after?.['activityVersion']).toBe(1);
    expect(after?.['updatedAt']).toStrictEqual(customer.updatedAt);

    const [audit] = await accountAudits();
    expect(audit).toMatchObject({
      action: 'account.opened',
      entityId: stored?.['_id'],
      employeeId: actor.employee._id,
      changes: {
        accountNumber: { to: account.accountNumber },
        customerId: { to: customer._id.toHexString() },
        accountType: { to: 'savings' },
        status: { to: 'active' },
      },
    });
  });

  it('answers without the customer summary to an actor without customers.view (OI-07)', async () => {
    const customer = await insertCustomer();
    const actor = await admin.actorWith(['accounts.create', 'accounts.view']);
    const response = await open(actor.token, {
      customerId: customer._id.toString(),
      accountType: 'current',
    });
    expect(response.status).toBe(201);
    expect(Object.keys(dataOf(response)).sort()).toStrictEqual(ACCOUNT_KEYS);
  });

  it('answers only an acknowledgement to an actor without accounts.view (D7-04)', async () => {
    const customer = await insertCustomer();
    const actor = await admin.actorWith(['accounts.create', 'customers.view']);
    const response = await open(actor.token, {
      customerId: customer._id.toString(),
      accountType: 'current',
    });
    expect(response.status).toBe(201);
    expect(Object.keys(dataOf(response)).sort()).toStrictEqual(ACKNOWLEDGEMENT_KEYS);
    expect(response.text).not.toMatch(/balanceMinor|customerNumber|firstName/);
  });

  it.each(['suspended', 'inactive'] as const)(
    'refuses a %s customer with CUSTOMER_NOT_ACTIVE and writes nothing',
    async (status) => {
      const customer = await insertCustomer({ status });
      const actor = await admin.actorWith(['accounts.create']);
      const response = await open(actor.token, {
        customerId: customer._id.toString(),
        accountType: 'current',
      });
      expect(response.status).toBe(409);
      expect(errorOf(response).code).toBe('CUSTOMER_NOT_ACTIVE');
      expect(await data.raw('accounts').countDocuments()).toBe(0);
      expect(await storedCustomer(customer._id)).toStrictEqual(customer);
      expect(await accountAudits()).toHaveLength(0);
    },
  );

  it('refuses an unknown customer with CUSTOMER_NOT_FOUND', async () => {
    const actor = await admin.actorWith(['accounts.create']);
    const response = await open(actor.token, {
      customerId: newId().toString(),
      accountType: 'current',
    });
    expect(response.status).toBe(404);
    expect(errorOf(response).code).toBe('CUSTOMER_NOT_FOUND');
  });

  it.each([
    ['a balance', { balanceMinor: 100 }],
    ['a currency', { currency: 'ILS' }],
    ['a number', { accountNumber: 'ACC-00000001' }],
    ['a status', { status: 'frozen' }],
    ['an unknown type', { accountType: 'checking' }],
    ['an operator as customer', { customerId: { $ne: null } }],
  ])('refuses a body with %s', async (_name, change) => {
    const customer = await insertCustomer();
    const actor = await admin.actorWith(['accounts.create']);
    const response = await open(actor.token, {
      customerId: customer._id.toString(),
      accountType: 'current',
      ...change,
    });
    expect(response.status).toBe(400);
    expect(errorOf(response).code).toBe('VALIDATION_ERROR');
    expect(await data.raw('accounts').countDocuments()).toBe(0);
  });

  it('counts each concurrent opening exactly once (R7-B3)', async () => {
    const customer = await insertCustomer();
    const actor = await admin.actorWith(['accounts.create', 'accounts.view']);
    // All requests write the same session and customer, so some may exhaust the bounded
    // retries (BR-CON-06): each answer is a success or CONCURRENT_MODIFICATION, and the
    // stored state agrees with the successes exactly.
    const responses = await Promise.all(
      Array.from({ length: 6 }, () =>
        open(actor.token, { customerId: customer._id.toString(), accountType: 'current' }),
      ),
    );
    const opened = responses.filter((response) => response.status === 201);
    for (const response of responses.filter((candidate) => candidate.status !== 201)) {
      expect(errorOf(response).code).toBe('CONCURRENT_MODIFICATION');
    }
    expect(opened.length).toBeGreaterThanOrEqual(1);
    const numbers = new Set(opened.map((response) => dataOf(response).accountNumber));
    expect(numbers.size).toBe(opened.length);
    expect(await data.raw('accounts').countDocuments({ customerId: customer._id })).toBe(
      opened.length,
    );
    expect(await storedCustomer(customer._id)).toMatchObject({ activityVersion: opened.length });
    expect(await data.audits('account.opened')).toHaveLength(opened.length);
  });
});

describe('opening versus customer deactivation (T-CON-01, BR-CON-02, T-DOM-02)', () => {
  it('opens no account for a customer whose deactivation commits during the opening', async () => {
    const customer = await insertCustomer();
    const actor = await admin.actorWith(['accounts.create']);
    // A deactivation holds an uncommitted write to the customer: the opening's snapshot
    // still shows an active customer, so only the write conflict and the rerun of the body
    // can refuse it.
    const competing = await odm.connection.startSession();
    competing.startTransaction();
    expect(
      await replaceCustomerStatus(
        customer._id,
        'active',
        'inactive',
        competing,
        nextUpdatedAt(customer.updatedAt, new Date()),
      ),
    ).toBe(true);
    const opening = open(actor.token, {
      customerId: customer._id.toString(),
      accountType: 'current',
    }).then((response) => response);
    await new Promise((resolve) => setTimeout(resolve, 150));
    await competing.commitTransaction();
    await competing.endSession();

    // The rerun sees the inactive customer, unless the bounded retries (BR-CON-06) ended
    // first: either refusal is correct, and no account exists.
    const response = await opening;
    expect(response.status).toBe(409);
    expect(errorOf(response).code).toMatch(/^(CUSTOMER_NOT_ACTIVE|CONCURRENT_MODIFICATION)$/);
    expect(await data.raw('accounts').countDocuments()).toBe(0);
    expect(await accountAudits()).toHaveLength(0);
  });

  it('refuses a deactivation when an opening commits during it', async () => {
    const customer = await insertCustomer();
    const actor = await admin.actorWith(['customers.manageStatus']);
    // An opening holds its uncommitted writes: the coordination field and the account.
    const competing = await odm.connection.startSession();
    competing.startTransaction();
    expect(await touchActiveCustomer(customer._id, competing)).toBe(true);
    await AccountModel.create([accountDocument({ customerId: customer._id })], {
      session: competing,
    });
    const deactivating = admin
      .call('patch', `/customers/${customer._id.toString()}/status`, actor.token, {
        status: 'inactive',
      })
      .then((response) => response);
    await new Promise((resolve) => setTimeout(resolve, 150));
    await competing.commitTransaction();
    await competing.endSession();

    const response = await deactivating;
    expect(response.status).toBe(409);
    expect(errorOf(response).code).toMatch(
      /^(CUSTOMER_HAS_OPEN_ACCOUNTS|CONCURRENT_MODIFICATION)$/,
    );
    expect(await storedCustomer(customer._id)).toMatchObject({ status: 'active' });
  });

  it('never leaves an inactive customer with an open account under concurrent requests', async () => {
    const opener = await admin.actorWith(['accounts.create']);
    const manager = await admin.actorWith(['customers.manageStatus']);
    for (let round = 0; round < 6; round += 1) {
      const customer = await insertCustomer();
      const [opened, deactivated] = await Promise.all([
        open(opener.token, { customerId: customer._id.toString(), accountType: 'savings' }),
        admin.call('patch', `/customers/${customer._id.toString()}/status`, manager.token, {
          status: 'inactive',
        }),
      ]);
      // Exactly one of the two succeeds, and the invariant holds either way.
      expect([opened.status === 201, deactivated.status === 200].filter(Boolean)).toHaveLength(1);
      const finalCustomer = await storedCustomer(customer._id);
      const open_ = await data
        .raw('accounts')
        .countDocuments({ customerId: customer._id, status: { $in: ['active', 'frozen'] } });
      if (finalCustomer?.['status'] === 'inactive') expect(open_).toBe(0);
      else expect(open_).toBe(1);
    }
  });

  it('deactivates a customer whose accounts are all closed, and blocks one with a frozen account', async () => {
    const manager = await admin.actorWith(['customers.manageStatus']);
    const closedOnly = await insertCustomer();
    await insertAccount({ customerId: closedOnly._id, status: 'closed' });
    expect(
      await admin.code('patch', `/customers/${closedOnly._id.toString()}/status`, manager.token, {
        status: 'inactive',
      }),
    ).toBe('OK');
    const frozen = await insertCustomer();
    await insertAccount({ customerId: frozen._id, status: 'frozen' });
    expect(
      await admin.code('patch', `/customers/${frozen._id.toString()}/status`, manager.token, {
        status: 'inactive',
      }),
    ).toBe('CUSTOMER_HAS_OPEN_ACCOUNTS');
  });
});

describe('API-19 to 21 lifecycle (T-DOM-04, BR-ACC-03 to 05, 07)', () => {
  const LIFECYCLE_KEYS: readonly PermissionKey[] = [
    'accounts.view',
    'accounts.freeze',
    'accounts.unfreeze',
    'accounts.close',
  ];

  it('freezes, unfreezes, and closes with an audit entry and a version per change', async () => {
    const actor = await admin.actorWith(LIFECYCLE_KEYS);
    const account = await insertAccount();

    const frozen = await lifecycle(actor.token, account._id, 'freeze');
    expect(frozen.status).toBe(200);
    expect(dataOf(frozen)).toMatchObject({ status: 'frozen', closedAt: null });
    expect(frozen.text).not.toMatch(FORBIDDEN_CONTENT);
    const active = await lifecycle(actor.token, account._id, 'unfreeze');
    expect(dataOf(active)).toMatchObject({ status: 'active' });
    app.clock.advance(60_000);
    const start = app.clock.now().getTime();
    const closed = await lifecycle(actor.token, account._id, 'close');
    const end = app.clock.now().getTime();
    expect(closed.status).toBe(200);
    expect(dataOf(closed)).toMatchObject({ status: 'closed', balanceMinor: 0 });
    // `closedAt` comes from the service clock, during the request.
    const closedAt = new Date(dataOf(closed).closedAt ?? '').getTime();
    expect(closedAt).toBeGreaterThanOrEqual(start);
    expect(closedAt).toBeLessThanOrEqual(end);

    expect(await storedAccount(account._id)).toMatchObject({ status: 'closed', version: 3 });
    const audits = await accountAudits();
    expect(audits.map((entry): unknown[] => [entry['action'], entry['changes']])).toStrictEqual([
      ['account.frozen', { status: { from: 'active', to: 'frozen' } }],
      ['account.unfrozen', { status: { from: 'frozen', to: 'active' } }],
      ['account.closed', { status: { from: 'active', to: 'closed' } }],
    ]);
    expect(audits.every((entry) => String(entry['entityId']) === String(account._id))).toBe(true);
  });

  it.each([
    ['freeze', 'frozen', 'The account is already frozen.'],
    ['freeze', 'closed', 'A closed account cannot be changed.'],
    ['unfreeze', 'active', 'The account is not frozen.'],
    ['unfreeze', 'closed', 'A closed account cannot be changed.'],
    ['close', 'frozen', 'A frozen account must be unfrozen before it is closed.'],
    ['close', 'closed', 'A closed account cannot be changed.'],
  ] as const)(
    'refuses %s on a %s account with INVALID_STATUS_TRANSITION',
    async (change, status, message) => {
      const actor = await admin.actorWith(LIFECYCLE_KEYS);
      const account = await insertAccount({ status });
      const response = await lifecycle(actor.token, account._id, change);
      expect(response.status).toBe(409);
      expect(errorOf(response)).toMatchObject({ code: 'INVALID_STATUS_TRANSITION', message });
      expect(await storedAccount(account._id)).toStrictEqual(account);
      expect(await accountAudits()).toHaveLength(0);
    },
  );

  it('refuses to close a frozen account with a balance as a status error first (R7-B12)', async () => {
    const actor = await admin.actorWith(LIFECYCLE_KEYS);
    const account = await insertAccount({ status: 'frozen', balanceMinor: 700n });
    const response = await lifecycle(actor.token, account._id, 'close');
    expect(errorOf(response).code).toBe('INVALID_STATUS_TRANSITION');
    expect(await storedAccount(account._id)).toStrictEqual(account);
  });

  it('refuses to close a non-zero balance with ACCOUNT_BALANCE_NOT_ZERO (T-FIN-20)', async () => {
    const actor = await admin.actorWith(LIFECYCLE_KEYS);
    // A test fixture inserts the non-zero balance; no endpoint can (12, Stage 07).
    const account = await insertAccount({ balanceMinor: 1n });
    const response = await lifecycle(actor.token, account._id, 'close');
    expect(response.status).toBe(409);
    expect(errorOf(response).code).toBe('ACCOUNT_BALANCE_NOT_ZERO');
    // The message names no balance (10 §6).
    expect(response.text).not.toMatch(/"1"|0\.01|balanceMinor/);
    expect(await storedAccount(account._id)).toStrictEqual(account);
    expect(await accountAudits()).toHaveLength(0);
  });

  it.each(['suspended', 'inactive'] as const)(
    'does not consult the customer status: a %s customer’s account changes (OI-11, D7-01)',
    async (customerStatus) => {
      const actor = await admin.actorWith(LIFECYCLE_KEYS);
      const customer = await insertCustomer({ status: customerStatus });
      const account = await insertAccount({ customerId: customer._id });
      expect((await lifecycle(actor.token, account._id, 'freeze')).status).toBe(200);
      expect((await lifecycle(actor.token, account._id, 'unfreeze')).status).toBe(200);
      expect((await lifecycle(actor.token, account._id, 'close')).status).toBe(200);
      expect(await storedCustomer(customer._id)).toStrictEqual(customer);
    },
  );

  it('answers an acknowledgement without accounts.view (D7-04)', async () => {
    const actor = await admin.actorWith(['accounts.freeze']);
    const account = await insertAccount();
    const response = await lifecycle(actor.token, account._id, 'freeze');
    expect(response.status).toBe(200);
    expect(Object.keys(dataOf(response)).sort()).toStrictEqual(ACKNOWLEDGEMENT_KEYS);
  });

  it('refuses a body on a status change, and an unknown account', async () => {
    const actor = await admin.actorWith(LIFECYCLE_KEYS);
    const account = await insertAccount();
    const withBody = await admin.call(
      'post',
      `/accounts/${account._id.toString()}/freeze`,
      actor.token,
      { status: 'frozen' },
    );
    expect(errorOf(withBody).code).toBe('VALIDATION_ERROR');
    expect(await storedAccount(account._id)).toStrictEqual(account);
    const missing = await lifecycle(actor.token, newId(), 'freeze');
    expect(missing.status).toBe(404);
    expect(errorOf(missing).code).toBe('ACCOUNT_NOT_FOUND');
    expect(errorOf(await admin.call('post', '/accounts/not-an-id/close', actor.token)).code).toBe(
      'VALIDATION_ERROR',
    );
  });

  it('applies exactly one of concurrent freezes', async () => {
    const actor = await admin.actorWith(LIFECYCLE_KEYS);
    const account = await insertAccount();
    const responses = await Promise.all(
      Array.from({ length: 4 }, () => lifecycle(actor.token, account._id, 'freeze')),
    );
    expect(responses.filter((response) => response.status === 200)).toHaveLength(1);
    for (const response of responses.filter((candidate) => candidate.status !== 200)) {
      expect(errorOf(response).code).toMatch(/INVALID_STATUS_TRANSITION|CONCURRENT_MODIFICATION/);
    }
    expect(await storedAccount(account._id)).toMatchObject({ status: 'frozen', version: 1 });
    expect(await data.audits('account.frozen')).toHaveLength(1);
  });

  it('refuses a closure when a balance change commits during it (BR-CON-03)', async () => {
    const actor = await admin.actorWith(LIFECYCLE_KEYS);
    const account = await insertAccount();
    const competing = await odm.connection.startSession();
    competing.startTransaction();
    expect(await creditActiveAccount(account._id, 500, competing)).toBeDefined();
    const closing = lifecycle(actor.token, account._id, 'close').then((response) => response);
    await new Promise((resolve) => setTimeout(resolve, 150));
    await competing.commitTransaction();
    await competing.endSession();

    const response = await closing;
    expect(errorOf(response).code).toMatch(/^(ACCOUNT_BALANCE_NOT_ZERO|CONCURRENT_MODIFICATION)$/);
    expect(await accountAudits()).toHaveLength(0);
    expect(await storedAccount(account._id)).toMatchObject({
      status: 'active',
      balanceMinor: 500n,
    });
  });

  it('keeps a frozen account from any balance change after a freeze commits (BR-CON-03)', async () => {
    const actor = await admin.actorWith(LIFECYCLE_KEYS);
    const account = await insertAccount();
    expect((await lifecycle(actor.token, account._id, 'freeze')).status).toBe(200);
    const session = await odm.connection.startSession();
    try {
      session.startTransaction();
      expect(await creditActiveAccount(account._id, 500, session)).toBeUndefined();
      await session.abortTransaction();
    } finally {
      await session.endSession();
    }
  });
});

describe('the live re-check inside each mutation transaction (I-03)', () => {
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

  const service = () => createAccountService({ now: app.clock.now });

  it('refuses an opening and a freeze whose permission is removed before the transaction', async () => {
    const customer = await insertCustomer();
    const account = await insertAccount();
    const { actor, requester } = await loadedRequester(['accounts.create', 'accounts.freeze']);
    await data
      .raw('roles')
      .updateOne({ _id: actor.role._id }, { $set: { permissionIds: data.ids(['accounts.view']) } });

    await expect(
      service().open(requester, customer._id, 'current', 'request-live-1'),
    ).rejects.toMatchObject({ code: 'FORBIDDEN' });
    await expect(
      service().changeStatus(requester, account._id, 'freeze', 'request-live-2'),
    ).rejects.toMatchObject({ code: 'FORBIDDEN' });
    expect(await data.raw('accounts').countDocuments()).toBe(1);
    expect(await storedAccount(account._id)).toStrictEqual(account);
    expect(await accountAudits()).toHaveLength(0);
  });

  it('judges the answer form on the permissions read in the transaction (D7-04)', async () => {
    const account = await insertAccount();
    const { actor, requester } = await loadedRequester(['accounts.freeze']);
    // accounts.view is added after the guards ran: the transaction sees it.
    await data
      .raw('roles')
      .updateOne(
        { _id: actor.role._id },
        { $set: { permissionIds: data.ids(['accounts.freeze', 'accounts.view']) } },
      );
    const answer = await service().changeStatus(requester, account._id, 'freeze', 'request-3');
    expect(Object.keys(answer).sort()).toStrictEqual(ACCOUNT_KEYS);
  });

  it('refuses mutations whose session is revoked after the guards ran (R7-B4)', async () => {
    const customer = await insertCustomer();
    const account = await insertAccount();
    const { actor, requester } = await loadedRequester(['accounts.create', 'accounts.close']);
    await data
      .raw('sessions')
      .updateOne(
        { _id: new Types.ObjectId(actor.sessionId) },
        { $set: { revokedAt: new Date(), revokedReason: 'logout' } },
      );
    await expect(
      service().open(requester, customer._id, 'current', 'request-revoked-1'),
    ).rejects.toMatchObject({ code: 'SESSION_REVOKED' });
    await expect(
      service().changeStatus(requester, account._id, 'close', 'request-revoked-2'),
    ).rejects.toMatchObject({ code: 'SESSION_REVOKED' });
    expect(await data.raw('accounts').countDocuments()).toBe(1);
    expect(await storedAccount(account._id)).toStrictEqual(account);
    expect(await storedCustomer(customer._id)).toStrictEqual(customer);
    expect(await accountAudits()).toHaveLength(0);
  });
});

describe('API-16 and API-17 reads (T-DOM-11, OI-07)', () => {
  async function seedAccounts() {
    const first = await insertCustomer({ firstName: 'Avi', lastName: 'Cohen' });
    const second = await insertCustomer({ firstName: 'Noa', lastName: 'Mizrahi' });
    const base = new Date('2026-03-01T08:00:00.000Z').getTime();
    const specs = [
      { customerId: first._id, accountType: 'current', status: 'active', balanceMinor: 300n },
      { customerId: first._id, accountType: 'savings', status: 'frozen', balanceMinor: 100n },
      { customerId: second._id, accountType: 'current', status: 'closed', balanceMinor: 0n },
      { customerId: second._id, accountType: 'savings', status: 'active', balanceMinor: 300n },
      { customerId: second._id, accountType: 'current', status: 'active', balanceMinor: 0n },
    ];
    const accounts = [];
    for (const [index, spec] of specs.entries()) {
      accounts.push(
        await insertAccount({
          ...spec,
          accountNumber: businessNumber('ACC', 7000 + index),
          createdAt: new Date(base + index * 60_000),
          updatedAt: new Date(base + index * 60_000),
        }),
      );
    }
    return { first, second, accounts };
  }

  const numbers = (response: { body: unknown }) =>
    listOf(response).data.map((account) => account.accountNumber);

  it('lists newest first with totals, and the summary only with customers.view', async () => {
    const { accounts } = await seedAccounts();
    const viewer = await admin.actorWith(['accounts.view', 'customers.view']);
    const response = await admin.call('get', '/accounts?pageSize=2', viewer.token);
    expect(listOf(response).pagination).toStrictEqual({
      page: 1,
      pageSize: 2,
      totalItems: 5,
      totalPages: 3,
    });
    expect(numbers(response)).toStrictEqual(
      [accounts[4], accounts[3]].map((a) => a?.accountNumber),
    );
    expect(listOf(response).data[0]?.customer).toStrictEqual({
      id: String(accounts[4]?.customerId),
      customerNumber: expect.stringMatching(/^CUS-/) as unknown,
      firstName: 'Noa',
      lastName: 'Mizrahi',
    });
    expect(response.text).not.toMatch(FORBIDDEN_CONTENT);

    const accountsOnly = await admin.actorWith(['accounts.view']);
    const plain = await admin.call('get', '/accounts', accountsOnly.token);
    expect(listOf(plain).data.every((account) => account.customer === undefined)).toBe(true);
    expect(plain.text).not.toMatch(/firstName|customerNumber/);
  });

  it('filters by status, type, customer, and number prefix', async () => {
    const { first, accounts } = await seedAccounts();
    const viewer = await admin.actorWith(['accounts.view']);
    const query = async (parameters: string) =>
      numbers(
        await admin.call(
          'get',
          `/accounts?${parameters}&sort=accountNumber&order=asc`,
          viewer.token,
        ),
      );
    const all = accounts.map((account) => account.accountNumber);

    await expect(query('status=active')).resolves.toStrictEqual([all[0], all[3], all[4]]);
    await expect(query('accountType=savings')).resolves.toStrictEqual([all[1], all[3]]);
    await expect(query(`customerId=${first._id.toString()}`)).resolves.toStrictEqual([
      all[0],
      all[1],
    ]);
    await expect(query('status=active&accountType=current')).resolves.toStrictEqual([
      all[0],
      all[4],
    ]);
    // The prefix is matched case-insensitively and anchored at the start.
    await expect(query('search=acc-0000700')).resolves.toStrictEqual(all);
    await expect(query('search=ACC-00007003')).resolves.toStrictEqual([all[3]]);
    await expect(query('search=00007003')).resolves.toStrictEqual([]);
    // Expression characters match themselves only.
    await expect(query(`search=${encodeURIComponent('ACC-.*')}`)).resolves.toStrictEqual([]);
    await expect(query(`search=${encodeURIComponent('ß')}`)).resolves.toStrictEqual([]);
  });

  it('sorts deterministically by number, balance, and creation', async () => {
    const { accounts } = await seedAccounts();
    const viewer = await admin.actorWith(['accounts.view']);
    const all = accounts.map((account) => account.accountNumber);
    const sorted = async (parameters: string) =>
      numbers(await admin.call('get', `/accounts?${parameters}`, viewer.token));

    await expect(sorted('sort=accountNumber')).resolves.toStrictEqual(all);
    await expect(sorted('sort=accountNumber&order=desc')).resolves.toStrictEqual(
      [...all].reverse(),
    );
    await expect(sorted('sort=createdAt&order=asc')).resolves.toStrictEqual(all);
    // Equal balances are ordered by `_id`, which follows insertion here.
    await expect(sorted('sort=balanceMinor')).resolves.toStrictEqual([
      all[2],
      all[4],
      all[1],
      all[0],
      all[3],
    ]);
    await expect(sorted('sort=balanceMinor&order=desc')).resolves.toStrictEqual([
      all[3],
      all[0],
      all[1],
      all[4],
      all[2],
    ]);
    // Paging an order never repeats or skips an account.
    const pages = [];
    for (let page = 1; page <= 3; page += 1) {
      pages.push(...(await sorted(`sort=balanceMinor&pageSize=2&page=${String(page)}`)));
    }
    expect(pages).toStrictEqual(await sorted('sort=balanceMinor'));
  });

  it.each([
    'sort=customerId',
    'status=open',
    'accountType=checking',
    'customerId=123',
    'pageSize=101',
    'search[$ne]=x',
    'from=2026-01-01',
    'unknown=1',
  ])('refuses the query %s', async (parameters) => {
    const viewer = await admin.actorWith(['accounts.view']);
    expect(errorOf(await admin.call('get', `/accounts?${parameters}`, viewer.token)).code).toBe(
      'VALIDATION_ERROR',
    );
  });

  it('views one account, with the summary only with customers.view', async () => {
    const { accounts } = await seedAccounts();
    const account = accounts[1];
    if (account === undefined) throw new Error('The test account is missing.');
    const both = await admin.actorWith(['accounts.view', 'customers.view']);
    const detail = await admin.call('get', `/accounts/${account._id.toString()}`, both.token);
    expect(dataOf(detail)).toMatchObject({
      accountNumber: account.accountNumber,
      status: 'frozen',
      balanceMinor: 100,
      customer: { firstName: 'Avi', lastName: 'Cohen' },
    });
    const only = await admin.actorWith(['accounts.view']);
    const plain = await admin.call('get', `/accounts/${account._id.toString()}`, only.token);
    expect(Object.keys(dataOf(plain)).sort()).toStrictEqual(ACCOUNT_KEYS);
    const missing = await admin.call('get', `/accounts/${newId().toString()}`, only.token);
    expect(missing.status).toBe(404);
    expect(errorOf(missing).code).toBe('ACCOUNT_NOT_FOUND');
  });

  it('returns the largest balance exactly (D7-03)', async () => {
    const viewer = await admin.actorWith(['accounts.view']);
    const account = await insertAccount({ balanceMinor: 1_000_000_000n });
    const response = await admin.call('get', `/accounts/${account._id.toString()}`, viewer.token);
    expect(dataOf(response).balanceMinor).toBe(1_000_000_000);
  });
});

describe('API-14 customer accounts (BR-RBAC-08)', () => {
  it("lists one customer's accounts with the status filter", async () => {
    const customer = await insertCustomer();
    const other = await insertCustomer();
    const active = await insertAccount({
      customerId: customer._id,
      createdAt: new Date('2026-03-02T08:00:00.000Z'),
    });
    const frozen = await insertAccount({
      customerId: customer._id,
      status: 'frozen',
      createdAt: new Date('2026-03-03T08:00:00.000Z'),
    });
    await insertAccount({ customerId: other._id });
    const viewer = await admin.actorWith(['customers.view', 'accounts.view']);
    const path = `/customers/${customer._id.toString()}/accounts`;

    const all = listOf(await admin.call('get', path, viewer.token));
    expect(all.data.map((account) => account.id)).toStrictEqual([
      frozen._id.toString(),
      active._id.toString(),
    ]);
    expect(all.pagination.totalItems).toBe(2);
    expect(all.data[0]?.customer?.id).toBe(customer._id.toString());
    const onlyFrozen = listOf(await admin.call('get', `${path}?status=frozen`, viewer.token));
    expect(onlyFrozen.data.map((account) => account.id)).toStrictEqual([frozen._id.toString()]);

    expect(errorOf(await admin.call('get', `${path}?search=ACC`, viewer.token)).code).toBe(
      'VALIDATION_ERROR',
    );
    const missing = await admin.call(
      'get',
      `/customers/${newId().toString()}/accounts`,
      viewer.token,
    );
    expect(missing.status).toBe(404);
    expect(errorOf(missing).code).toBe('CUSTOMER_NOT_FOUND');
  });
});

describe('API-22 account history (D7-09, BR-ACC-06)', () => {
  it('lists the movements of one account with references and without internals', async () => {
    const performer = await admin.actorWith(['accounts.view', 'transactions.view']);
    const account = await insertAccount({ status: 'closed' });
    const other = await insertAccount();
    const unrelated = await insertAccount();
    const deposit = depositDocument({
      destinationAccountId: account._id,
      balanceSnapshots: [{ accountId: account._id, beforeMinor: 0n, afterMinor: 500n }],
      performedBy: performer.employee._id,
      createdAt: new Date('2026-03-01T08:00:00.000Z'),
    });
    const transfer = transferDocument({
      sourceAccountId: account._id,
      destinationAccountId: other._id,
      amountMinor: 500n,
      balanceSnapshots: [
        { accountId: account._id, beforeMinor: 500n, afterMinor: 0n },
        { accountId: other._id, beforeMinor: 0n, afterMinor: 500n },
      ],
      performedBy: performer.employee._id,
      createdAt: new Date('2026-03-02T08:00:00.000Z'),
    });
    const elsewhere = depositDocument({
      destinationAccountId: unrelated._id,
      balanceSnapshots: [{ accountId: unrelated._id, beforeMinor: 0n, afterMinor: 500n }],
      performedBy: performer.employee._id,
    });
    await data.raw('transactions').insertMany([deposit, transfer, elsewhere]);

    const path = `/accounts/${account._id.toString()}/transactions`;
    const response = await admin.call('get', path, performer.token);
    expect(response.status).toBe(200);
    const page = response.body as { data: Record<string, unknown>[]; pagination: object };
    expect(page.data.map((entry) => entry['id'])).toStrictEqual([
      transfer._id.toString(),
      deposit._id.toString(),
    ]);
    expect(page.data[0]).toStrictEqual({
      id: transfer._id.toString(),
      transactionNumber: transfer.transactionNumber,
      type: 'transfer',
      source: { id: account._id.toString(), accountNumber: account.accountNumber },
      destination: { id: other._id.toString(), accountNumber: other.accountNumber },
      amountMinor: 500,
      currency: 'ILS',
      description: transfer.description,
      balanceSnapshots: [
        { accountId: account._id.toString(), beforeMinor: 500, afterMinor: 0 },
        { accountId: other._id.toString(), beforeMinor: 0, afterMinor: 500 },
      ],
      performedBy: {
        id: performer.employee._id.toString(),
        employeeNumber: performer.employee.employeeNumber,
        firstName: performer.employee.firstName,
        lastName: performer.employee.lastName,
      },
      createdAt: '2026-03-02T08:00:00.000Z',
    });
    expect(response.text).not.toMatch(/idempotencyKey|requestFingerprint|"email"|roleId/);

    const deposits = response.body as { data: unknown[] };
    expect(deposits.data).toHaveLength(2);
    const typed = await admin.call('get', `${path}?type=deposit`, performer.token);
    expect((typed.body as { data: { id: string }[] }).data.map((entry) => entry.id)).toStrictEqual([
      deposit._id.toString(),
    ]);
    const dated = await admin.call('get', `${path}?from=2026-03-02&to=2026-03-02`, performer.token);
    expect((dated.body as { data: { id: string }[] }).data.map((entry) => entry.id)).toStrictEqual([
      transfer._id.toString(),
    ]);
    const oldest = await admin.call('get', `${path}?sort=createdAt&order=asc`, performer.token);
    expect((oldest.body as { data: { id: string }[] }).data[0]?.id).toBe(deposit._id.toString());

    for (const parameters of ['search=TRX', 'from=2026-03-03&to=2026-03-02', 'type=fee']) {
      expect(errorOf(await admin.call('get', `${path}?${parameters}`, performer.token)).code).toBe(
        'VALIDATION_ERROR',
      );
    }
    const missing = await admin.call(
      'get',
      `/accounts/${newId().toString()}/transactions`,
      performer.token,
    );
    expect(errorOf(missing).code).toBe('ACCOUNT_NOT_FOUND');
  });

  it('answers an empty page for an account without movements', async () => {
    const viewer = await admin.actorWith(['accounts.view', 'transactions.view']);
    const account = await insertAccount();
    const response = await admin.call(
      'get',
      `/accounts/${account._id.toString()}/transactions`,
      viewer.token,
    );
    expect(response.body).toStrictEqual({
      success: true,
      data: [],
      pagination: { page: 1, pageSize: 20, totalItems: 0, totalPages: 0 },
    });
  });
});
