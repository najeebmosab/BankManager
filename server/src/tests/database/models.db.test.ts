/** The Mongoose layer on the real database, through the least-privilege application user. */
import { beforeEach, describe, expect, it } from 'vitest';
import { AccountModel } from '../../modules/accounts/account.model.js';
import { AuditLogModel } from '../../modules/audit-logs/audit-log.model.js';
import { SessionModel } from '../../modules/auth/session.model.js';
import { CustomerModel } from '../../modules/customers/customer.model.js';
import { EmployeeModel } from '../../modules/employees/employee.model.js';
import { PermissionModel } from '../../modules/roles/permission.model.js';
import { RoleModel } from '../../modules/roles/role.model.js';
import { SettingsModel } from '../../modules/settings/settings.model.js';
import { TransactionModel } from '../../modules/transactions/transaction.model.js';
import { AppendOnlyViolation } from '../../shared/model-support.js';
import { odm } from '../../shared/odm.js';
import {
  accountDocument,
  auditDocument,
  credentialToken,
  customerDocument,
  depositDocument,
  employeeDocument,
  FAKE_BCRYPT,
  newId,
  type ObjectId,
  permissionDocument,
  protectedRoleDocument,
  roleDocument,
  sessionDocument,
  settingsDocument,
  sha256,
  transferDocument,
  withdrawalDocument,
} from './support/fixtures.js';
import { rawCollection, storedId, useTestDatabase } from './support/harness.js';

const database = useTestDatabase();

beforeEach(async () => {
  await database.clean();
});

const stored = (name: string, id: unknown) =>
  rawCollection(database.owner(), name).findOne({ _id: storedId(id) });

/** A rejection raised by Mongoose before the database is asked. */
const mongooseError = (name: RegExp) => ({ name: expect.stringMatching(name) as unknown });

