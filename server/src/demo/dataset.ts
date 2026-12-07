/**
 * The second part of the demo dataset: more customers, a longer ledger, and every
 * account and customer status. Like `seeds/demo-data.ts`, nothing writes a balance: every
 * amount is produced by the ledger services with a fixed idempotency key, and a
 * repeated run replays instead of moving money again. All people are synthetic (reserved
 * national IDs 990000007 and up).
 */
import { createHash } from 'node:crypto';
import type { Types } from 'mongoose';
import { AccountModel } from '../modules/accounts/account.model.js';
import { createAccountService } from '../modules/accounts/account.service.js';
import { CustomerModel } from '../modules/customers/customer.model.js';
import { createCustomerBodySchema } from '../modules/customers/customer.schemas.js';
import { createCustomerService } from '../modules/customers/customer.service.js';
import { createFinancialService } from '../modules/transactions/financial.service.js';
import { Types as ObjectIds } from '../shared/odm.js';
import {
  createActorHolder,
  DemoDataError,
  type DemoOperation,
  findAdministrator,
  requestIdOf,
  requestOf,
  type SeedOptions,
  type Slot,
} from '../seeds/demo-data.js';

type AccountType = 'current' | 'savings';
interface ExtraCustomer {
  readonly firstName: string;
  readonly lastName: string;
  readonly accounts: readonly AccountType[];
  /** Applied after the ledger is complete. */
  readonly finalStatus?: 'suspended' | 'inactive';
}

const EXTRA_CUSTOMERS: readonly ExtraCustomer[] = [
  {
    firstName: 'Lior',
    lastName: 'Demo-Mizrahi',
    accounts: ['current', 'savings'],
    finalStatus: 'suspended',
  },
  { firstName: 'Rana', lastName: 'Demo-Saleh', accounts: ['current'] },
  { firstName: 'Eitan', lastName: 'Demo-Katz', accounts: ['savings'] },
  { firstName: 'Layla', lastName: 'Demo-Haddad', accounts: ['current', 'savings'] },
  { firstName: 'Daniel', lastName: 'Demo-Shapiro', accounts: ['current'], finalStatus: 'inactive' },
  { firstName: 'Hana', lastName: 'Demo-Mansour', accounts: ['current', 'savings'] },
];
/** Customer index (within the extras) whose single account is frozen / closed at the end. */
const FROZEN: Slot = [1, 0];
/** Emptied and closed; the inactive customer must hold no open account (BR-CUS). */
const CLOSED: readonly Slot[] = [
  [2, 0],
  [4, 0],
];
const FIRST_EXTRA_NUMBER = 7;

/** A deterministic ledger: every spend is covered by the simulated balance before it. */
export function planExtraOperations(): readonly DemoOperation[] {
  const slots: Slot[] = EXTRA_CUSTOMERS.flatMap((customer, c) =>
    customer.accounts.map((_, a): Slot => [c, a]),
  );
  const balance = new Map<string, number>();
  const key = ([c, a]: Slot) => `${String(c)}:${String(a)}`;
  const operations: DemoOperation[] = [];
  let state = 20_261_206;
  const next = (bound: number) => {
    state = (Math.imul(state, 1_103_515_245) + 12_345) >>> 0;
    return (state >>> 8) % bound;
  };
  for (const slot of slots) {
    const amountMinor = 400_000 + next(40) * 25_000;
    operations.push({ operation: 'deposit', to: slot, amountMinor });
    balance.set(key(slot), amountMinor);
  }
  for (let step = 0; step < 36; step += 1) {
    const kind = next(4);
    const from = slots[next(slots.length)] as Slot;
    const to = slots[next(slots.length)] as Slot;
    const available = balance.get(key(from)) ?? 0;
    const amountMinor = 5_000 + next(120) * 1_250;
    if (kind === 0 || (kind === 3 && available < amountMinor)) {
      operations.push({ operation: 'deposit', to: from, amountMinor });
      balance.set(key(from), available + amountMinor);
    } else if (available >= amountMinor && kind === 1) {
      operations.push({ operation: 'withdrawal', from, amountMinor });
      balance.set(key(from), available - amountMinor);
    } else if (available >= amountMinor && key(from) !== key(to)) {
      operations.push({ operation: 'transfer', from, to, amountMinor });
      balance.set(key(from), available - amountMinor);
      balance.set(key(to), (balance.get(key(to)) ?? 0) + amountMinor);
    }
  }
  // The accounts that will be closed are emptied first.
  for (const slot of CLOSED) {
    const remaining = balance.get(key(slot)) ?? 0;
    if (remaining > 0)
      operations.push({ operation: 'withdrawal', from: slot, amountMinor: remaining });
  }
  return operations;
}

