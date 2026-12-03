/**
 * Bank accounts (API-14, API-16 to 22; BR-ACC-01 to 07, BR-ID-01, BR-CON-02, 03,
 * BR-AUD-01 to 03). Every mutation runs in one transaction: the requesting session and
 * the actor's permissions are confirmed on current data (I-03 of Stage 06), the business
 * condition is part of the update filter, and the audit entry is written with it.
 * Accounts are never deleted and no endpoint edits a balance (BR-ACC-06).
 */
import type { ClientSession, Types } from 'mongoose';
import { businessDayEnd, businessDayStart } from '../../shared/business-date.js';
import { AppError, concurrentModification } from '../../shared/errors.js';
import {
  IdentifierGenerationError,
  runTransactionWithIdentifier,
} from '../../shared/identifiers.js';
import { escapeRegExp, type Pagination, paginationOf } from '../../shared/list-query.js';
import { odm } from '../../shared/odm.js';
import { runInTransaction } from '../../shared/transaction-runner.js';
import { writeAudit } from '../audit-logs/audit-writer.js';
import type { AuthDependencies } from '../auth/dependencies.js';
import type { AuthenticatedActor } from '../auth/identity.js';
import { touchActiveCustomer } from '../customers/customer.coordination.js';
import { CustomerModel } from '../customers/customer.model.js';
import { customerNotFound } from '../customers/customer.service.js';
import { EmployeeModel } from '../employees/employee.model.js';
import { confirmLiveActor } from '../roles/administration.js';
import type { PermissionKey } from '../roles/permission-catalog.js';
import {
  type EmployeeRefDto,
  toTransaction,
  TRANSACTION_PROJECTION,
  type TransactionDto,
} from '../transactions/transaction.dto.js';
import { TransactionModel } from '../transactions/transaction.model.js';
import {
  ACCOUNT_PROJECTION,
  type AccountDetailDto,
  type AccountDto,
  CUSTOMER_SUMMARY_PROJECTION,
  type StoredAccount,
  type StoredCustomerSummary,
  toAccountAcknowledgement,
  toAccountDetail,
} from './account.dto.js';
import { AccountModel, type AccountStatus } from './account.model.js';
import type {
  AccountHistoryQuery,
  AccountListQuery,
  CustomerAccountListQuery,
  OpenAccountInput,
} from './account.schemas.js';

export const accountNotFound = () =>
  new AppError(404, 'ACCOUNT_NOT_FOUND', 'The account does not exist.');

const customerNotActive = () =>
  new AppError(409, 'CUSTOMER_NOT_ACTIVE', 'The customer is not active.');

const identifierFailed = () =>
  new AppError(500, 'IDENTIFIER_GENERATION_FAILED', 'An account number could not be generated.');

// Fixed wording: no message names a balance (10 §6).
const balanceNotZero = () =>
  new AppError(
    409,
    'ACCOUNT_BALANCE_NOT_ZERO',
    'Only an account with a zero balance can be closed.',
  );

export type AccountStatusChange = 'freeze' | 'unfreeze' | 'close';

interface StatusChangeRule {
  readonly from: AccountStatus;
  readonly to: AccountStatus;
  readonly permission: PermissionKey;
  readonly action: 'account.frozen' | 'account.unfrozen' | 'account.closed';
}

/** BR-ACC-03 and 04: the only transitions; a closed account never changes (BR-ACC-05). */
const STATUS_CHANGES: Readonly<Record<AccountStatusChange, StatusChangeRule>> = {
  freeze: { from: 'active', to: 'frozen', permission: 'accounts.freeze', action: 'account.frozen' },
  unfreeze: {
    from: 'frozen',
    to: 'active',
    permission: 'accounts.unfreeze',
    action: 'account.unfrozen',
  },
  close: { from: 'active', to: 'closed', permission: 'accounts.close', action: 'account.closed' },
};

function invalidTransition(change: AccountStatusChange, current: AccountStatus): AppError {
  const message =
    current === 'closed'
      ? 'A closed account cannot be changed.'
      : change === 'close'
        ? 'A frozen account must be unfrozen before it is closed.'
        : change === 'freeze'
          ? 'The account is already frozen.'
          : 'The account is not frozen.';
  return new AppError(409, 'INVALID_STATUS_TRANSITION', message);
}