describe('T-DB-03 valid documents through the models', () => {
  const creations: readonly (readonly [string, string, () => Promise<{ _id: unknown }>])[] = [
    ['customer', 'customers', () => CustomerModel.create(customerDocument())],
    ['account', 'accounts', () => AccountModel.create(accountDocument())],
    ['deposit', 'transactions', () => TransactionModel.create(depositDocument())],
    ['withdrawal', 'transactions', () => TransactionModel.create(withdrawalDocument())],
    ['transfer', 'transactions', () => TransactionModel.create(transferDocument())],
    ['employee', 'employees', () => EmployeeModel.create(employeeDocument())],
    [
      'activated employee with a token',
      'employees',
      () =>
        EmployeeModel.create(
          employeeDocument({
            passwordHash: FAKE_BCRYPT,
            activatedAt: new Date(),
            credentialToken: credentialToken({ purpose: 'password_reset' }),
          }),
        ),
    ],
    ['role', 'roles', () => RoleModel.create(roleDocument())],
    ['protected role', 'roles', () => RoleModel.create(protectedRoleDocument())],
    ['session', 'sessions', () => SessionModel.create(sessionDocument())],
    ['audit entry', 'auditLogs', () => AuditLogModel.create(auditDocument())],
  ];

  it.each(creations)('stores a valid %s', async (_label, collection, create) => {
    const document = await create();
    expect(await stored(collection, document._id)).not.toBeNull();
  });

  it('validates a permission and settings document', async () => {
    await expect(new PermissionModel(permissionDocument()).validate()).resolves.toBeUndefined();
    await expect(new SettingsModel(settingsDocument()).validate()).resolves.toBeUndefined();
  });

  it('lets the application update the seeded settings record', async () => {
    await rawCollection(database.owner(), 'settings').insertOne(settingsDocument());
    await SettingsModel.updateOne({ _id: 'system' }, { $set: { bankName: 'Renamed Bank' } });
    expect((await stored('settings', 'system'))?.['bankName']).toBe('Renamed Bank');
  });

  it('applies defaults that satisfy the database validator', async () => {
    const account = await AccountModel.create({
      accountNumber: 'ACC-0000000A',
      customerId: newId(),
      accountType: 'savings',
      openedBy: newId(),
    });
    expect(await stored('accounts', account._id)).toMatchObject({
      balanceMinor: 0n,
      currency: 'ILS',
      status: 'active',
      version: 0,
      closedAt: null,
    });
  });

  it('normalizes strings, email case, and idempotency key case', async () => {
    const customer = await CustomerModel.create(
      customerDocument({ firstName: '  Dana  ', email: '  Dana.X@Example.TEST ' }),
    );
    expect(await stored('customers', customer._id)).toMatchObject({
      firstName: 'Dana',
      email: 'dana.x@example.test',
    });
    const transaction = await TransactionModel.create(
      depositDocument({ idempotencyKey: '3F2504E0-4F89-41D3-9A0C-0305E82C3301' }),
    );
    expect((await stored('transactions', transaction._id))?.['idempotencyKey']).toBe(
      '3f2504e0-4f89-41d3-9a0c-0305e82c3301',
    );
  });

  it('T-DB-06 stores money as long, counters as int, and reads money as bigint', async () => {
    const account = await AccountModel.create(accountDocument({ balanceMinor: 1_000_000_000n }));
    const read = await AccountModel.findById(account._id).lean().orFail();
    expect(read.balanceMinor).toBe(1_000_000_000n);

    await AccountModel.updateOne({ _id: account._id }, { $inc: { balanceMinor: -1n, version: 1 } });
    const [types] = await rawCollection(database.owner(), 'accounts')
      .aggregate([
        {
          $project: {
            _id: 0,
            balance: { $type: '$balanceMinor' },
            version: { $type: '$version' },
            amount: '$balanceMinor',
          },
        },
      ])
      .toArray();
    expect(types).toStrictEqual({ balance: 'long', version: 'int', amount: 999_999_999n });

    const customer = await CustomerModel.create(customerDocument());
    const [counter] = await rawCollection(database.owner(), 'customers')
      .aggregate([
        { $match: { _id: customer._id } },
        { $project: { _id: 0, type: { $type: '$activityVersion' } } },
      ])
      .toArray();
    expect(counter).toStrictEqual({ type: 'int' });
  });
});

describe('T-DB-03 model validation rejects invalid documents', () => {
  const rejected: readonly (readonly [string, () => Promise<unknown>])[] = [
    ['a number for money', () => AccountModel.create(accountDocument({ balanceMinor: 100 }))],
    ['a string for money', () => AccountModel.create(accountDocument({ balanceMinor: '100' }))],
    [
      'a number for an amount',
      () => TransactionModel.create(depositDocument({ amountMinor: 500 })),
    ],
    ['a negative balance', () => AccountModel.create(accountDocument({ balanceMinor: -1n }))],
    [
      'a balance above the limit',
      () => AccountModel.create(accountDocument({ balanceMinor: 1_000_000_001n })),
    ],
    [
      'a number for the national ID',
      () => CustomerModel.create(customerDocument({ nationalId: 123_456_789 })),
    ],
    ['a number for a name', () => CustomerModel.create(customerDocument({ firstName: 5 }))],
    [
      'a future date of birth',
      () => CustomerModel.create(customerDocument({ dateOfBirth: '2099-01-01' })),
    ],
    [
      'a non-existent date of birth',
      () => CustomerModel.create(customerDocument({ dateOfBirth: '2001-02-29' })),
    ],
    ['an invalid status', () => CustomerModel.create(customerDocument({ status: 'gone' }))],
    [
      'an inconsistent transaction',
      () => TransactionModel.create(depositDocument({ sourceAccountId: newId() })),
    ],
    [
      'a plain password',
      () => EmployeeModel.create(employeeDocument({ passwordHash: 'a plain password value' })),
    ],
    [
      'duplicate role permissions',
      () => RoleModel.create(roleDocument({ permissionIds: Array<unknown>(2).fill(newId()) })),
    ],
    [
      'a revoked session without a reason',
      () => SessionModel.create(sessionDocument({ revokedAt: new Date() })),
    ],
    [
      'a settings audit entry with an entity ID',
      () => AuditLogModel.create(auditDocument({ entityType: 'settings' })),
    ],
    [
      'unredacted personal data',
      () =>
        AuditLogModel.create(auditDocument({ changes: { nested: { nationalId: '123456789' } } })),
    ],
    [
      'a nested secret',
      () => AuditLogModel.create(auditDocument({ changes: { a: { refresh_token: 'x' } } })),
    ],
  ];

  it.each(rejected)('rejects %s', async (_label, attempt) => {
    await expect(attempt()).rejects.toMatchObject(mongooseError(/^ValidationError$/));
  });

  it('rejects an unknown field instead of dropping it', async () => {
    await expect(CustomerModel.create(customerDocument({ isAdmin: true }))).rejects.toMatchObject(
      mongooseError(/StrictModeError|ValidationError/),
    );
    await expect(
      EmployeeModel.create(employeeDocument({ credentialToken: credentialToken({ raw: 'x' }) })),
    ).rejects.toThrow();
    expect(await rawCollection(database.owner(), 'customers').countDocuments()).toBe(0);
    expect(await rawCollection(database.owner(), 'employees').countDocuments()).toBe(0);
  });
});

