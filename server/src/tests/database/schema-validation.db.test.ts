/**
 * Collection validators, proven with raw native-driver writes (owner user, no Mongoose
 * casting). Required fields and shapes are hand-written from specification 08.
 */
import { describe, expect, it } from 'vitest';
import { mongo } from '../../shared/odm.js';
import {
  accountDocument,
  auditDocument,
  credentialToken,
  customerDocument,
  depositDocument,
  employeeDocument,
  FAKE_BCRYPT,
  newId,
  permissionDocument,
  protectedRoleDocument,
  roleDocument,
  sessionDocument,
  settingsDocument,
  sha256,
  transferDocument,
  withdrawalDocument,
  without,
} from './support/fixtures.js';
import {
  type CollectionName,
  type Raw,
  rawCollection,
  useTestDatabase,
} from './support/harness.js';

const database = useTestDatabase();
const VALIDATION_FAILED = 121;

type Case = readonly [string, Raw];

const insert = (name: CollectionName, document: Raw) =>
  rawCollection(database.owner(), name).insertOne({ ...document });

async function expectRejected(name: CollectionName, document: Raw): Promise<void> {
  await database.clean();
  await expect(insert(name, document)).rejects.toMatchObject({ code: VALIDATION_FAILED });
  expect(await rawCollection(database.owner(), name).countDocuments()).toBe(0);
}

async function expectAccepted(name: CollectionName, document: Raw): Promise<void> {
  await database.clean();
  await expect(insert(name, document)).resolves.toMatchObject({ acknowledged: true });
}

const COMMON_DATE_CASES = (field: string): [string, Raw][] => [
  [`${field} as a string`, { [field]: '2026-01-15T10:00:00Z' }],
  [`${field} as a number`, { [field]: 1_768_471_200 }],
];

const wrongReference = (field: string): [string, Raw][] => [
  [`${field} as a hex string`, { [field]: '65a1b2c3d4e5f60718293a4b' }],
  [`${field} as a number`, { [field]: 7 }],
];

const wrongCounter = (field: string): [string, Raw][] => [
  [`${field} negative`, { [field]: -1 }],
  [`${field} as a long`, { [field]: 1n }],
  [`${field} as a double`, { [field]: new mongo.Double(1) }],
  [`${field} fractional`, { [field]: 1.5 }],
  [`${field} as a string`, { [field]: '1' }],
];

const wrongMoneyTypes = (value: number): [string, unknown][] => [
  ['int', new mongo.Int32(value)],
  ['double', new mongo.Double(value)],
  ['decimal', mongo.Decimal128.fromString(String(value))],
  ['string', String(value)],
  ['null', null],
];

interface Specification {
  readonly name: CollectionName;
  readonly valid: () => Raw;
  readonly required: readonly string[];
  readonly invalid: readonly (readonly [string, Raw])[];
}