const keyOf = (index: number) => {
  const hex = createHash('sha256')
    .update(`bankmanager-demo-data/v2/${String(index)}`)
    .digest('hex');
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-4${hex.slice(13, 16)}-8${hex.slice(17, 20)}-${hex.slice(20, 32)}`;
};

export interface ExtraDatasetSummary {
  readonly customersCreated: number;
  readonly operations: number;
}

export async function seedDemoExtras({
  now: realNow,
  timeline,
  range = [0.5, 1],
}: SeedOptions): Promise<ExtraDatasetSummary> {
  const now = timeline?.now ?? realNow;
  const holder = createActorHolder(await findAdministrator(), realNow);
  try {
    timeline?.at(range[0]);
    const customers = createCustomerService({ now });
    const accounts = createAccountService({ now });
    const money = createFinancialService({ now });
    const accountIds: string[][] = [];
    const customerIds: Types.ObjectId[] = [];
    let customersCreated = 0;

    for (const [index, extra] of EXTRA_CUSTOMERS.entries()) {
      const n = FIRST_EXTRA_NUMBER + index;
      const nationalId = `9900000${String(n).padStart(2, '0')}`;
      const existing = await CustomerModel.findOne({ nationalId }, { _id: 1, firstName: 1 }).lean();
      if (existing !== null && existing.firstName !== extra.firstName) {
        throw new DemoDataError(`National ID ${nationalId} belongs to another customer.`);
      }
      let customerId = existing?._id;
      if (customerId === undefined) {
        const created = await customers.create(
          await holder.get(),
          createCustomerBodySchema.parse({
            firstName: extra.firstName,
            lastName: extra.lastName,
            nationalId,
            email: `demo.customer${String(n)}@example.test`,
            phone: `+9725000002${String(n).padStart(2, '0')}`,
            dateOfBirth: `19${String(70 + n)}-0${String((n % 9) + 1)}-1${String(n % 9)}`,
            address: `${String(n)} Synthetic Avenue, Demo City`,
          }),
          requestIdOf(`extra-customer-${String(n)}`),
        );
        customerId = new ObjectIds.ObjectId(created.id);
        customersCreated += 1;
      }
      customerIds.push(customerId);
      const opened = await AccountModel.find({ customerId }, { _id: 1 })
        .sort({ createdAt: 1, _id: 1 })
        .lean();
      for (const type of extra.accounts.slice(opened.length)) {
        const account = await accounts.open(
          await holder.get(),
          customerId,
          type,
          requestIdOf(`extra-account-${String(n)}`),
        );
        opened.push({ _id: new ObjectIds.ObjectId(account.id) });
      }
      accountIds.push(opened.map((account) => account._id.toHexString()));
    }

    const accountIdOf = ([c, a]: Slot) => {
      const id = accountIds[c]?.[a];
      if (id === undefined) throw new DemoDataError('The demo account plan is inconsistent.');
      return id;
    };
    const plan = planExtraOperations();
    for (const [index, operation] of plan.entries()) {
      // Customers and accounts exist at the start of this part; the ledger spreads to now.
      timeline?.at(range[0] + ((range[1] - range[0]) * (index + 1)) / (plan.length + 1));
      const actor = await holder.get();
      const idempotencyKey = keyOf(index);
      const request = requestOf(operation, accountIdOf, 1_000 + index);
      await money.register(actor, idempotencyKey, request);
      await money.executeByKey(
        actor,
        idempotencyKey,
        request,
        requestIdOf(`extra-op-${String(index)}`),
      );
    }

    const frozen = AccountModel.findById(accountIdOf(FROZEN), { status: 1 }).lean();
    if ((await frozen)?.status === 'active') {
      await accounts.changeStatus(
        await holder.get(),
        new ObjectIds.ObjectId(accountIdOf(FROZEN)),
        'freeze',
        requestIdOf('extra-freeze'),
      );
    }
    for (const slot of CLOSED) {
      const closed = await AccountModel.findById(accountIdOf(slot), { status: 1 }).lean();
      if (closed?.status === 'active') {
        await accounts.changeStatus(
          await holder.get(),
          new ObjectIds.ObjectId(accountIdOf(slot)),
          'close',
          requestIdOf('extra-close'),
        );
      }
    }
    for (const [index, extra] of EXTRA_CUSTOMERS.entries()) {
      const id = customerIds[index];
      if (extra.finalStatus === undefined || id === undefined) continue;
      const current = await CustomerModel.findById(id, { status: 1 }).lean();
      if (current?.status === 'active') {
        await customers.changeStatus(
          await holder.get(),
          id,
          extra.finalStatus,
          requestIdOf(`extra-status-${String(index)}`),
        );
      }
    }
    return { customersCreated, operations: plan.length };
  } finally {
    await holder.close();
  }
}