describe('T-DB-03 strict updates and queries', () => {
  it('rejects an update of an unknown field', async () => {
    const customer = await CustomerModel.create(customerDocument());
    await expect(
      CustomerModel.updateOne({ _id: customer._id }, { $set: { isAdmin: true } }),
    ).rejects.toMatchObject(mongooseError(/StrictModeError/));
    expect(await stored('customers', customer._id)).not.toHaveProperty('isAdmin');
  });

  it('rejects a query on an unknown field instead of ignoring the condition', async () => {
    await CustomerModel.create(customerDocument());
    await expect(CustomerModel.find({ nationalid: 'x' })).rejects.toMatchObject(
      mongooseError(/StrictModeError|StrictQuery/),
    );
    await expect(
      CustomerModel.updateMany({ unknownFilter: 1 }, { $set: { firstName: 'Changed' } }),
    ).rejects.toThrow();
    expect(await rawCollection(database.owner(), 'customers').distinct('firstName')).toStrictEqual([
      'Synthetic',
    ]);
  });

  it.each([
    ['$ne', { $ne: 'nobody@example.test' }],
    ['$gt', { $gt: '' }],
    ['$regex', { $regex: '.*' }],
    ['$exists', { $exists: true }],
  ])('neutralizes an injected %s operator', async (_label, injected) => {
    await EmployeeModel.create(employeeDocument());
    const outcome = await EmployeeModel.find({ email: injected }).then(
      (found) => ({ matched: found.length }),
      (error: unknown) => {
        // Only a refusal to cast the operator counts; any other failure is a defect.
        expect(error).toMatchObject(mongooseError(/CastError|StrictModeError|StrictQuery/));
        return { matched: 0 };
      },
    );
    expect(outcome.matched).toBe(0);
  });

  it('neutralizes operators nested in $or', async () => {
    await EmployeeModel.create(employeeDocument());
    const outcome = await EmployeeModel.find({ $or: [{ email: { $ne: 'x' } }] }).then(
      (found) => found.length,
      (error: unknown) => {
        expect(error).toMatchObject(mongooseError(/CastError|StrictModeError|StrictQuery/));
        return 0;
      },
    );
    expect(outcome).toBe(0);
  });

  it('still allows operators that the server marks as trusted', async () => {
    await EmployeeModel.create(employeeDocument());
    const found = await EmployeeModel.find({ email: odm.trusted({ $ne: 'x' }) });
    expect(found).toHaveLength(1);
  });

  const invalidUpdates: readonly (readonly [string, Record<string, unknown>])[] = [
    ['a number for money', { balanceMinor: 100 }],
    ['an out-of-range balance', { balanceMinor: 1_000_000_001n }],
    ['an unknown status', { status: 'deleted' }],
  ];

  it.each(invalidUpdates)('runs update validators: %s', async (_label, change) => {
    const account = await AccountModel.create(accountDocument());
    await expect(
      AccountModel.updateOne({ _id: account._id }, { $set: change }),
    ).rejects.toMatchObject(mongooseError(/ValidationError|CastError/));
    expect(await stored('accounts', account._id)).toMatchObject({
      balanceMinor: 0n,
      status: 'active',
    });
  });

  it.each([
    ['an invalid national ID', { nationalId: '12' }],
    ['a number for a string', { firstName: 12 }],
    ['a future date of birth', { dateOfBirth: '2099-01-01' }],
    ['a multi-line address', { address: 'a\nb' }],
  ])('runs customer update validators: %s', async (_label, change) => {
    const customer = await CustomerModel.create(customerDocument());
    await expect(
      CustomerModel.updateOne({ _id: customer._id }, { $set: change }),
    ).rejects.toMatchObject(mongooseError(/ValidationError|CastError/));
  });

  it('relies on the database validator for $inc, which skips update validators', async () => {
    const account = await AccountModel.create(accountDocument({ balanceMinor: 10n }));
    await expect(
      AccountModel.updateOne({ _id: account._id }, { $inc: { balanceMinor: -11n } }),
    ).rejects.toMatchObject({ code: 121 });
    expect((await stored('accounts', account._id))?.['balanceMinor']).toBe(10n);
  });
});

