/**
 * Synthetic financial demo data (08 §8, FD-06): customers, accounts, and balances that
 * are produced only through the application's own services and ledger operations, so
 * that every invariant holds (no balance is ever written directly).
 *
 * It acts as the development administrator (the active, activated holder of the
 * protected role) inside one short-lived session of its own, which it revokes at the
 * end. It is repeatable and additive:
 *
 * - customers are found by their synthetic national ID before one is created;
 * - accounts are opened only up to the planned number per customer;
 * - each money operation has a fixed idempotency key, so a repeated or interrupted run
 *   replays what already happened and never moves money twice (BR-IDM-04).
 *
 * It never deletes or changes anything else. The command refuses the development
 * database unless the caller confirms it explicitly (FD-06: separate owner approval).
 */
import { createHash, randomBytes } from 'node:crypto';
import type { AuthDependencies } from '../modules/auth/dependencies.js';
import { createEndedSessions } from '../modules/auth/ended-sessions.js';
import { type AuthenticatedActor, loadActor } from '../modules/auth/identity.js';
import { createSession, revokeSession } from '../modules/auth/session.service.js';
import { AccountModel } from '../modules/accounts/account.model.js';
import { createAccountService } from '../modules/accounts/account.service.js';
import { CustomerModel } from '../modules/customers/customer.model.js';
import { createCustomerBodySchema } from '../modules/customers/customer.schemas.js';
import { createCustomerService } from '../modules/customers/customer.service.js';
import { EmployeeModel } from '../modules/employees/employee.model.js';
import { SYSTEM_ADMINISTRATOR_KEY } from '../modules/roles/default-roles.js';
import { RoleModel } from '../modules/roles/role.model.js';
import {
  createFinancialService,
  type FinancialRequestInput,
} from '../modules/transactions/financial.service.js';
import { AppError } from '../shared/errors.js';
import type { Types } from 'mongoose';
import { odm, Types as ObjectIds } from '../shared/odm.js';
import { runInTransaction } from '../shared/transaction-runner.js';

export class DemoDataError extends Error {
  override readonly name = 'DemoDataError';
}

interface DemoCustomer {
  readonly firstName: string;
  readonly lastName: string;
  readonly nationalId: string;
  readonly email: string;
  readonly phone: string;
  readonly dateOfBirth: string;
  readonly address: string;
  readonly accounts: readonly ('current' | 'savings')[];
}

/** Synthetic people only: reserved national IDs 990000001 to 990000006 (OI-10). */
export const DEMO_CUSTOMERS: readonly DemoCustomer[] = [
  ['Noa', 'Demo-Levi', ['current', 'savings']],
  ['Amir', 'Demo-Haddad', ['current']],
  ['Maya', 'Demo-Cohen', ['current', 'savings']],
  ['Yousef', 'Demo-Khoury', ['current']],
  ['Tamar', 'Demo-Peretz', ['savings']],
  ['Omar', 'Demo-Nasser', ['current']],
].map(([firstName, lastName, accounts], index) => {
  const n = String(index + 1);
  return {
    firstName: String(firstName),
    lastName: String(lastName),
    nationalId: `99000000${n}`,
    email: `demo.customer${n}@example.test`,
    phone: `+97250000010${n}`,
    dateOfBirth: `198${n}-0${n}-1${n}`,
    address: `${n} Synthetic Street, Demo City`,
    accounts: accounts as DemoCustomer['accounts'],
  };
});

/** An account of the plan: customer index and the position of the account. */
export type Slot = readonly [customer: number, account: number];

export type DemoOperation =
  | { readonly operation: 'deposit'; readonly to: Slot; readonly amountMinor: number }
  | { readonly operation: 'withdrawal'; readonly from: Slot; readonly amountMinor: number }
  | {
      readonly operation: 'transfer';
      readonly from: Slot;
      readonly to: Slot;
      readonly amountMinor: number;
    };