const SPECIFICATIONS: readonly Specification[] = [
  {
    name: 'customers',
    valid: () => customerDocument(),
    required: [
      'customerNumber',
      'firstName',
      'lastName',
      'nationalId',
      'email',
      'phone',
      'dateOfBirth',
      'address',
      'status',
      'activityVersion',
      'createdBy',
      'createdAt',
      'updatedAt',
    ],
    invalid: [
      ['number with the wrong prefix', { customerNumber: 'ACC-00000001' }],
      ['number with an excluded letter', { customerNumber: 'CUS-0000000I' }],
      ['number too short', { customerNumber: 'CUS-0000001' }],
      ['empty first name', { firstName: '' }],
      ['untrimmed first name', { firstName: ' A' }],
      ['51-character last name', { lastName: 'a'.repeat(51) }],
      ['8-digit national ID', { nationalId: '12345678' }],
      ['10-digit national ID', { nationalId: '1234567890' }],
      ['national ID with a letter', { nationalId: '12345678a' }],
      ['numeric national ID', { nationalId: 123_456_789 }],
      ['uppercase email', { email: 'Person@Example.test' }],
      ['email without a domain', { email: 'person@' }],
      ['255-character email', { email: `${'a'.repeat(242)}@example.test` }],
      ['phone with spaces', { phone: '050 000 0000' }],
      ['6-digit phone', { phone: '123456' }],
      ['date of birth as a date', { dateOfBirth: new Date('1990-01-01') }],
      ['month 13', { dateOfBirth: '1990-13-01' }],
      ['date of birth with a time', { dateOfBirth: '1990-01-01T00:00:00Z' }],
      ['multi-line address', { address: 'Line one\nLine two' }],
      ['201-character address', { address: 'a'.repeat(201) }],
      ['unknown status', { status: 'deleted' }],
      ...wrongCounter('activityVersion'),
      ...wrongReference('createdBy'),
      ...COMMON_DATE_CASES('createdAt'),
      ...COMMON_DATE_CASES('updatedAt'),
    ],
  },
  {
    name: 'accounts',
    valid: () => accountDocument(),
    required: [
      'accountNumber',
      'customerId',
      'accountType',
      'balanceMinor',
      'currency',
      'status',
      'version',
      'openedBy',
      'closedAt',
      'createdAt',
      'updatedAt',
    ],
    invalid: [
      ['number with the wrong prefix', { accountNumber: 'CUS-00000001' }],
      ['unknown type', { accountType: 'checking' }],
      ['other currency', { currency: 'USD' }],
      ['unknown status', { status: 'pending' }],
      ...wrongMoneyTypes(100).map(([type, balanceMinor]): [string, Raw] => [
        `balance as ${type}`,
        { balanceMinor },
      ]),
      ['negative balance', { balanceMinor: -1n }],
      ['balance above the limit', { balanceMinor: 1_000_000_001n }],
      ['active with closedAt', { closedAt: new Date() }],
      ['frozen with closedAt', { status: 'frozen', closedAt: new Date() }],
      ['closed without closedAt', { status: 'closed', closedAt: null }],
      ['closed with a balance', { status: 'closed', closedAt: new Date(), balanceMinor: 1n }],
      ['closedAt as a string', { status: 'closed', closedAt: '2026-01-01' }],
      ...wrongCounter('version'),
      ...wrongReference('customerId'),
      ...wrongReference('openedBy'),
      ...COMMON_DATE_CASES('createdAt'),
      ...COMMON_DATE_CASES('updatedAt'),
    ],
  },
  {
    name: 'transactions',
    valid: () => depositDocument(),
    required: [
      'transactionNumber',
      'type',
      'sourceAccountId',
      'destinationAccountId',
      'amountMinor',
      'currency',
      'balanceSnapshots',
      'performedBy',
      'idempotencyKey',
      'requestFingerprint',
      'description',
      'createdAt',
    ],
    invalid: [
      ['number with the wrong prefix', { transactionNumber: 'ACC-00000001' }],
      ['unknown type', { type: 'reversal' }],
      ['other currency', { currency: 'USD' }],
      ['uppercase key', { idempotencyKey: '3F2504E0-4F89-41D3-9A0C-0305E82C3301' }],
      ['key that is no UUID', { idempotencyKey: 'abc' }],
      ['uppercase fingerprint', { requestFingerprint: 'A'.repeat(64) }],
      ['short fingerprint', { requestFingerprint: 'a'.repeat(63) }],
      ['empty description', { description: '' }],
      ['201-character description', { description: 'a'.repeat(201) }],
      ['an updatedAt field', { updatedAt: new Date() }],
      ...wrongReference('performedBy'),
      ...COMMON_DATE_CASES('createdAt'),
    ],
  },
  {
    name: 'employees',
    valid: () => employeeDocument(),
    required: [
      'employeeNumber',
      'firstName',
      'lastName',
      'email',
      'passwordHash',
      'phone',
      'roleId',
      'status',
      'activatedAt',
      'passwordChangedAt',
      'lastLoginAt',
      'version',
      'createdAt',
      'updatedAt',
    ],
    invalid: [
      ['number with the wrong prefix', { employeeNumber: 'CUS-00000001' }],
      ['empty first name', { firstName: '' }],
      ['numeric first name', { firstName: 5 }],
      ['51-character last name', { lastName: 'a'.repeat(51) }],
      ['phone with letters', { phone: 'not-a-phone' }],
      ['uppercase email', { email: 'Staff@example.test' }],
      ['plain-text password', { passwordHash: 'a plain password that is long' }],
      ['truncated hash', { passwordHash: FAKE_BCRYPT.slice(0, -1) }],
      ['unknown status', { status: 'pending' }],
      ['activated without a hash', { activatedAt: new Date(), passwordHash: null }],
      ['null credential token', { credentialToken: null }],
      ['empty credential token', { credentialToken: {} }],
      ...['tokenHash', 'purpose', 'expiresAt', 'issuedAt', 'issuedBy'].map(
        (field): [string, Raw] => [
          `credential token without ${field}`,
          { credentialToken: without(credentialToken(), field) },
        ],
      ),
      ['raw token value', { credentialToken: credentialToken({ tokenHash: 'raw-token' }) }],
      ['unknown token purpose', { credentialToken: credentialToken({ purpose: 'invite' }) }],
      ['token expiry as a string', { credentialToken: credentialToken({ expiresAt: 'soon' }) }],
      ['token issuer as a string', { credentialToken: credentialToken({ issuedBy: 'me' }) }],
      ['unknown token field', { credentialToken: credentialToken({ token: 'raw' }) }],
      ...wrongCounter('version'),
      ...wrongReference('roleId'),
      ...COMMON_DATE_CASES('activatedAt'),
      ...COMMON_DATE_CASES('passwordChangedAt'),
      ...COMMON_DATE_CASES('lastLoginAt'),
      ...COMMON_DATE_CASES('createdAt'),
    ],
  },
  {
    name: 'roles',
    valid: () => roleDocument(),
    required: [
      'name',
      'description',
      'permissionIds',
      'isSystemRole',
      'version',
      'createdAt',
      'updatedAt',
    ],
    invalid: [
      ['1-character name', { name: 'a' }],
      ['61-character name', { name: 'a'.repeat(61) }],
      ['251-character description', { description: 'a'.repeat(251) }],
      ['duplicate permissions', { permissionIds: Array<unknown>(2).fill(newId()) }],
      ['27 permissions', { permissionIds: Array.from({ length: 27 }, newId) }],
      ['permission key instead of an ID', { permissionIds: ['customers.view'] }],
      ['permissions not an array', { permissionIds: newId() }],
      ['isSystemRole as a string', { isSystemRole: 'false' }],
      ['ordinary role marked as system', { isSystemRole: true }],
      ['ordinary role with the system key', { systemKey: 'SYSTEM_ADMINISTRATOR' }],
      ['ordinary role with a guard', { guardVersion: 0 }],
      ...wrongCounter('version'),
      ...COMMON_DATE_CASES('createdAt'),
    ],
  },
  {
    name: 'permissions',
    valid: () => permissionDocument(),
    required: ['key', 'name', 'module', 'description'],
    invalid: [
      ['unknown key', { key: 'accounts.editBalance' }],
      ['unknown module', { module: 'Loans' }],
      ['empty name', { name: '' }],
      ['numeric description', { description: 1 }],
    ],
  },
  {
    name: 'sessions',
    valid: () => sessionDocument(),
    required: [
      'employeeId',
      'refreshTokenHash',
      'previousTokenHash',
      'rotatedAt',
      'rotationCount',
      'rememberMe',
      'expiresAt',
      'revokedAt',
      'revokedReason',
      'createdAt',
      'updatedAt',
    ],
    invalid: [
      ['raw refresh token', { refreshTokenHash: 'raw-refresh-token' }],
      ['null current hash', { refreshTokenHash: null }],
      ['raw previous token', { previousTokenHash: 'raw' }],
      ['rememberMe as a string', { rememberMe: 'yes' }],
      ['revoked without a reason', { revokedAt: new Date() }],
      ['reason without revocation', { revokedReason: 'logout' }],
      ['unknown reason', { revokedAt: new Date(), revokedReason: 'other' }],
      ['null expiry', { expiresAt: null }],
      ...wrongCounter('rotationCount'),
      ...wrongReference('employeeId'),
      ...COMMON_DATE_CASES('expiresAt'),
      ...COMMON_DATE_CASES('rotatedAt'),
    ],
  },
  {
    name: 'auditLogs',
    valid: () => auditDocument(),
    required: [
      'employeeId',
      'action',
      'entityType',
      'entityId',
      'changes',
      'requestId',
      'createdAt',
    ],
    invalid: [
      ['unknown action', { action: 'customer.deleted' }],
      ['unknown entity type', { entityType: 'Settings' }],
      ['settings with an entity ID', { entityType: 'settings', entityId: newId() }],
      ['settings with the string ID', { entityType: 'settings', entityId: 'system' }],
      ['changes as a string', { changes: 'changed' }],
      ['changes as an array', { changes: ['changed'] }],
      ...['nationalId', 'email', 'phone', 'dateOfBirth', 'address'].map((field): [string, Raw] => [
        `unredacted ${field}`,
        { changes: { [field]: 'synthetic value' } },
      ]),
      ...['password', 'passwordHash', 'token', 'refreshToken', 'idempotencyKey', 'cookie'].map(
        (field): [string, Raw] => [`a ${field} change`, { changes: { [field]: 'x' } }],
      ),
      ['empty request ID', { requestId: '' }],
      ['request ID with spaces', { requestId: 'a b' }],
      ['101-character request ID', { requestId: 'a'.repeat(101) }],
      ['an updatedAt field', { updatedAt: new Date() }],
      ...wrongReference('employeeId'),
      ...wrongReference('entityId'),
      ...COMMON_DATE_CASES('createdAt'),
    ],
  },
  {
    name: 'settings',
    valid: () => settingsDocument(),
    required: ['bankName', 'currency', 'timezone', 'updatedBy', 'updatedAt'],
    invalid: [
      ['another identifier', { _id: 'second' }],
      ['an ObjectId identifier', { _id: newId() }],
      ['1-character bank name', { bankName: 'a' }],
      ['101-character bank name', { bankName: 'a'.repeat(101) }],
      ['other currency', { currency: 'USD' }],
      ['other time zone', { timezone: 'UTC' }],
      ...wrongReference('updatedBy'),
      ...COMMON_DATE_CASES('updatedAt'),
    ],
  },
];