describe('T-DB-03 immutable fields', () => {
  const models = {
    customers: [CustomerModel, () => customerDocument()],
    accounts: [AccountModel, () => accountDocument()],
    employees: [EmployeeModel, () => employeeDocument()],
    roles: [RoleModel, () => protectedRoleDocument()],
    sessions: [SessionModel, () => sessionDocument()],
  } as const;

  const immutable: readonly (readonly [keyof typeof models, string, unknown])[] = [
    ['customers', 'customerNumber', 'CUS-ZZZZZZZZ'],
    ['customers', 'createdBy', newId()],
    ['accounts', 'accountNumber', 'ACC-ZZZZZZZZ'],
    ['accounts', 'customerId', newId()],
    ['accounts', 'accountType', 'savings'],
    ['accounts', 'openedBy', newId()],
    ['employees', 'employeeNumber', 'EMP-ZZZZZZZZ'],
    ['employees', 'email', 'changed@example.test'],
    ['roles', 'isSystemRole', false],
    ['roles', 'systemKey', null],
    ['sessions', 'employeeId', newId()],
    ['sessions', 'rememberMe', true],
    ['sessions', 'expiresAt', new Date('2100-01-01T00:00:00.000Z')],
  ];

  it.each(immutable)(
    'keeps %s.%s through updateOne, findOneAndUpdate, updateMany, and save',
    async (collection, field, next) => {
      const [definition, make] = models[collection];
      const model = odm.model<Record<string, unknown>>(definition.modelName);
      const { _id } = await model.create(make());
      const before: unknown = (await stored(collection, _id))?.[field];
      expect(before).toBeDefined();

      // A query update may be rejected or have the path removed; it must not apply.
      const updates: readonly (() => PromiseLike<unknown>)[] = [
        () => model.updateOne({ _id }, { $set: { [field]: next } }),
        () => model.findOneAndUpdate({ _id }, { [field]: next }),
        () => model.updateMany({ _id }, { $unset: { [field]: 1 } }),
      ];
      for (const update of updates) {
        await Promise.resolve(update()).catch(() => undefined);
        expect((await stored(collection, _id))?.[field]).toStrictEqual(before);
      }

      const document = await model.findById(_id).orFail();
      await expect(
        (async () => {
          document.set(field, next);
          await document.save();
        })(),
      ).rejects.toThrow(field);
      expect((await stored(collection, _id))?.[field]).toStrictEqual(before);
    },
  );

  const replacements: readonly (readonly [
    string,
    (id: ObjectId, replacement: ReturnType<typeof employeeDocument>) => PromiseLike<unknown>,
  ])[] = [
    ['replaceOne', (_id, replacement) => EmployeeModel.replaceOne({ _id }, replacement)],
    [
      'findOneAndReplace',
      (_id, replacement) => EmployeeModel.findOneAndReplace({ _id }, replacement),
    ],
    [
      'bulkWrite replaceOne',
      (_id, replacement) =>
        EmployeeModel.bulkWrite([{ replaceOne: { filter: { _id }, replacement } }]),
    ],
  ];

  it.each(replacements)('OI-27 keeps the employee email through %s', async (_label, replace) => {
    const original = employeeDocument();
    await EmployeeModel.create(original);
    const replacement = { ...original, email: 'replaced@example.test' };

    await Promise.resolve(replace(original._id, replacement)).catch(() => undefined);

    expect((await stored('employees', original._id))?.['email']).toBe(original.email);
  });

  it('keeps accounts.customerId through replaceOne', async () => {
    const original = accountDocument();
    await AccountModel.create(original);
    await AccountModel.replaceOne(
      { _id: original._id },
      { ...original, customerId: newId() },
    ).catch(() => undefined);
    expect((await stored('accounts', original._id))?.['customerId']).toStrictEqual(
      original.customerId,
    );
  });

  it('OI-27 keeps the employee email through every ordinary model update', async () => {
    const { _id, email } = await EmployeeModel.create(employeeDocument());
    const attempts: readonly (() => Promise<unknown>)[] = [
      () => EmployeeModel.updateOne({ _id }, { email: 'a@example.test' }),
      () => EmployeeModel.updateMany({ _id }, { $set: { email: 'b@example.test' } }),
      () => EmployeeModel.findByIdAndUpdate(_id, { $set: { email: 'c@example.test' } }),
      () => EmployeeModel.updateOne({ _id }, { $rename: { email: 'phone' } }),
      async () => {
        const document = await EmployeeModel.findById(_id).orFail();
        document.email = 'd@example.test';
        await document.save();
      },
      async () => {
        const document = await EmployeeModel.findById(_id).orFail();
        await document.updateOne({ email: 'e@example.test' });
      },
      () =>
        EmployeeModel.bulkWrite([
          { updateOne: { filter: { _id }, update: { $set: { email: 'f@example.test' } } } },
        ]),
    ];
    for (const attempt of attempts) {
      await attempt().catch(() => undefined);
      expect((await stored('employees', _id))?.['email']).toBe(email);
    }
  });

  it('keeps createdAt through an update', async () => {
    const { _id, createdAt } = await CustomerModel.create(customerDocument());
    await CustomerModel.updateOne({ _id }, { $set: { createdAt: new Date('2000-01-01') } }).catch(
      () => undefined,
    );
    expect((await stored('customers', _id))?.['createdAt']).toStrictEqual(createdAt);
  });

  it('allows an ordinary update and refreshes updatedAt', async () => {
    const created = await EmployeeModel.create(employeeDocument());
    await EmployeeModel.updateOne({ _id: created._id }, { $set: { firstName: 'Renamed' } });
    const after = await stored('employees', created._id);
    expect(after?.['firstName']).toBe('Renamed');
    expect(after?.['updatedAt']).not.toStrictEqual(created.updatedAt);
  });
});