/** In order; every withdrawal and transfer is covered by what precedes it. */
export const DEMO_OPERATIONS: readonly DemoOperation[] = [
  { operation: 'deposit', to: [0, 0], amountMinor: 1_250_000 },
  { operation: 'deposit', to: [0, 1], amountMinor: 3_000_000 },
  { operation: 'deposit', to: [1, 0], amountMinor: 480_000 },
  { operation: 'deposit', to: [2, 0], amountMinor: 2_200_050 },
  { operation: 'deposit', to: [2, 1], amountMinor: 900_000 },
  { operation: 'deposit', to: [3, 0], amountMinor: 75_000 },
  { operation: 'deposit', to: [4, 0], amountMinor: 5_000_000 },
  { operation: 'deposit', to: [5, 0], amountMinor: 160_000 },
  { operation: 'withdrawal', from: [0, 0], amountMinor: 120_000 },
  { operation: 'transfer', from: [0, 1], to: [0, 0], amountMinor: 500_000 },
  { operation: 'transfer', from: [2, 0], to: [1, 0], amountMinor: 315_025 },
  { operation: 'withdrawal', from: [1, 0], amountMinor: 60_000 },
  { operation: 'transfer', from: [4, 0], to: [3, 0], amountMinor: 1_000_000 },
  { operation: 'withdrawal', from: [3, 0], amountMinor: 250_000 },
  { operation: 'deposit', to: [5, 0], amountMinor: 40_000 },
  { operation: 'transfer', from: [5, 0], to: [2, 1], amountMinor: 99_999 },
  { operation: 'withdrawal', from: [2, 1], amountMinor: 10_000 },
  { operation: 'deposit', to: [1, 0], amountMinor: 12_345 },
];

/** A fixed, lowercase UUID per operation: a repeated run replays instead of executing. */
export function demoOperationKey(index: number): string {
  const hex = createHash('sha256')
    .update(`bankmanager-demo-data/v1/${String(index)}`)
    .digest('hex');
  return [
    hex.slice(0, 8),
    hex.slice(8, 12),
    `4${hex.slice(13, 16)}`,
    `8${hex.slice(17, 20)}`,
    hex.slice(20, 32),
  ].join('-');
}

export interface DemoDataSummary {
  readonly customersCreated: number;
  readonly accountsOpened: number;
  readonly operationsExecuted: number;
  readonly operationsReplayed: number;
}

export const requestIdOf = (step: string) => `demo-data-${step}`;

/** The active, activated holder of the protected role (OI-18 seed). */
export async function findAdministrator(): Promise<Types.ObjectId> {
  const role = await RoleModel.findOne({ systemKey: SYSTEM_ADMINISTRATOR_KEY }, { _id: 1 }).lean();
  const administrator =
    role === null
      ? null
      : await EmployeeModel.findOne(
          { roleId: role._id, status: 'active', activatedAt: odm.trusted({ $ne: null }) },
          { _id: 1 },
        )
          .sort({ createdAt: 1, _id: 1 })
          .lean();
  if (administrator === null) {
    throw new DemoDataError(
      'No active, activated administrator exists: run the administrator seed first.',
    );
  }
  return administrator._id;
}

/** A session of the administrator for this run only; revoked by the caller. */
export async function openSession(
  employeeId: Types.ObjectId,
  now: () => Date,
): Promise<AuthenticatedActor> {
  const id = new ObjectIds.ObjectId();
  await runInTransaction(odm.connection, (session) =>
    createSession(
      {
        id,
        employeeId,
        // Nobody can present a refresh token for this hash: the session is server-side only.
        refreshTokenHash: createHash('sha256').update(randomBytes(32)).digest('hex'),
        rememberMe: false,
        now: now(),
      },
      session,
    ),
  );
  const actor = await loadActor(
    { employeeId: employeeId.toHexString(), sessionId: id.toHexString() },
    now(),
    createEndedSessions(),
  );
  if (actor === undefined) throw new DemoDataError('The administrator cannot use a session.');
  return actor;
}

export function requestOf(
  operation: DemoOperation,
  accountIdOf: (slot: Slot) => string,
  index: number,
): FinancialRequestInput {
  const description = `Synthetic demo ${operation.operation} ${String(index + 1)}`;
  switch (operation.operation) {
    case 'deposit':
      return {
        operation: 'deposit',
        destinationAccountId: accountIdOf(operation.to),
        amountMinor: operation.amountMinor,
        description,
      };
    case 'withdrawal':
      return {
        operation: 'withdrawal',
        sourceAccountId: accountIdOf(operation.from),
        amountMinor: operation.amountMinor,
        description,
      };
    case 'transfer':
      return {
        operation: 'transfer',
        sourceAccountId: accountIdOf(operation.from),
        destinationAccountId: accountIdOf(operation.to),
        amountMinor: operation.amountMinor,
        description,
      };
  }
}

/**
 * A back-dated clock for the hosted demo (docs/demo/DEMO_ARCHITECTURE.md §5). Progress 0 is
 * the start of the history and 1 is now. The services stamp their records with the clock
 * they are given, so history is created through them and no stored timestamp is rewritten.
 */
export interface SeedTimeline {
  readonly now: () => Date;
  /** Moves the clock to `progress` (0 to 1) of the history. Never moves past now. */
  at(progress: number): void;
}

