/**
 * Competing transactions on the real replica set (08 §7). Ordering is fixed with gates
 * and barriers. Each unit of work is test code built from the production coordination
 * writes; the services of later stages do not exist yet.
 */
import type { ClientSession } from 'mongoose';
import { beforeEach, describe, expect, it } from 'vitest';
import {
  creditActiveAccount,
  debitActiveAccount,
} from '../../modules/accounts/account.coordination.js';
import { AccountModel } from '../../modules/accounts/account.model.js';
import {
  replaceCustomerStatus,
  touchActiveCustomer,
} from '../../modules/customers/customer.coordination.js';
import { CustomerModel } from '../../modules/customers/customer.model.js';
import { claimEmployeeVersion } from '../../modules/employees/employee.coordination.js';
import { EmployeeModel } from '../../modules/employees/employee.model.js';
import { takeAdministrationGuard, touchRole } from '../../modules/roles/role.coordination.js';
import { RoleModel } from '../../modules/roles/role.model.js';
import { odm } from '../../shared/odm.js';
import { runInTransaction, TransactionError } from '../../shared/transaction-runner.js';
import { createBarrier, raceInOrder, settle, type Settled } from './support/coordination.js';
import {
  accountDocument,
  customerDocument,
  employeeDocument,
  FAKE_BCRYPT,
  newId,
  type ObjectId,
  protectedRoleDocument,
  roleDocument,
} from './support/fixtures.js';
import { documentCounts, rawCollection, useTestDatabase } from './support/harness.js';
import { balanceOf, BusinessRejection, createFundedAccount, withdraw } from './support/ledger.js';

const database = useTestDatabase();

beforeEach(async () => {
  await database.clean();
});

const rejected = <T>(result: Settled<T>, code: string) => {
  expect(result.ok).toBe(false);
  if (!result.ok) expect(result.error).toMatchObject({ code });
};

describe('T-DB-08 concurrent deductions', () => {
  it.each([
    [1_000n, 400, 2, 200n],
    [500n, 400, 1, 100n],
  ])(
    'two withdrawals from %s of %d: %d succeed',
    async (opening, amountMinor, successes, closing) => {
      const funded = await createFundedAccount(opening);
      const bothRead = createBarrier(2);
      const bodies: number[] = [0, 0];
      const results = await Promise.all(
        bodies.map((_, index) =>
          settle(
            runInTransaction(odm.connection, async (session, attempt) => {
              bodies[index] = attempt;
              // Both transactions hold a snapshot before either writes.
              await AccountModel.findById(funded.accountId).session(session).lean();
              if (attempt === 1) await bothRead.arrive();
              return withdraw({ ...funded, amountMinor }, session);
            }),
          ),
        ),
      );

      expect(results.filter((result) => result.ok)).toHaveLength(successes);
      for (const result of results) if (!result.ok) rejected(result, 'DEBIT_REFUSED');
      expect(bodies.reduce((sum, count) => sum + count, 0)).toBeGreaterThanOrEqual(3);
      expect(await balanceOf(funded.accountId)).toBe(closing);
      expect((await documentCounts(database.owner()))['transactions']).toBe(successes);
    },
  );

  it('never overdraws or loses an update under many concurrent withdrawals', async () => {
    const funded = await createFundedAccount(500n);
    const allRead = createBarrier(10);
    const results = await Promise.all(
      Array.from({ length: 10 }, () =>
        settle(
          runInTransaction(odm.connection, async (session, attempt) => {
            await AccountModel.findById(funded.accountId).session(session).lean();
            if (attempt === 1) await allRead.arrive();
            return withdraw({ ...funded, amountMinor: 100 }, session);
          }),
        ),
      ),
    );

    const successes = results.filter((result) => result.ok).length;
    expect(successes).toBeGreaterThanOrEqual(1);
    expect(successes).toBeLessThanOrEqual(5);
    for (const result of results) {
      if (result.ok) continue;
      expect(
        result.error instanceof BusinessRejection || result.error instanceof TransactionError,
      ).toBe(true);
      expect(result.error).toMatchObject({
        code: expect.stringMatching(/^(DEBIT_REFUSED|CONCURRENT_MODIFICATION)$/) as unknown,
      });
    }
    expect(await balanceOf(funded.accountId)).toBe(500n - 100n * BigInt(successes));

    const ledger = await rawCollection(database.owner(), 'transactions').find().toArray();
    expect(ledger).toHaveLength(successes);
    // The snapshots chain without gaps or duplicates.
    const befores = ledger
      .map((entry) => (entry['balanceSnapshots'] as { beforeMinor: bigint }[])[0]?.beforeMinor)
      .sort((a, b) => Number(b) - Number(a));
    expect(befores).toStrictEqual(
      Array.from({ length: successes }, (_, index) => 500n - 100n * BigInt(index)),
    );
  });

  it('keeps every conditional update within the funds without coordination', async () => {
    const { accountId } = await createFundedAccount(250n);
    const results = await Promise.all(
      Array.from({ length: 6 }, () =>
        settle(
          runInTransaction(odm.connection, (session) =>
            debitActiveAccount(accountId, 100, session),
          ),
        ),
      ),
    );
    const applied = results.filter((result) => result.ok && result.value !== undefined).length;
    for (const result of results) {
      if (!result.ok) expect(result.error).toMatchObject({ code: 'CONCURRENT_MODIFICATION' });
    }
    expect(applied).toBeGreaterThanOrEqual(1);
    expect(applied).toBeLessThanOrEqual(2);
    expect(await balanceOf(accountId)).toBe(250n - 100n * BigInt(applied));
  });
});

