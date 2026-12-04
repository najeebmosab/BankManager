/**
 * The ledger-based demo data (08 §8, FD-06) on the real replica set, test database only:
 * produced through the services, every invariant holds, a repeated run moves no money,
 * the seed's own session is revoked, and the development database is refused without
 * the owner's explicit confirmation. All data is synthetic.
 */
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { instanceLayout } from '../../../scripts/db/lib/layout.js';
import { seedDemo } from '../../../scripts/db/lib/commands.js';
import {
  DEMO_CUSTOMERS,
  DEMO_OPERATIONS,
  DemoDataError,
  demoOperationKey,
  seedDemoData,
} from '../../seeds/demo-data.js';
import { ALL_KEYS } from './support/administration.js';
import { type AuthApp, authData, startAuthApp } from './support/auth.js';
import { financialTools } from './support/financial.js';
import { protectedRoleDocument } from './support/fixtures.js';
import { useTestDatabase } from './support/harness.js';

const data = authData(useTestDatabase());
let app: AuthApp;
const money = financialTools(data, () => app);
const now = () => new Date();

beforeAll(async () => {
  app = await startAuthApp();
});

afterAll(() => {
  app.close();
});

async function administrator() {
  const role = protectedRoleDocument({ permissionIds: data.ids(ALL_KEYS) });
  await data.raw('roles').insertOne(role);
  return data.employee(app, { roleId: role._id });
}

beforeEach(async () => {
  await data.reset();
  money.openings.clear();
});

describe('demo data through the ledger (FD-06)', () => {
  it('creates customers, accounts, and movements whose balances reconcile', async () => {
    const admin = await administrator();
    const summary = await seedDemoData({ now });
    const plannedAccounts = DEMO_CUSTOMERS.reduce((sum, c) => sum + c.accounts.length, 0);
    expect(summary).toStrictEqual({
      customersCreated: DEMO_CUSTOMERS.length,
      accountsOpened: plannedAccounts,
      operationsExecuted: DEMO_OPERATIONS.length,
      operationsReplayed: 0,
    });
    expect(await data.raw('customers').countDocuments()).toBe(DEMO_CUSTOMERS.length);
    expect(await data.raw('accounts').countDocuments()).toBe(plannedAccounts);
    expect(await money.ledger()).toHaveLength(DEMO_OPERATIONS.length);
    // Every operation went through registration and execution; none is left pending.
    const operations = await money.operations();
    expect(operations).toHaveLength(DEMO_OPERATIONS.length);
    expect(operations.every((operation) => operation['status'] === 'executed')).toBe(true);
    // Every movement is audited as the administrator; nothing else acted.
    const audits = await data
      .raw('auditLogs')
      .find({ action: /^transaction\./ })
      .toArray();
    expect(audits).toHaveLength(DEMO_OPERATIONS.length);
    expect(audits.every((entry) => String(entry['employeeId']) === String(admin._id))).toBe(true);
    // The total equals deposits minus withdrawals, from the ledger alone.
    const net = DEMO_OPERATIONS.reduce(
      (sum, op) =>
        sum +
        (op.operation === 'deposit'
          ? op.amountMinor
          : op.operation === 'withdrawal'
            ? -op.amountMinor
            : 0),
      0,
    );
    const balances = await data.raw('accounts').find().toArray();
    expect(balances.reduce((sum, account) => sum + (account['balanceMinor'] as bigint), 0n)).toBe(
      BigInt(net),
    );
    // INV-01 to INV-09 over everything the seed wrote.
    await money.invariants();
    // The seed's session ended with it.
    const sessions = await data.sessions();
    expect(sessions).toHaveLength(1);
    expect(sessions[0]).toMatchObject({ revokedReason: 'logout' });
  });

  it('is additive and repeatable: a second run creates nothing and moves no money', async () => {
    await administrator();
    await seedDemoData({ now });
    const before = await money.state();
    const again = await seedDemoData({ now });
    expect(again).toStrictEqual({
      customersCreated: 0,
      accountsOpened: 0,
      operationsExecuted: 0,
      operationsReplayed: DEMO_OPERATIONS.length,
    });
    expect(await money.state()).toStrictEqual(before);
    await money.invariants();
  });

  it('leaves existing data untouched and refuses a national ID it did not create', async () => {
    await administrator();
    const other = await money.account(777n);
    await data
      .raw('customers')
      .updateOne(
        { _id: other.customerId },
        { $set: { nationalId: DEMO_CUSTOMERS[2]?.nationalId ?? '' } },
      );
    const before = await money.state();
    await expect(seedDemoData({ now })).rejects.toBeInstanceOf(DemoDataError);
    const after = await money.state();
    // Earlier demo customers may have been created; nothing existing changed.
    expect(after.accounts.find((a) => String(a['_id']) === other.id)).toStrictEqual(
      before.accounts.find((a) => String(a['_id']) === other.id),
    );
    expect(await money.balance(other.accountId)).toBe(777n);
    expect(await money.ledger()).toHaveLength(0);
  });

  it('refuses to run without an active administrator', async () => {
    await expect(seedDemoData({ now })).rejects.toBeInstanceOf(DemoDataError);
    expect(await data.raw('customers').countDocuments()).toBe(0);
  });

  it('uses a stable, distinct, lowercase UUID per operation', () => {
    const keys = DEMO_OPERATIONS.map((_, index) => demoOperationKey(index));
    expect(new Set(keys).size).toBe(keys.length);
    for (const key of keys)
      expect(key).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-8[0-9a-f]{3}-[0-9a-f]{12}$/);
    expect(demoOperationKey(0)).toBe(keys[0]);
  });
});

describe('the seed-demo command guard', () => {
  it('refuses the development database without the explicit confirmation, before connecting', () => {
    const layout = instanceLayout(process.env, 'development');
    expect(() => seedDemo(layout, { NODE_ENV: 'development' })).toThrow(/SEED_DEMO_DATA_CONFIRM/);
    expect(() =>
      seedDemo(layout, { NODE_ENV: 'development', SEED_DEMO_DATA_CONFIRM: 'yes' }),
    ).toThrow(/SEED_DEMO_DATA_CONFIRM/);
  });

  it('refuses a NODE_ENV that does not match the target', () => {
    const layout = instanceLayout(process.env, 'test');
    expect(() => seedDemo(layout, { NODE_ENV: 'development' })).toThrow(/NODE_ENV=test/);
    expect(() => seedDemo(layout, {})).toThrow(/NODE_ENV=test/);
  });
});