describe('T-DB-03 invalid values on fixed paths', () => {
  const cases: readonly (readonly [string, string, () => Record<string, unknown>, unknown])[] = [
    ['AuditLog', 'employeeId', () => auditDocument(), 'not-an-id'],
    ['AuditLog', 'entityId', () => auditDocument(), 'not-an-id'],
    ['Transaction', 'sourceAccountId', () => depositDocument(), 'not-an-id'],
    ['Transaction', 'destinationAccountId', () => depositDocument(), 'not-an-id'],
    ['Transaction', 'currency', () => depositDocument(), 5],
    ['Settings', 'timezone', () => settingsDocument(), 5],
    ['Role', 'isSystemRole', () => roleDocument(), 'not-a-boolean'],
  ];

  it.each(cases)(
    'rejects an uncastable %s.%s instead of replacing it',
    async (modelName, path, make, value) => {
      const model = odm.model<Record<string, unknown>>(modelName);

      await expect(model.create({ ...make(), [path]: value })).rejects.toMatchObject(
        mongooseError(/ValidationError/),
      );
      expect(await model.countDocuments()).toBe(0);
    },
  );
});

describe('T-DB-12 bulk write filters', () => {
  it('neutralizes an operator injected into a bulk-write filter', async () => {
    const { _id } = await EmployeeModel.create(employeeDocument());
    const injected: unknown = { $ne: 'nobody@example.test' };

    await Promise.resolve(
      EmployeeModel.bulkWrite([
        { updateMany: { filter: { email: injected as string }, update: { firstName: 'Changed' } } },
      ]),
    ).catch((error: unknown) => {
      expect(error).toMatchObject(mongooseError(/CastError|StrictModeError|StrictQuery/));
    });

    expect((await stored('employees', _id))?.['firstName']).not.toBe('Changed');
  });
});