describe('T-DB-06 conditional account writes', () => {
  const inTransaction = <T>(work: (session: ClientSession) => Promise<T>) =>
    runInTransaction(odm.connection, work);

  it('debits exactly the balance and refuses one agora more', async () => {
    const { accountId } = await createFundedAccount(100n);
    await expect(inTransaction((s) => debitActiveAccount(accountId, 101, s))).resolves.toBe(
      undefined,
    );
    await expect(
      inTransaction((s) => debitActiveAccount(accountId, 100, s)),
    ).resolves.toStrictEqual({ beforeMinor: 100n, afterMinor: 0n });
    expect(await balanceOf(accountId)).toBe(0n);
  });

  it('credits up to the balance limit and refuses one agora more', async () => {
    const { accountId } = await createFundedAccount(999_999_900n);
    await expect(inTransaction((s) => creditActiveAccount(accountId, 101, s))).resolves.toBe(
      undefined,
    );
    await expect(
      inTransaction((s) => creditActiveAccount(accountId, 100, s)),
    ).resolves.toStrictEqual({ beforeMinor: 999_999_900n, afterMinor: 1_000_000_000n });
    const [stored] = await rawCollection(database.owner(), 'accounts')
      .aggregate([{ $project: { _id: 0, type: { $type: '$balanceMinor' }, version: '$version' } }])
      .toArray();
    expect(stored).toStrictEqual({ type: 'long', version: 1 });
  });

  it.each([
    ['frozen', { status: 'frozen' }],
    ['closed', { status: 'closed', closedAt: new Date() }],
  ])('changes nothing on a %s account', async (_label, state) => {
    const account = await AccountModel.create(accountDocument(state));
    await expect(inTransaction((s) => creditActiveAccount(account._id, 1, s))).resolves.toBe(
      undefined,
    );
    await expect(inTransaction((s) => debitActiveAccount(account._id, 1, s))).resolves.toBe(
      undefined,
    );
    expect(await balanceOf(account._id)).toBe(0n);
  });

  it.each([0, -1, 1.5, 100_000_001])('refuses the amount %d', async (amount) => {
    const { accountId } = await createFundedAccount(100n);
    await expect(
      inTransaction(async (s) => debitActiveAccount(accountId, amount, s)),
    ).rejects.toMatchObject({ name: 'MoneyError' });
  });
});

