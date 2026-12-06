import { describe, expect, it } from 'vitest';
import { Types } from '../../shared/odm.js';
import {
  type AuditEntry,
  AuditWriteError,
  buildAuditRecord,
  type TransactionalAuditAction,
} from './audit-writer.js';

const employee = new Types.ObjectId();
const sessionId = new Types.ObjectId();
const role = new Types.ObjectId();
const customer = new Types.ObjectId();
const account = new Types.ObjectId();
const transaction = new Types.ObjectId();
const operation = new Types.ObjectId();

type Actor = 'self' | 'other' | 'none';

/** Hand-written from plan 4.1 and BR-AUD: the entity and actor of each action. */
const EXPECTED: Readonly<
  Record<
    TransactionalAuditAction,
    readonly [
      (
        | 'Session'
        | 'Role'
        | 'Employee'
        | 'Customer'
        | 'Account'
        | 'Transaction'
        | 'FinancialOperation'
        | 'settings'
      ),
      Actor,
    ]
  >
> = {
  'auth.login.succeeded': ['Employee', 'self'],
  'auth.logout': ['Session', 'other'],
  'auth.refresh.reuse_detected': ['Session', 'other'],
  'auth.password.changed': ['Employee', 'self'],
  'auth.password.reset_requested': ['Employee', 'none'],
  'auth.password.reset': ['Employee', 'none'],
  'auth.account.activated': ['Employee', 'none'],
  'profile.updated': ['Employee', 'self'],
  'employee.created': ['Employee', 'none'],
  // Stage 05 administration: an administrator acts on another employee or a role.
  'employee.updated': ['Employee', 'other'],
  'employee.status_changed': ['Employee', 'other'],
  'employee.role_changed': ['Employee', 'other'],
  // Stage 06 customers: the customer is the entity (OI-16).
  'customer.created': ['Customer', 'other'],
  'customer.updated': ['Customer', 'other'],
  'customer.status_changed': ['Customer', 'other'],
  // Stage 07 accounts: the account is the entity (OI-16, D7-07).
  'account.opened': ['Account', 'other'],
  'account.frozen': ['Account', 'other'],
  'account.unfrozen': ['Account', 'other'],
  'account.closed': ['Account', 'other'],
  // Stage 08 money: the ledger record is the entity; a cancellation names the operation.
  'transaction.deposit': ['Transaction', 'other'],
  'transaction.withdrawal': ['Transaction', 'other'],
  'transaction.transfer': ['Transaction', 'other'],
  'transaction.cancelled': ['FinancialOperation', 'other'],
  'role.created': ['Role', 'other'],
  'role.updated': ['Role', 'other'],
  'role.deleted': ['Role', 'other'],
  // Stage 10: the settings record has no ObjectId, so its entries have a null entity ID.
  'settings.updated': ['settings', 'other'],
};

const ENTITY_IDS: Readonly<
  Record<
    | 'Session'
    | 'Role'
    | 'Employee'
    | 'Customer'
    | 'Account'
    | 'Transaction'
    | 'FinancialOperation'
    | 'settings',
    InstanceType<typeof Types.ObjectId> | null
  >
> = {
  Customer: customer,
  Account: account,
  Transaction: transaction,
  FinancialOperation: operation,
  Session: sessionId,
  Role: role,
  Employee: employee,
  settings: null,
};
const ACTIONS = Object.keys(EXPECTED) as TransactionalAuditAction[];

function entry(action: TransactionalAuditAction, changes: Partial<AuditEntry> = {}): AuditEntry {
  const [entityType, actor] = EXPECTED[action];
  const entityId = ENTITY_IDS[entityType];
  return {
    action,
    actorId: actor === 'none' ? null : employee,
    entityId,
    requestId: 'request-1',
    ...changes,
  };
}

const refused = (candidate: AuditEntry) => {
  expect(() => buildAuditRecord(candidate)).toThrow(AuditWriteError);
};

const CREDENTIAL_LIKE = [
  'password',
  'passwordHash',
  'newPassword',
  'currentPassword',
  'token',
  'tokenHash',
  'refreshToken',
  'accessToken',
  'credentialToken',
  'cookie',
  'authorization',
  'resetLink',
  'activationLink',
  'secret',
  'idempotencyKey',
];