describe('T-DB-03 loaded documents', () => {
  const changes: readonly (readonly [
    string,
    string,
    () => Record<string, unknown>,
    string,
    unknown,
  ])[] = [
    ['customers', 'Customer', () => customerDocument(), 'firstName', 'Changed'],
    ['accounts', 'Account', () => accountDocument(), 'status', 'frozen'],
    ['employees', 'Employee', () => employeeDocument(), 'firstName', 'Changed'],
    ['roles', 'Role', () => roleDocument(), 'description', 'Changed'],
    ['sessions', 'Session', () => sessionDocument(), 'rotationCount', 1],
    ['settings', 'Settings', () => settingsDocument(), 'bankName', 'Changed Bank'],
  ];

  it.each(changes)(
    'saves a loaded document of %s after a permitted change',
    async (collection, modelName, make, field, next) => {
      const document = make();
      await rawCollection(database.owner(), collection).insertOne({ ...document });
      const loaded = await odm
        .model<Record<string, unknown>>(modelName)
        .findById(document['_id'])
        .orFail();
      loaded.set(field, next);

      await expect(loaded.save()).resolves.toBeDefined();
      expect((await stored(collection, document['_id']))?.[field]).toStrictEqual(next);
    },
  );
});

describe('T-DB-03 append-only models', () => {
  const appendOnly = [
    ['TransactionModel', async () => (await TransactionModel.create(depositDocument()))._id],
    ['AuditLogModel', async () => (await AuditLogModel.create(auditDocument()))._id],
  ] as const;

  it.each(appendOnly)('%s refuses every update and delete', async (name, create) => {
    const _id = await create();
    const collection = name === 'TransactionModel' ? 'transactions' : 'auditLogs';
    const model = odm.model<Record<string, unknown>>(
      name === 'TransactionModel' ? 'Transaction' : 'AuditLog',
    );
    const before = await stored(collection, _id);
    const filter = { _id };
    const attempts: readonly (() => Promise<unknown>)[] = [
      () => model.updateOne(filter, { $set: { createdAt: new Date() } }),
      () => model.updateMany(filter, { $set: { createdAt: new Date() } }),
      () => model.findOneAndUpdate(filter, { $set: { createdAt: new Date() } }),
      () => model.replaceOne(filter, { ...before }),
      () => model.findOneAndReplace(filter, { ...before }),
      () => model.deleteOne(filter),
      () => model.deleteMany(filter),
      () => model.findOneAndDelete(filter),
      () => model.findByIdAndDelete(_id),
      () => model.bulkWrite([{ deleteOne: { filter } }]),
      async () => (await model.findById(_id).orFail()).deleteOne(),
      async () => {
        const loaded = await model.findById(_id).orFail();
        await loaded.updateOne({ createdAt: new Date() });
      },
    ];
    for (const [position, attempt] of attempts.entries()) {
      await expect((async () => attempt())(), `attempt ${String(position)}`).rejects.toBeInstanceOf(
        AppendOnlyViolation,
      );
    }
    // Saving a loaded record is refused too. Which guard answers differs: see the
    // "saves a loaded document" tests.
    const query = model.findById(_id);
    if (name === 'TransactionModel') query.select('+idempotencyKey +requestFingerprint');
    const loaded = await query.orFail();
    await expect(loaded.save()).rejects.toThrow(
      name === 'TransactionModel' ? /immutable|cannot be changed/ : AppendOnlyViolation,
    );
    expect(await stored(collection, _id)).toStrictEqual(before);
  });
});