describe('T-DB-08 financial activity and customer suspension (BR-CON-01)', () => {
  const suspend = (customerId: ObjectId) => async (session: ClientSession) => {
    if (!(await replaceCustomerStatus(customerId, 'active', 'suspended', session, new Date()))) {
      throw new BusinessRejection('INVALID_STATUS_TRANSITION');
    }
  };

  it('lets the withdrawal commit first; the suspension retries and then applies', async () => {
    const funded = await createFundedAccount(1_000n);
    const race = await raceInOrder(
      (session) => withdraw({ ...funded, amountMinor: 400 }, session),
      suspend(funded.customerId),
    );
    expect([race.first.ok, race.second.ok, race.secondAttempts]).toStrictEqual([true, true, 2]);
    expect(await balanceOf(funded.accountId)).toBe(600n);
    expect(await CustomerModel.findById(funded.customerId).lean()).toMatchObject({
      status: 'suspended',
      activityVersion: 2,
    });
  });

  it('lets the suspension commit first; the withdrawal retries and is refused', async () => {
    const funded = await createFundedAccount(1_000n);
    const race = await raceInOrder(suspend(funded.customerId), (session) =>
      withdraw({ ...funded, amountMinor: 400 }, session),
    );
    expect([race.first.ok, race.secondAttempts]).toStrictEqual([true, 2]);
    rejected(race.second, 'CUSTOMER_NOT_ACTIVE');
    expect(await balanceOf(funded.accountId)).toBe(1_000n);
    expect((await documentCounts(database.owner()))['transactions']).toBe(0);
  });

  it('conflicts even when the suspension read the customer before the withdrawal', async () => {
    const funded = await createFundedAccount(1_000n);
    let attempts = 0;
    await runInTransaction(odm.connection, async (session, attempt) => {
      attempts = attempt;
      await CustomerModel.findById(funded.customerId).session(session).lean();
      if (attempt === 1) {
        // A separate unit of work commits after this snapshot was taken.
        const outside = await odm.connection.startSession();
        try {
          outside.startTransaction();
          await touchActiveCustomer(funded.customerId, outside);
          await outside.commitTransaction();
        } finally {
          await outside.endSession();
        }
      }
      await suspend(funded.customerId)(session);
    });
    expect(attempts).toBe(2);
  });
});

describe('T-DB-08 freezing and withdrawal (BR-CON-03)', () => {
  it('refuses the withdrawal that raced a committed freeze', async () => {
    const funded = await createFundedAccount(1_000n);
    const race = await raceInOrder(
      async (session) => {
        await AccountModel.updateOne(
          { _id: funded.accountId, status: 'active' },
          { $set: { status: 'frozen' }, $inc: { version: 1 } },
          { session },
        );
      },
      (session) => withdraw({ ...funded, amountMinor: 400 }, session),
    );
    expect([race.first.ok, race.secondAttempts]).toStrictEqual([true, 2]);
    rejected(race.second, 'DEBIT_REFUSED');
    expect(await balanceOf(funded.accountId)).toBe(1_000n);
  });
});

describe('T-DB-08 account opening and customer inactivation (BR-CON-02)', () => {
  const open = (customerId: ObjectId) => async (session: ClientSession) => {
    if (!(await touchActiveCustomer(customerId, session))) {
      throw new BusinessRejection('CUSTOMER_NOT_ACTIVE');
    }
    await AccountModel.create([accountDocument({ customerId })], { session });
  };
  const inactivate = (customerId: ObjectId) => async (session: ClientSession) => {
    if (!(await replaceCustomerStatus(customerId, 'active', 'inactive', session, new Date()))) {
      throw new BusinessRejection('INVALID_STATUS_TRANSITION');
    }
    const openAccounts = await AccountModel.countDocuments({
      customerId,
      status: odm.trusted({ $ne: 'closed' }),
    }).session(session);
    if (openAccounts > 0) throw new BusinessRejection('CUSTOMER_HAS_OPEN_ACCOUNTS');
  };

  it('keeps the customer active when the account was opened first', async () => {
    const { _id } = await CustomerModel.create(customerDocument());
    const race = await raceInOrder(open(_id), inactivate(_id));
    expect([race.first.ok, race.secondAttempts]).toStrictEqual([true, 2]);
    rejected(race.second, 'CUSTOMER_HAS_OPEN_ACCOUNTS');
    expect((await CustomerModel.findById(_id).orFail()).status).toBe('active');
    expect(await AccountModel.countDocuments({ customerId: _id })).toBe(1);
  });

  it('opens no account when the inactivation committed first', async () => {
    const { _id } = await CustomerModel.create(customerDocument());
    const race = await raceInOrder(inactivate(_id), open(_id));
    expect([race.first.ok, race.secondAttempts]).toStrictEqual([true, 2]);
    rejected(race.second, 'CUSTOMER_NOT_ACTIVE');
    expect((await CustomerModel.findById(_id).orFail()).status).toBe('inactive');
    expect(await AccountModel.countDocuments({ customerId: _id })).toBe(0);
  });
});