describe('T-SEC-26 audit entries of each Stage 04 and 05 action', () => {
  it.each(ACTIONS)('builds %s with its entity, actor, and null changes', (action) => {
    const [entityType, actor] = EXPECTED[action];
    expect(buildAuditRecord(entry(action))).toStrictEqual({
      employeeId: actor === 'none' ? null : employee,
      action,
      entityType,
      entityId: ENTITY_IDS[entityType],
      changes: null,
      requestId: 'request-1',
    });
  });

  it.each(ACTIONS)('refuses a credential-like or unknown field for %s', (action) => {
    for (const field of [...CREDENTIAL_LIKE, 'note', 'constructor', '__proto__', 'lastLoginAt']) {
      const changes = Object.fromEntries([[field, { to: 'synthetic' }]]);
      refused(entry(action, { changes }));
    }
  });

  it('accepts identifiers as hexadecimal strings as well', () => {
    const record = buildAuditRecord(
      entry('profile.updated', {
        actorId: employee.toHexString(),
        entityId: employee.toHexString(),
      }),
    );
    expect(record.employeeId).toStrictEqual(employee);
    expect(record.entityId).toStrictEqual(employee);
  });

  it.each(['', 'abc', 'a'.repeat(12), 'A'.repeat(24), 'z'.repeat(24)])(
    'refuses the identifier "%s"',
    (value) => {
      refused(entry('auth.password.reset', { entityId: value }));
      refused(entry('auth.logout', { actorId: value }));
    },
  );

  it.each(['', 'with space', 'a'.repeat(101), 'a/b'])('refuses the request ID "%s"', (id) => {
    refused(entry('auth.logout', { requestId: id }));
  });

  it.each<[TransactionalAuditAction, AuditEntry['actorId']]>([
    ['auth.login.succeeded', null],
    ['auth.login.succeeded', role],
    ['auth.logout', null],
    ['auth.refresh.reuse_detected', null],
    ['auth.password.changed', null],
    ['auth.password.changed', role],
    ['auth.password.reset_requested', employee],
    ['auth.password.reset', employee],
    ['auth.account.activated', employee],
    ['profile.updated', role],
    ['employee.updated', null],
    ['employee.status_changed', null],
    ['employee.role_changed', null],
    ['customer.created', null],
    ['customer.updated', null],
    ['customer.status_changed', null],
    ['account.opened', null],
    ['account.frozen', null],
    ['account.unfrozen', null],
    ['account.closed', null],
    ['role.created', null],
    ['role.updated', null],
    ['role.deleted', null],
  ])('refuses %s with an unfitting actor (%s)', (action, actorId) => {
    refused(entry(action, { actorId }));
  });

  it('records customer names and status, and every personal field only as redacted', () => {
    expect(
      buildAuditRecord(
        entry('customer.created', {
          changes: {
            customerNumber: { to: 'CUS-0000000A' },
            firstName: { to: 'Synthetic' },
            lastName: { to: 'Customer' },
            status: { to: 'active' },
            nationalId: { to: '100000001' },
            email: { to: 'customer@example.test' },
            phone: { to: '+972500000000' },
            dateOfBirth: { to: '1990-05-17' },
            address: { to: '1 Example Street' },
          },
        }),
      ).changes,
    ).toStrictEqual({
      customerNumber: { to: 'CUS-0000000A' },
      firstName: { to: 'Synthetic' },
      lastName: { to: 'Customer' },
      status: { to: 'active' },
      nationalId: '[REDACTED]',
      email: '[REDACTED]',
      phone: '[REDACTED]',
      dateOfBirth: '[REDACTED]',
      address: '[REDACTED]',
    });
    const updated = buildAuditRecord(
      entry('customer.updated', {
        changes: {
          firstName: { from: 'Old', to: 'New' },
          nationalId: { from: '100000001', to: '100000002' },
          address: { from: '1 Example Street', to: '2 Example Street' },
        },
      }),
    );
    expect(updated.changes).toStrictEqual({
      firstName: { from: 'Old', to: 'New' },
      nationalId: '[REDACTED]',
      address: '[REDACTED]',
    });
    expect(JSON.stringify(updated)).not.toMatch(/10000000[12]|Example Street/);
    expect(
      buildAuditRecord(
        entry('customer.status_changed', {
          changes: { status: { from: 'active', to: 'suspended' } },
        }),
      ).changes,
    ).toStrictEqual({ status: { from: 'active', to: 'suspended' } });
    // The status action records the status only; nothing else is allowlisted.
    refused(entry('customer.status_changed', { changes: { nationalId: { to: '100000001' } } }));
    refused(entry('customer.updated', { changes: { customerNumber: { to: 'CUS-0000000A' } } }));
    refused(entry('customer.updated', { changes: { createdBy: { to: 'x' } } }));
  });

  it('records the account opening with the owner as an identifier, and statuses (D7-07)', () => {
    const owner = new Types.ObjectId();
    expect(
      buildAuditRecord(
        entry('account.opened', {
          changes: {
            accountNumber: { to: 'ACC-0000000A' },
            customerId: { to: owner },
            accountType: { to: 'savings' },
            status: { to: 'active' },
          },
        }),
      ).changes,
    ).toStrictEqual({
      accountNumber: { to: 'ACC-0000000A' },
      customerId: { to: owner.toHexString() },
      accountType: { to: 'savings' },
      status: { to: 'active' },
    });
    for (const action of ['account.frozen', 'account.unfrozen', 'account.closed'] as const) {
      expect(
        buildAuditRecord(entry(action, { changes: { status: { from: 'active', to: 'frozen' } } }))
          .changes,
      ).toStrictEqual({ status: { from: 'active', to: 'frozen' } });
      // No balance, customer, or other field is allowlisted for a status change.
      refused(entry(action, { changes: { balanceMinor: { to: '0' } } }));
    }
    refused(entry('account.opened', { changes: { balanceMinor: { to: '0' } } }));
  });

  it('records the Stage 05 fields, with the phone redacted', () => {
    const other = new Types.ObjectId();
    expect(
      buildAuditRecord(
        entry('employee.updated', {
          changes: {
            lastName: { from: 'Old', to: 'New' },
            phone: { from: '+1234567', to: '+7654321' },
          },
        }),
      ).changes,
    ).toStrictEqual({ lastName: { from: 'Old', to: 'New' }, phone: '[REDACTED]' });
    expect(
      buildAuditRecord(
        entry('employee.role_changed', { changes: { roleId: { from: role, to: other } } }),
      ).changes,
    ).toStrictEqual({ roleId: { from: role.toHexString(), to: other.toHexString() } });
    expect(
      buildAuditRecord(
        entry('role.updated', {
          changes: {
            permissionKeys: { from: 'customers.view', to: 'customers.view,accounts.view' },
          },
        }),
      ).changes,
    ).toStrictEqual({
      permissionKeys: { from: 'customers.view', to: 'customers.view,accounts.view' },
    });
    refused(entry('role.created', { changes: { permissionIds: { to: 'x' } } }));
    refused(entry('employee.updated', { changes: { email: { to: 'a@example.test' } } }));
    refused(entry('employee.status_changed', { changes: { roleId: { to: role } } }));
  });

  it('lets a later stage name the actor who created an employee', () => {
    expect(buildAuditRecord(entry('employee.created', { actorId: role })).employeeId).toStrictEqual(
      role,
    );
  });
});

