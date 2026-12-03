/**
 * The Account and Transaction shapes of API-14 and API-16 to API-22 (10, sections 2 and
 * 5). Money is integer agorot. The customer summary is present only for an actor holding
 * `customers.view`; a mutation answers an actor without `accounts.view` with an
 * acknowledgement only (D7-04, as P6-04 for customers).
 */
import { z } from 'zod';

export const ACCOUNT_STATUSES = ['active', 'frozen', 'closed'] as const;
export type AccountStatus = (typeof ACCOUNT_STATUSES)[number];

export const ACCOUNT_TYPES = ['current', 'savings'] as const;
export type AccountType = (typeof ACCOUNT_TYPES)[number];

/** API-16. */
export const ACCOUNT_SORT_FIELDS = ['createdAt', 'accountNumber', 'balanceMinor'] as const;
export type AccountSortField = (typeof ACCOUNT_SORT_FIELDS)[number];

/** API-14. */
export const CUSTOMER_ACCOUNT_SORT_FIELDS = ['createdAt'] as const;
export type CustomerAccountSortField = (typeof CUSTOMER_ACCOUNT_SORT_FIELDS)[number];

/** API-22. */
export const HISTORY_SORT_FIELDS = ['createdAt', 'amountMinor'] as const;
export type HistorySortField = (typeof HISTORY_SORT_FIELDS)[number];

export const TRANSACTION_TYPES = ['deposit', 'withdrawal', 'transfer'] as const;
export type TransactionType = (typeof TRANSACTION_TYPES)[number];

const minor = z.number().int().nonnegative();

export const customerSummarySchema = z.object({
  id: z.string().min(1),
  customerNumber: z.string(),
  firstName: z.string(),
  lastName: z.string(),
});

export type CustomerSummary = z.output<typeof customerSummarySchema>;

/** API-14, API-16, API-17, and a mutation answer to an actor holding `accounts.view`. */
export const accountSchema = z.object({
  id: z.string().min(1),
  accountNumber: z.string(),
  customerId: z.string().min(1),
  customer: customerSummarySchema.optional(),
  accountType: z.enum(ACCOUNT_TYPES),
  balanceMinor: minor,
  currency: z.literal('ILS'),
  status: z.enum(ACCOUNT_STATUSES),
  createdAt: z.string(),
  updatedAt: z.string(),
  closedAt: z.string().nullable(),
});

export type Account = z.output<typeof accountSchema>;

/** API-18 to API-21 without `accounts.view` (D7-04): no balance and no customer. */
/**
 * Strict, so that a full Account that fails its own schema is refused rather than read as
 * an acknowledgement (R7-F9): the request then counts as an unknown outcome.
 */
export const accountAcknowledgementSchema = z.strictObject({
  id: z.string().min(1),
  accountNumber: z.string(),
  status: z.enum(ACCOUNT_STATUSES),
  updatedAt: z.string(),
});

export type AccountAcknowledgement = z.output<typeof accountAcknowledgementSchema>;

export type AccountAnswer = Account | AccountAcknowledgement;

/** The full form is tried first; the server decides which one it sends. */
export const accountAnswerSchema = z.union([accountSchema, accountAcknowledgementSchema]);

export function isAccount(answer: AccountAnswer): answer is Account {
  return 'balanceMinor' in answer && 'customerId' in answer;
}

const accountReferenceSchema = z.object({ id: z.string().min(1), accountNumber: z.string() });

/**
 * API-22. `source` is absent for a deposit, `destination` for a withdrawal. The balance
 * snapshots are not shown here, so they are not read.
 */
export const transactionSchema = z.object({
  id: z.string().min(1),
  transactionNumber: z.string(),
  type: z.enum(TRANSACTION_TYPES),
  source: accountReferenceSchema.optional(),
  destination: accountReferenceSchema.optional(),
  amountMinor: minor,
  currency: z.literal('ILS'),
  description: z.string(),
  performedBy: z.object({
    id: z.string().min(1),
    employeeNumber: z.string(),
    firstName: z.string(),
    lastName: z.string(),
  }),
  createdAt: z.string(),
});

export type Transaction = z.output<typeof transactionSchema>;

export const ACCOUNT_STATUS_LABEL: Readonly<Record<AccountStatus, string>> = {
  active: 'Active',
  frozen: 'Frozen',
  closed: 'Closed',
};

export const ACCOUNT_TYPE_LABEL: Readonly<Record<AccountType, string>> = {
  current: 'Current',
  savings: 'Savings',
};

/** The lifecycle changes of an account (BR-ACC-03, BR-ACC-04). */
export type LifecycleAction = 'freeze' | 'unfreeze' | 'close';

export const LIFECYCLE_FROM: Readonly<Record<LifecycleAction, AccountStatus>> = {
  freeze: 'active',
  unfreeze: 'frozen',
  close: 'active',
};

export const LIFECYCLE_TARGET: Readonly<Record<LifecycleAction, AccountStatus>> = {
  freeze: 'frozen',
  unfreeze: 'active',
  close: 'closed',
};

/** The actions offered for a status, in the order of the design. Presentation only. */
export function lifecycleActionsFor(status: AccountStatus): LifecycleAction[] {
  switch (status) {
    case 'active':
      return ['freeze', 'close'];
    case 'frozen':
      return ['unfreeze'];
    case 'closed':
      return [];
  }
}

/**
 * The amount of a transaction as seen from one account: money that arrived is positive,
 * money that left is negative (decision D-04).
 */
export function signedAmount(transaction: Transaction, accountId: string): number {
  return transaction.destination?.id === accountId
    ? transaction.amountMinor
    : -transaction.amountMinor;
}