export interface SeedOptions extends Pick<AuthDependencies, 'now'> {
  readonly timeline?: SeedTimeline;
  /** The part of the history this seed covers, as progress values. */
  readonly range?: readonly [from: number, to: number];
}

/**
 * The seeding administrator's session, reopened when the (possibly back-dated) clock has
 * moved far from the moment it was opened, so it never expires in the middle of a run.
 */
export function createActorHolder(adminId: Types.ObjectId, now: () => Date) {
  let actor: AuthenticatedActor | undefined;
  let openedAt = 0;
  const close = async () => {
    if (actor === undefined) return;
    const { sessionId } = actor;
    actor = undefined;
    await runInTransaction(odm.connection, (session) =>
      revokeSession(sessionId, 'logout', now(), session),
    );
  };
  return {
    async get(): Promise<AuthenticatedActor> {
      const at = now().getTime();
      if (actor === undefined || at < openedAt || at - openedAt > 30 * 60_000) {
        await close();
        actor = await openSession(adminId, now);
        openedAt = at;
      }
      return actor;
    },
    close,
  };
}

export async function seedDemoData({
  now: realNow,
  timeline,
  range = [0, 0.5],
}: SeedOptions): Promise<DemoDataSummary> {
  const now = timeline?.now ?? realNow;
  const holder = createActorHolder(await findAdministrator(), now);
  try {
    timeline?.at(range[0]);
    const customers = createCustomerService({ now });
    const accounts = createAccountService({ now });
    const money = createFinancialService({ now });
    let customersCreated = 0;
    let accountsOpened = 0;

    const accountIds: string[][] = [];
    for (const [index, demo] of DEMO_CUSTOMERS.entries()) {
      const existing = await CustomerModel.findOne(
        { nationalId: demo.nationalId },
        { _id: 1, firstName: 1, lastName: 1 },
      ).lean();
      if (
        existing !== null &&
        (existing.firstName !== demo.firstName || existing.lastName !== demo.lastName)
      ) {
        // A record that this seed did not create: never touch or reuse it.
        throw new DemoDataError(
          `National ID of demo customer ${String(index + 1)} belongs to another customer.`,
        );
      }
      let customerId = existing?._id;
      if (customerId === undefined) {
        const created = await customers.create(
          await holder.get(),
          createCustomerBodySchema.parse({
            firstName: demo.firstName,
            lastName: demo.lastName,
            nationalId: demo.nationalId,
            email: demo.email,
            phone: demo.phone,
            dateOfBirth: demo.dateOfBirth,
            address: demo.address,
          }),
          requestIdOf(`customer-${String(index + 1)}`),
        );
        customerId = new ObjectIds.ObjectId(created.id);
        customersCreated += 1;
      }
      const opened = await AccountModel.find({ customerId }, { _id: 1 })
        .sort({ createdAt: 1, _id: 1 })
        .lean();
      for (const accountType of demo.accounts.slice(opened.length)) {
        const account = await accounts.open(
          await holder.get(),
          customerId,
          accountType,
          requestIdOf(`account-${String(index + 1)}`),
        );
        opened.push({ _id: new ObjectIds.ObjectId(account.id) });
        accountsOpened += 1;
      }
      accountIds.push(opened.map((account) => account._id.toHexString()));
    }

    const accountIdOf = ([customer, account]: Slot) => {
      const id = accountIds[customer]?.[account];
      if (id === undefined) throw new DemoDataError('The demo account plan is inconsistent.');
      return id;
    };

    let operationsExecuted = 0;
    let operationsReplayed = 0;
    for (const [index, operation] of DEMO_OPERATIONS.entries()) {
      timeline?.at(range[0] + ((range[1] - range[0]) * (index + 1)) / DEMO_OPERATIONS.length);
      const actor = await holder.get();
      const key = demoOperationKey(index);
      const request = requestOf(operation, accountIdOf, index);
      const requestId = requestIdOf(`operation-${String(index + 1)}`);
      try {
        await money.register(actor, key, request);
        const answer = await money.executeByKey(actor, key, request, requestId);
        if (answer.replayed) operationsReplayed += 1;
        else operationsExecuted += 1;
      } catch (error) {
        if (error instanceof AppError) {
          throw new DemoDataError(
            `Demo operation ${String(index + 1)} was refused (${error.code}); nothing after it ran.`,
          );
        }
        throw error;
      }
    }
    return { customersCreated, accountsOpened, operationsExecuted, operationsReplayed };
  } finally {
    await holder.close();
  }
}