async function createProtectedRole() {
  const role = protectedRoleDocument();
  await RoleModel.create(role);
  return role;
}

describe('T-DB-08 role assignment and deletion (BR-CON-05)', () => {
  const assign = (roleId: ObjectId) => async (session: ClientSession) => {
    await takeAdministrationGuard(session);
    if (!(await touchRole(roleId, session))) throw new BusinessRejection('ROLE_NOT_FOUND');
    await EmployeeModel.create([employeeDocument({ roleId })], { session });
  };
  const remove = (roleId: ObjectId) => async (session: ClientSession) => {
    await takeAdministrationGuard(session);
    if ((await EmployeeModel.countDocuments({ roleId }).session(session)) > 0) {
      throw new BusinessRejection('ROLE_IN_USE');
    }
    await RoleModel.deleteOne({ _id: roleId }, { session });
  };

  async function arrange() {
    await createProtectedRole();
    return (await RoleModel.create(roleDocument()))._id;
  }

  it('refuses the deletion when the assignment committed first', async () => {
    const roleId = await arrange();
    const race = await raceInOrder(assign(roleId), remove(roleId));
    expect([race.first.ok, race.secondAttempts]).toStrictEqual([true, 2]);
    rejected(race.second, 'ROLE_IN_USE');
    expect(await RoleModel.countDocuments({ _id: roleId })).toBe(1);
    expect(await EmployeeModel.countDocuments({ roleId })).toBe(1);
  });

  it('refuses the assignment when the deletion committed first', async () => {
    const roleId = await arrange();
    const race = await raceInOrder(remove(roleId), assign(roleId));
    expect([race.first.ok, race.secondAttempts]).toStrictEqual([true, 2]);
    rejected(race.second, 'ROLE_NOT_FOUND');
    expect(await RoleModel.countDocuments({ _id: roleId })).toBe(0);
    expect(await EmployeeModel.countDocuments({ roleId })).toBe(0);
  });

  it('conflicts on the role alone when no guard is taken', async () => {
    const roleId = await arrange();
    const race = await raceInOrder(
      (session) => touchRole(roleId, session),
      async (session) => {
        await RoleModel.deleteOne({ _id: roleId }, { session });
      },
    );
    expect([race.first.ok, race.second.ok, race.secondAttempts]).toStrictEqual([true, true, 2]);
  });

  it('fails when the protected role is missing', async () => {
    await expect(
      runInTransaction(odm.connection, (session) => takeAdministrationGuard(session)),
    ).rejects.toThrow('The protected role is missing.');
  });
});

describe('T-DB-08 administration guard (BR-CON-07)', () => {
  const deactivate = (target: ObjectId, roleId: ObjectId) => async (session: ClientSession) => {
    await takeAdministrationGuard(session);
    const others = await EmployeeModel.countDocuments({
      _id: odm.trusted({ $ne: target }),
      roleId,
      status: 'active',
      activatedAt: odm.trusted({ $ne: null }),
    }).session(session);
    if (others === 0) throw new BusinessRejection('LAST_ADMINISTRATOR');
    await EmployeeModel.updateOne(
      { _id: target },
      { $set: { status: 'inactive' }, $inc: { version: 1 } },
      { session },
    );
  };

  async function twoAdministrators() {
    const role = await createProtectedRole();
    const make = () =>
      EmployeeModel.create(
        employeeDocument({ roleId: role._id, activatedAt: new Date(), passwordHash: FAKE_BCRYPT }),
      );
    return { roleId: role._id, a: (await make())._id, b: (await make())._id };
  }

  it('serializes two administrators deactivating each other', async () => {
    const { roleId, a, b } = await twoAdministrators();
    const race = await raceInOrder(deactivate(b, roleId), deactivate(a, roleId));
    expect([race.first.ok, race.secondAttempts]).toStrictEqual([true, 2]);
    rejected(race.second, 'LAST_ADMINISTRATOR');
    expect(await EmployeeModel.countDocuments({ status: 'active' })).toBe(1);
  });

  it('leaves exactly one active administrator when both start together', async () => {
    const { roleId, a, b } = await twoAdministrators();
    const results = await Promise.all(
      [a, b].map((target) => settle(runInTransaction(odm.connection, deactivate(target, roleId)))),
    );
    expect(results.filter((result) => result.ok)).toHaveLength(1);
    for (const result of results) if (!result.ok) rejected(result, 'LAST_ADMINISTRATOR');
    expect(await EmployeeModel.countDocuments({ status: 'active' })).toBe(1);
    expect((await RoleModel.findById(roleId).orFail()).guardVersion).toBe(1);
  });
});