describe.each(SPECIFICATIONS)('T-DB-03 $name validator', ({ name, valid, required, invalid }) => {
  it('accepts a valid raw document', async () => {
    await expectAccepted(name, valid());
  });

  it.each(required)('rejects a document without %s', async (field) => {
    const document = valid();
    expect(document).toHaveProperty(field);
    await expectRejected(name, without(document, field));
  });

  it('rejects an unknown field', async () => {
    await expectRejected(name, { ...valid(), unexpectedField: true });
  });

  it.each(invalid)('rejects %s', async (_label, change) => {
    await expectRejected(name, { ...valid(), ...change });
  });
});

describe('T-DB-03 valid variants', () => {
  const variants: readonly (readonly [CollectionName, string, () => Raw])[] = [
    ['accounts', 'maximum balance', () => accountDocument({ balanceMinor: 1_000_000_000n })],
    ['accounts', 'frozen', () => accountDocument({ status: 'frozen' })],
    [
      'accounts',
      'closed at zero',
      () => accountDocument({ status: 'closed', closedAt: new Date() }),
    ],
    ['transactions', 'withdrawal', () => withdrawalDocument()],
    ['transactions', 'transfer', () => transferDocument()],
    [
      'employees',
      'activated with a hash',
      () => employeeDocument({ activatedAt: new Date(), passwordHash: FAKE_BCRYPT }),
    ],
    ['employees', 'pending token', () => employeeDocument({ credentialToken: credentialToken() })],
    ['roles', 'protected role', () => protectedRoleDocument()],
    ['roles', 'no permissions', () => roleDocument({ permissionIds: [] })],
    [
      'sessions',
      'revoked',
      () => sessionDocument({ revokedAt: new Date(), revokedReason: 'logout' }),
    ],
    [
      'sessions',
      'rotated',
      () => sessionDocument({ previousTokenHash: sha256('old'), rotatedAt: new Date() }),
    ],
    [
      'auditLogs',
      'settings entry',
      () =>
        auditDocument({
          action: 'settings.updated',
          entityType: 'settings',
          entityId: null,
          changes: { bankName: 'New name' },
        }),
    ],
    [
      'auditLogs',
      'no actor and no changes',
      () =>
        auditDocument({
          action: 'auth.login.failed',
          employeeId: null,
          entityType: 'Session',
          entityId: null,
          changes: null,
        }),
    ],
  ];

  it.each(variants)('%s accepts: %s', async (name, _label, make) => {
    await expectAccepted(name, make());
  });
});