describe('T-DB-12 default selection and serialization', () => {
  const keysOf = (value: unknown) => Object.keys(JSON.parse(JSON.stringify(value)) as object);

  it('excludes employee secrets by default and from JSON even when selected', async () => {
    const { _id } = await EmployeeModel.create(
      employeeDocument({ passwordHash: FAKE_BCRYPT, credentialToken: credentialToken() }),
    );
    const byDefault = await EmployeeModel.findById(_id).lean().orFail();
    expect(byDefault).not.toHaveProperty('passwordHash');
    expect(byDefault).not.toHaveProperty('credentialToken');

    const selected = await EmployeeModel.findById(_id)
      .select('+passwordHash +credentialToken')
      .orFail();
    expect(selected.passwordHash).toBe(FAKE_BCRYPT);
    for (const hidden of ['passwordHash', 'credentialToken', 'version']) {
      expect(keysOf(selected)).not.toContain(hidden);
    }
  });

  it('hides secrets of a freshly created employee in JSON', async () => {
    const created = await EmployeeModel.create(
      employeeDocument({ passwordHash: FAKE_BCRYPT, credentialToken: credentialToken() }),
    );
    expect(JSON.stringify(created)).not.toContain('$2b$');
    expect(JSON.stringify(created)).not.toContain('tokenHash');
  });

  it('excludes session token hashes', async () => {
    const { _id } = await SessionModel.create(
      sessionDocument({ previousTokenHash: sha256('previous') }),
    );
    const byDefault = await SessionModel.findById(_id).lean().orFail();
    expect(byDefault).not.toHaveProperty('refreshTokenHash');
    expect(byDefault).not.toHaveProperty('previousTokenHash');
    const selected = await SessionModel.findById(_id)
      .select('+refreshTokenHash +previousTokenHash')
      .orFail();
    expect(keysOf(selected)).not.toContain('refreshTokenHash');
    expect(keysOf(selected)).not.toContain('previousTokenHash');
  });

  it('excludes idempotency metadata from reads and serialization', async () => {
    const created = await TransactionModel.create(depositDocument());
    const byDefault = await TransactionModel.findById(created._id).lean().orFail();
    expect(byDefault).not.toHaveProperty('idempotencyKey');
    expect(byDefault).not.toHaveProperty('requestFingerprint');
    expect(created.toJSON()).not.toHaveProperty('idempotencyKey');
    expect(created.toJSON()).not.toHaveProperty('requestFingerprint');
  });

  it('masks the national ID and hides coordination counters in JSON', async () => {
    const { _id } = await CustomerModel.create(customerDocument({ nationalId: '987654321' }));
    const customer = await CustomerModel.findById(_id).orFail();
    const json = JSON.stringify(customer);
    expect(json).toContain('*****4321');
    expect(json).not.toContain('987654321');
    expect(json).not.toContain('activityVersion');
    expect(customer.nationalId).toBe('987654321');

    const role = await RoleModel.create(protectedRoleDocument());
    expect(keysOf(role)).not.toContain('version');
    expect(keysOf(role)).not.toContain('guardVersion');
  });
});