/** Sort keys and their order; the unique number needs no `_id` tie-breaker (P6-02, D7-08). */
const SORTS = {
  createdAt: 'createdAt',
  accountNumber: 'accountNumber',
  balanceMinor: 'balanceMinor',
  amountMinor: 'amountMinor',
} as const;
const UNIQUE_SORT_FIELDS: ReadonlySet<string> = new Set(['accountNumber']);

interface SortQuery {
  readonly sort?: keyof typeof SORTS | undefined;
  readonly order?: 'asc' | 'desc' | undefined;
}

/** Every order is total: it ends with `_id` (10 §1.2), except on a unique key. */
export function accountListSort(query: SortQuery): Record<string, 1 | -1> {
  const field = query.sort ?? 'createdAt';
  const direction = (query.order ?? (field === 'createdAt' ? 'desc' : 'asc')) === 'asc' ? 1 : -1;
  const sort: Record<string, 1 | -1> = { [SORTS[field]]: direction };
  if (!UNIQUE_SORT_FIELDS.has(field)) sort['_id'] = direction;
  return sort;
}

const ASCII = /^[\x20-\x7E]*$/;

/** The filter of API-16; exported for the `explain` evidence. */
export function accountListFilter(query: AccountListQuery): Record<string, unknown> {
  const filter: Record<string, unknown> = {};
  if (query.status !== undefined) filter['status'] = query.status;
  if (query.accountType !== undefined) filter['accountType'] = query.accountType;
  if (query.customerId !== undefined) filter['customerId'] = query.customerId;
  if (query.search !== undefined) {
    // Validated, at most 100 characters, escaped, and anchored. The number is stored in
    // upper case, so an ASCII term is upper-cased; any other term can match nothing.
    const term = ASCII.test(query.search) ? query.search.toUpperCase() : query.search;
    filter['accountNumber'] = odm.trusted({ $regex: `^${escapeRegExp(term)}` });
  }
  return filter;
}

/** The filter of API-22; exported for the `explain` evidence. */
export function accountHistoryFilter(
  accountId: Types.ObjectId,
  query: AccountHistoryQuery,
): Record<string, unknown> {
  const filter: Record<string, unknown> = {
    $or: [{ sourceAccountId: accountId }, { destinationAccountId: accountId }],
  };
  if (query.type !== undefined) filter['type'] = query.type;
  if (query.from !== undefined || query.to !== undefined) {
    filter['createdAt'] = odm.trusted({
      ...(query.from === undefined ? {} : { $gte: businessDayStart(query.from) }),
      ...(query.to === undefined ? {} : { $lt: businessDayEnd(query.to) }),
    });
  }
  return filter;
}

function readAccount(
  accountId: Types.ObjectId,
  session: ClientSession | null = null,
): Promise<StoredAccount | null> {
  return AccountModel.findById(accountId, ACCOUNT_PROJECTION).session(session).lean();
}

/** The summaries of the given customers, by ID (OI-07: never more than these fields). */
async function customerSummaries(
  customerIds: readonly Types.ObjectId[],
): Promise<Map<string, StoredCustomerSummary>> {
  if (customerIds.length === 0) return new Map();
  const customers = await CustomerModel.find(
    { _id: odm.trusted({ $in: customerIds }) },
    CUSTOMER_SUMMARY_PROJECTION,
  ).lean();
  return new Map(customers.map((customer) => [customer._id.toString(), customer]));
}

/** Accounts with the customer summary only for an actor holding `customers.view`. */
async function presentAccounts(
  accounts: readonly StoredAccount[],
  permissions: ReadonlySet<string>,
): Promise<AccountDetailDto[]> {
  if (!permissions.has('customers.view')) {
    return accounts.map((account) => toAccountDetail(account));
  }
  const summaries = await customerSummaries(accounts.map((account) => account.customerId));
  return accounts.map((account) =>
    toAccountDetail(account, summaries.get(account.customerId.toString())),
  );
}

export interface AccountPage {
  readonly data: AccountDetailDto[];
  readonly pagination: Pagination;
}