describe('T-DB-03 protected role', () => {
  it.each([
    ['25 permissions', { permissionIds: Array.from({ length: 25 }, newId) }],
    ['isSystemRole false', { isSystemRole: false }],
  ])('rejects a protected role with %s', async (_label, change) => {
    await expectRejected('roles', protectedRoleDocument(change));
  });

  it.each(['guardVersion', 'systemKey'])('rejects a protected role without %s', async (field) => {
    await expectRejected('roles', without(protectedRoleDocument(), field));
  });

  it('rejects removing a permission from the stored protected role', async () => {
    await database.clean();
    const role = protectedRoleDocument();
    await insert('roles', role);
    await expect(
      rawCollection(database.owner(), 'roles').updateOne(
        { _id: role._id },
        { $set: { permissionIds: role.permissionIds.slice(1) } },
      ),
    ).rejects.toMatchObject({ code: VALIDATION_FAILED });
  });

  it('allows only one settings document', async () => {
    await database.clean();
    await insert('settings', settingsDocument());
    await expect(insert('settings', settingsDocument())).rejects.toMatchObject({ code: 11_000 });
    await expect(insert('settings', settingsDocument({ _id: 'other' }))).rejects.toMatchObject({
      code: VALIDATION_FAILED,
    });
    expect(await rawCollection(database.owner(), 'settings').countDocuments()).toBe(1);
  });
});