describe('T-SEC-26 recorded changes', () => {
  it('records names, redacts the phone, and leaves unchanged fields out', () => {
    const record = buildAuditRecord(
      entry('profile.updated', {
        changes: {
          firstName: { from: 'Old', to: 'New' },
          lastName: { from: 'Same', to: 'Same' },
          phone: { from: '+972500000001', to: '+972500000002' },
        },
      }),
    );
    expect(record.changes).toStrictEqual({
      firstName: { from: 'Old', to: 'New' },
      phone: '[REDACTED]',
    });
    expect(JSON.stringify(record)).not.toContain('+97250');
  });

  it('records a creation without any personal value', () => {
    const record = buildAuditRecord(
      entry('employee.created', {
        changes: {
          firstName: { to: 'Synthetic' },
          lastName: { to: 'Person' },
          status: { to: 'active' },
          roleId: { to: role },
          email: { to: 'person@example.test' },
          phone: { to: '+972500000003' },
        },
      }),
    );
    expect(record.changes).toStrictEqual({
      firstName: { to: 'Synthetic' },
      lastName: { to: 'Person' },
      status: { to: 'active' },
      roleId: { to: role.toHexString() },
      email: '[REDACTED]',
      phone: '[REDACTED]',
    });
  });

  it.each([
    ['no changes', undefined],
    ['an empty object', {}],
    ['equal names', { firstName: { from: 'A', to: 'A' } }],
    ['an equal personal value', { phone: { from: '+972500000001', to: '+972500000001' } }],
  ])('stores null for %s', (_label, changes) => {
    const candidate = entry('profile.updated', changes === undefined ? {} : { changes });
    expect(buildAuditRecord(candidate).changes).toBeNull();
  });

  it.each<[string, Record<string, { to: unknown; from?: unknown }>]>([
    ['an object value', { firstName: { to: { password: 'x' } } }],
    ['an array value', { firstName: { to: ['x'] } }],
    ['a number', { lastName: { to: 5 } }],
    ['a missing new value', { firstName: { to: undefined } }],
    ['a bcrypt hash as a name', { firstName: { to: `$2b$12$${'a'.repeat(53)}` } }],
    ['a token link as a name', { lastName: { to: 'http://localhost/x#token=abc' } }],
    ['a connection string as the old name', { lastName: { from: 'mongodb://u:p@h/', to: 'Name' } }],
  ])('refuses %s', (_label, changes) => {
    refused(entry('profile.updated', { changes }));
  });

  it('refuses an extra key inside a change', () => {
    const change = { to: 'New', password: 'synthetic' };
    refused(entry('profile.updated', { changes: { firstName: change } }));
  });

  it('refuses a role identifier that is not an identifier', () => {
    refused(entry('employee.created', { changes: { roleId: { to: 'Administrator' } } }));
  });

  it('names no submitted field or value in its errors', () => {
    const marker = 'SyntheticMarker';
    for (const changes of [
      { [marker]: { to: 'x' } },
      { firstName: { to: [marker] } },
      { firstName: { to: `mongodb://${marker}` } },
    ]) {
      expect(() => buildAuditRecord(entry('profile.updated', { changes }))).toThrow(
        expect.objectContaining({ message: expect.not.stringContaining(marker) as unknown }),
      );
    }
  });
});