export interface TransactionPage {
  readonly data: TransactionDto[];
  readonly pagination: Pagination;
}

export function createAccountService({ now }: Pick<AuthDependencies, 'now'>) {
  /**
   * The committed account as a mutation answers it, judged on the permissions read in
   * the transaction (G1-F6 of Stage 06): the Account with `accounts.view`, its customer
   * summary only with `customers.view` as well; otherwise an acknowledgement (D7-04).
   */
  async function present(
    accountId: Types.ObjectId,
    permissions: ReadonlySet<string>,
  ): Promise<AccountDto> {
    const account = await readAccount(accountId);
    if (account === null) throw accountNotFound();
    if (!permissions.has('accounts.view')) return toAccountAcknowledgement(account);
    const [detail] = await presentAccounts([account], permissions);
    if (detail === undefined) throw accountNotFound();
    return detail;
  }

  return {
    /** API-16. */
    async list(query: AccountListQuery, permissions: ReadonlySet<string>): Promise<AccountPage> {
      const filter = accountListFilter(query);
      const totalItems = await AccountModel.countDocuments(filter);
      const accounts = await AccountModel.find(filter, ACCOUNT_PROJECTION)
        .sort(accountListSort(query))
        .skip((query.page - 1) * query.pageSize)
        .limit(query.pageSize)
        .lean();
      return {
        data: await presentAccounts(accounts, permissions),
        pagination: paginationOf(query, totalItems),
      };
    },

    /** API-17. */
    async get(accountId: Types.ObjectId, permissions: ReadonlySet<string>) {
      const account = await readAccount(accountId);
      if (account === null) throw accountNotFound();
      const [detail] = await presentAccounts([account], permissions);
      if (detail === undefined) throw accountNotFound();
      return detail;
    },

    /** API-14: the customer must exist; both permissions are checked by the route. */
    async listForCustomer(
      customerId: Types.ObjectId,
      query: CustomerAccountListQuery,
    ): Promise<AccountPage> {
      const customer = await CustomerModel.findById(customerId, CUSTOMER_SUMMARY_PROJECTION).lean();
      if (customer === null) throw customerNotFound();
      const filter: Record<string, unknown> = { customerId };
      if (query.status !== undefined) filter['status'] = query.status;
      const totalItems = await AccountModel.countDocuments(filter);
      const accounts = await AccountModel.find(filter, ACCOUNT_PROJECTION)
        .sort(accountListSort(query))
        .skip((query.page - 1) * query.pageSize)
        .limit(query.pageSize)
        .lean();
      return {
        data: accounts.map((account) => toAccountDetail(account, customer)),
        pagination: paginationOf(query, totalItems),
      };
    },

    /** API-22: the movements of one account, kept after closure (BR-ACC-06). */
    async history(accountId: Types.ObjectId, query: AccountHistoryQuery): Promise<TransactionPage> {
      if ((await AccountModel.exists({ _id: accountId })) === null) throw accountNotFound();
      const filter = accountHistoryFilter(accountId, query);
      const totalItems = await TransactionModel.countDocuments(filter);
      const transactions = await TransactionModel.find(filter, TRANSACTION_PROJECTION)
        .sort(accountListSort(query))
        .skip((query.page - 1) * query.pageSize)
        .limit(query.pageSize)
        .lean();
      const accountIds = new Map<string, Types.ObjectId>();
      const employeeIds = new Map<string, Types.ObjectId>();
      for (const transaction of transactions) {
        for (const id of [transaction.sourceAccountId, transaction.destinationAccountId]) {
          if (id !== null) accountIds.set(id.toString(), id);
        }
        employeeIds.set(transaction.performedBy.toString(), transaction.performedBy);
      }
      const [accounts, employees] = await Promise.all([
        accountIds.size === 0
          ? []
          : AccountModel.find(
              { _id: odm.trusted({ $in: [...accountIds.values()] }) },
              { accountNumber: 1 },
            ).lean(),
        employeeIds.size === 0
          ? []
          : EmployeeModel.find(
              { _id: odm.trusted({ $in: [...employeeIds.values()] }) },
              { employeeNumber: 1, firstName: 1, lastName: 1 },
            ).lean(),
      ]);
      const references = {
        accountNumbers: new Map(
          accounts.map((account) => [account._id.toString(), account.accountNumber]),
        ),
        employees: new Map<string, EmployeeRefDto>(
          employees.map((employee) => [
            employee._id.toString(),
            {
              id: employee._id.toString(),
              employeeNumber: employee.employeeNumber,
              firstName: employee.firstName,
              lastName: employee.lastName,
            },
          ]),
        ),
      };
      return {
        data: transactions.map((transaction) => toTransaction(transaction, references)),
        pagination: paginationOf(query, totalItems),
      };
    },

    /**
     * API-18 (BR-ACC-01, 02, BR-ID-01, BR-CON-02): a new `active` account with a zero
     * balance and a generated number. The customer's coordination field is written
     * first, on the condition that the customer is active (08 §7), so a concurrent
     * deactivation or suspension makes one of the two transactions conflict and run
     * again on current data: no account is created for an inactive customer (T-CON-01).
     */
    async open(
      requester: AuthenticatedActor,
      customerId: Types.ObjectId,
      accountType: OpenAccountInput['accountType'],
      requestId: string,
    ): Promise<AccountDto> {
      const { accountId, permissions } = await runTransactionWithIdentifier(
        odm.connection,
        'ACC',
        async (session, accountNumber) => {
          const actor = await confirmLiveActor(requester, ['accounts.create'], now(), session);
          const customer = await CustomerModel.findById(customerId, { status: 1 })
            .session(session)
            .lean();
          if (customer === null) throw customerNotFound();
          if (customer.status !== 'active') throw customerNotActive();
          if (!(await touchActiveCustomer(customerId, session))) throw customerNotActive();
          const [account] = await AccountModel.create(
            [
              {
                accountNumber,
                customerId,
                accountType,
                openedBy: actor.employeeId,
              },
            ],
            { session },
          );
          if (account === undefined) throw new Error('The account was not created.');
          await writeAudit(
            {
              action: 'account.opened',
              actorId: actor.employeeId,
              entityId: account._id,
              changes: {
                accountNumber: { to: accountNumber },
                customerId: { to: customerId },
                accountType: { to: accountType },
                status: { to: 'active' },
              },
              requestId,
            },
            session,
          );
          return { accountId: account._id, permissions: actor.permissions };
        },
      ).catch((error: unknown) => {
        if (error instanceof IdentifierGenerationError) throw identifierFailed();
        throw error;
      });
      return present(accountId, permissions);
    },

    /**
     * API-19 to 21 (BR-ACC-03, 04, 05, 07; D7-01, D7-05): conditional on the current
     * status, and for closure on a zero balance, in the update filter, with `version`+1
     * (08 §7). The customer's status is not consulted (OI-11).
     */
    async changeStatus(
      requester: AuthenticatedActor,
      accountId: Types.ObjectId,
      change: AccountStatusChange,
      requestId: string,
    ): Promise<AccountDto> {
      const rule = STATUS_CHANGES[change];
      const permissions = await runInTransaction(odm.connection, async (session) => {
        const actor = await confirmLiveActor(requester, [rule.permission], now(), session);
        const target = await readAccount(accountId, session);
        if (target === null) throw accountNotFound();
        if (target.status !== rule.from) throw invalidTransition(change, target.status);
        if (change === 'close' && target.balanceMinor !== 0n) throw balanceNotZero();
        const result = await AccountModel.updateOne(
          {
            _id: accountId,
            status: rule.from,
            ...(change === 'close' ? { balanceMinor: 0n } : {}),
          },
          {
            $set: { status: rule.to, ...(change === 'close' ? { closedAt: now() } : {}) },
            $inc: { version: 1 },
          },
          { session },
        );
        if (result.matchedCount !== 1) throw concurrentModification();
        await writeAudit(
          {
            action: rule.action,
            actorId: actor.employeeId,
            entityId: accountId,
            changes: { status: { from: rule.from, to: rule.to } },
            requestId,
          },
          session,
        );
        return actor.permissions;
      });
      return present(accountId, permissions);
    },
  };
}

export type AccountService = ReturnType<typeof createAccountService>;