describe('T-DB-03 transaction shapes', () => {
  const account = newId();
  const other = newId();
  const up = (accountId: unknown, amount = 500n) => ({
    accountId,
    beforeMinor: 1_000n,
    afterMinor: 1_000n + amount,
  });
  const down = (accountId: unknown, amount = 500n) => ({
    accountId,
    beforeMinor: 1_000n,
    afterMinor: 1_000n - amount,
  });
  const deposit = (change: Raw) =>
    depositDocument({
      destinationAccountId: account,
      balanceSnapshots: [up(account)],
      ...change,
    });
  const withdrawal = (change: Raw) =>
    withdrawalDocument({
      sourceAccountId: account,
      balanceSnapshots: [down(account)],
      ...change,
    });
  const transfer = (change: Raw) =>
    transferDocument({
      sourceAccountId: account,
      destinationAccountId: other,
      balanceSnapshots: [down(account), up(other)],
      ...change,
    });

  const shapes: readonly Case[] = [
    ['deposit with a source', deposit({ sourceAccountId: other })],
    ['deposit without a destination', deposit({ destinationAccountId: null })],
    ['deposit without a snapshot', deposit({ balanceSnapshots: [] })],
    ['deposit with two snapshots', deposit({ balanceSnapshots: [up(account), up(other)] })],
    ['deposit snapshot of another account', deposit({ balanceSnapshots: [up(other)] })],
    ['deposit that lowers the balance', deposit({ balanceSnapshots: [down(account)] })],
    ['deposit with the wrong difference', deposit({ balanceSnapshots: [up(account, 499n)] })],
    ['withdrawal with a destination', withdrawal({ destinationAccountId: other })],
    ['withdrawal without a source', withdrawal({ sourceAccountId: null })],
    ['withdrawal snapshot of another account', withdrawal({ balanceSnapshots: [down(other)] })],
    ['withdrawal that raises the balance', withdrawal({ balanceSnapshots: [up(account)] })],
    [
      'withdrawal with the wrong difference',
      withdrawal({ balanceSnapshots: [down(account, 501n)] }),
    ],
    ['transfer without a source', transfer({ sourceAccountId: null })],
    ['transfer without a destination', transfer({ destinationAccountId: null })],
    [
      'transfer to the same account',
      transfer({
        destinationAccountId: account,
        balanceSnapshots: [down(account), up(account)],
      }),
    ],
    ['transfer with one snapshot', transfer({ balanceSnapshots: [down(account)] })],
    [
      'transfer with three snapshots',
      transfer({ balanceSnapshots: [down(account), up(other), up(newId())] }),
    ],
    [
      'transfer with reversed snapshot order',
      transfer({ balanceSnapshots: [up(other), down(account)] }),
    ],
    [
      'transfer whose destination does not receive the amount',
      transfer({ balanceSnapshots: [down(account), up(other, 499n)] }),
    ],
    [
      'transfer whose source does not lose the amount',
      transfer({ balanceSnapshots: [down(account, 499n), up(other)] }),
    ],
    [
      'snapshot below zero',
      withdrawal({
        balanceSnapshots: [{ accountId: account, beforeMinor: 400n, afterMinor: -100n }],
      }),
    ],
    [
      'snapshot above the balance limit',
      deposit({
        balanceSnapshots: [
          { accountId: account, beforeMinor: 999_999_501n, afterMinor: 1_000_000_001n },
        ],
      }),
    ],
    [
      'unknown snapshot field',
      deposit({ balanceSnapshots: [{ ...up(account), currency: 'ILS' }] }),
    ],
    [
      'snapshot without beforeMinor',
      deposit({ balanceSnapshots: [{ accountId: account, afterMinor: 500n }] }),
    ],
  ];

  it.each(shapes)('rejects %s', async (_label, document) => {
    await expectRejected('transactions', document);
  });

  it.each([
    ['deposit', deposit({})],
    ['withdrawal', withdrawal({})],
    ['transfer', transfer({})],
  ])('accepts the consistent base %s', async (_label, document) => {
    await expectAccepted('transactions', document);
  });

  it.each(wrongMoneyTypes(500))('rejects an amount stored as %s', async (_type, amountMinor) => {
    await expectRejected('transactions', deposit({ amountMinor }));
  });

  it.each(['beforeMinor', 'afterMinor'])('rejects %s stored as int', async (field) => {
    const snapshot = {
      ...up(account),
      [field]: new mongo.Int32(field === 'beforeMinor' ? 1_000 : 1_500),
    };
    await expectRejected('transactions', deposit({ balanceSnapshots: [snapshot] }));
  });

  it.each([
    [0n, false],
    [1n, true],
    [100_000_000n, true],
    [100_000_001n, false],
    [-1n, false],
  ])('T-DB-06 bounds the amount %s', async (amount, accepted) => {
    const document = deposit({
      amountMinor: amount,
      balanceSnapshots: [up(account, amount)],
    });
    if (accepted) await expectAccepted('transactions', document);
    else await expectRejected('transactions', document);
  });
});