describe('T-DB-08 employee version claims (BR-CON-08)', () => {
  const claim = (id: ObjectId, version: number) => (session: ClientSession) =>
    claimEmployeeVersion(id, version, session);

  it('lets only the first of two claims of one version win', async () => {
    const { _id } = await EmployeeModel.create(employeeDocument());
    const race = await raceInOrder(claim(_id, 0), claim(_id, 0));
    expect(race.first).toStrictEqual({ ok: true, value: true });
    expect(race.second).toStrictEqual({ ok: true, value: false });
    expect(race.secondAttempts).toBe(2);
    expect((await EmployeeModel.findById(_id).orFail()).version).toBe(1);
  });

  it('refuses a stale version and an unknown employee', async () => {
    const { _id } = await EmployeeModel.create(employeeDocument({ version: 3 }));
    await expect(runInTransaction(odm.connection, claim(_id, 2))).resolves.toBe(false);
    await expect(runInTransaction(odm.connection, claim(newId(), 0))).resolves.toBe(false);
  });
});

describe('T-DB-08 coordination writes keep updatedAt', () => {
  it('does not change updatedAt on customers, roles, or employees', async () => {
    const guard = await createProtectedRole();
    const customer = await CustomerModel.create(customerDocument());
    const role = await RoleModel.create(roleDocument());
    const employee = await EmployeeModel.create(employeeDocument({ roleId: role._id }));
    const read = async () => {
      const find = async (name: string, id: ObjectId): Promise<unknown> => {
        const found = await rawCollection(database.owner(), name).findOne({ _id: id });
        const updatedAt: unknown = found?.['updatedAt'];
        return updatedAt;
      };
      return [
        await find('customers', customer._id),
        await find('roles', guard._id),
        await find('roles', role._id),
        await find('employees', employee._id),
      ];
    };
    const before = await read();

    await runInTransaction(odm.connection, async (session) => {
      await expect(touchActiveCustomer(customer._id, session)).resolves.toBe(true);
      await takeAdministrationGuard(session);
      await expect(touchRole(role._id, session)).resolves.toBe(true);
      await expect(claimEmployeeVersion(employee._id, 0, session)).resolves.toBe(true);
    });

    expect(before.every((value) => value instanceof Date)).toBe(true);
    expect(await read()).toStrictEqual(before);
    expect((await CustomerModel.findById(customer._id).orFail()).activityVersion).toBe(1);
    expect((await RoleModel.findById(role._id).orFail()).version).toBe(1);
  });

  it('changes updatedAt for a real status change', async () => {
    const customer = await CustomerModel.create(customerDocument());
    await runInTransaction(odm.connection, (session) =>
      replaceCustomerStatus(customer._id, 'active', 'suspended', session, new Date()),
    );
    const after = await CustomerModel.findById(customer._id).orFail();
    expect(after.updatedAt.getTime()).toBeGreaterThan(customer.updatedAt.getTime());
  });

  it.each(['suspended', 'inactive'])('does not touch a %s customer', async (status) => {
    const customer = await CustomerModel.create(customerDocument({ status }));
    await expect(
      runInTransaction(odm.connection, (session) => touchActiveCustomer(customer._id, session)),
    ).resolves.toBe(false);
    await expect(
      runInTransaction(odm.connection, (session) =>
        replaceCustomerStatus(customer._id, 'active', 'inactive', session, new Date()),
      ),
    ).resolves.toBe(false);
  });
});