describe('T-DB-03 trailing newlines', () => {
  it.each([
    ['customers', 'nationalId'],
    ['customers', 'customerNumber'],
    ['customers', 'email'],
    ['employees', 'email'],
    ['accounts', 'accountNumber'],
    ['transactions', 'idempotencyKey'],
    ['settings', 'bankName'],
  ] as const)('rejects a trailing newline in %s.%s', async (name, field) => {
    const specification = SPECIFICATIONS.find((entry) => entry.name === name);
    const document: Raw =
      name === 'transactions' ? depositDocument() : (specification?.valid() ?? {});
    expect(typeof document[field]).toBe('string');
    await expectRejected(name, { ...document, [field]: `${String(document[field])}\n` });
  });
});

describe('T-DB-03 system key values', () => {
  it('rejects another system key on a protected role', async () => {
    await expectRejected('roles', { ...protectedRoleDocument(), systemKey: 'SUPER_USER' });
  });
});

describe('T-DB-06 validators apply to updates and increments', () => {
  it.each([
    ['below zero', -101n],
    ['above the limit', 999_999_901n],
  ])('rejects an $inc that moves the balance %s', async (_label, delta) => {
    await database.clean();
    const account = accountDocument({ balanceMinor: 100n });
    await insert('accounts', account);
    const accounts = rawCollection(database.owner(), 'accounts');

    await expect(
      accounts.updateOne({ _id: account._id }, { $inc: { balanceMinor: delta } }),
    ).rejects.toMatchObject({ code: VALIDATION_FAILED });
    expect((await accounts.findOne({ _id: account._id }))?.['balanceMinor']).toBe(100n);
  });

  it('rejects an increment that changes the stored type to double', async () => {
    await database.clean();
    const account = accountDocument({ balanceMinor: 100n });
    await insert('accounts', account);
    await expect(
      rawCollection(database.owner(), 'accounts').updateOne(
        { _id: account._id },
        { $inc: { balanceMinor: 0.5 } },
      ),
    ).rejects.toMatchObject({ code: VALIDATION_FAILED });
  });

  it('stores money as long and counters as int', async () => {
    await database.clean();
    await insert('accounts', accountDocument({ balanceMinor: 1_000_000_000n }));
    await insert('transactions', transferDocument());
    const [account] = await rawCollection(database.owner(), 'accounts')
      .aggregate([
        {
          $project: {
            _id: 0,
            balance: { $type: '$balanceMinor' },
            version: { $type: '$version' },
          },
        },
      ])
      .toArray();
    expect(account).toStrictEqual({ balance: 'long', version: 'int' });
    const [transaction] = await rawCollection(database.owner(), 'transactions')
      .aggregate([
        {
          $project: {
            _id: 0,
            amount: { $type: '$amountMinor' },
            before: { $type: { $first: '$balanceSnapshots.beforeMinor' } },
            after: { $type: { $first: '$balanceSnapshots.afterMinor' } },
          },
        },
      ])
      .toArray();
    expect(transaction).toStrictEqual({ amount: 'long', before: 'long', after: 'long' });
  });
});
