/**
 * The Transaction shape of 10 §2 (OI-07): API-15, 22 to 27, and the execution of a
 * financial operation (Stage 08). Nothing is copied that is not named, so
 * `idempotencyKey` and `requestFingerprint` never reach a response. The performer is a
 * minimal `EmployeeRef`; accounts appear as ID and number. `balanceSnapshots` is
 * included only for an actor holding `accounts.view`.
 */
import type { Types } from 'mongoose';
import { z } from 'zod';
import { fromStoredMinor } from '../../shared/money.js';
import { type Transaction, TRANSACTION_TYPES } from './transaction.model.js';

const accountRefSchema = z.strictObject({ id: z.string(), accountNumber: z.string() });

export const employeeRefSchema = z.strictObject({
  id: z.string(),
  employeeNumber: z.string(),
  firstName: z.string(),
  lastName: z.string(),
});

export const transactionSchema = z.strictObject({
  id: z.string(),
  transactionNumber: z.string(),
  type: z.enum(TRANSACTION_TYPES),
  source: accountRefSchema.optional(),
  destination: accountRefSchema.optional(),
  amountMinor: z.int().positive(),
  currency: z.literal('ILS'),
  description: z.string(),
  balanceSnapshots: z
    .array(
      z.strictObject({
        accountId: z.string(),
        beforeMinor: z.int().nonnegative(),
        afterMinor: z.int().nonnegative(),
      }),
    )
    .optional(),
  performedBy: employeeRefSchema,
  createdAt: z.iso.datetime(),
});

export type TransactionDto = z.infer<typeof transactionSchema>;
export type EmployeeRefDto = z.infer<typeof employeeRefSchema>;

export type StoredTransaction = Pick<
  Transaction,
  | 'transactionNumber'
  | 'type'
  | 'sourceAccountId'
  | 'destinationAccountId'
  | 'amountMinor'
  | 'currency'
  | 'description'
  | 'balanceSnapshots'
  | 'performedBy'
  | 'createdAt'
> & { readonly _id: Types.ObjectId };

/** The fields a history reads; never the idempotency key or the request fingerprint. */
export const TRANSACTION_PROJECTION = {
  transactionNumber: 1,
  type: 1,
  sourceAccountId: 1,
  destinationAccountId: 1,
  amountMinor: 1,
  currency: 1,
  description: 1,
  balanceSnapshots: 1,
  performedBy: 1,
  createdAt: 1,
} as const;

/** The account numbers and performers a page of transactions refers to, by ID. */
export interface TransactionReferences {
  readonly accountNumbers: ReadonlyMap<string, string>;
  readonly employees: ReadonlyMap<string, EmployeeRefDto>;
}

/** An unknown performer cannot occur (references are never deleted); it is not hidden. */
const missingReference = (kind: string) => new Error(`A transaction refers to a missing ${kind}.`);

function accountRef(
  accountId: Types.ObjectId | null,
  references: TransactionReferences,
): { id: string; accountNumber: string } | undefined {
  if (accountId === null) return undefined;
  const id = accountId.toString();
  const accountNumber = references.accountNumbers.get(id);
  if (accountNumber === undefined) throw missingReference('account');
  return { id, accountNumber };
}

export function toTransaction(
  transaction: StoredTransaction,
  references: TransactionReferences,
  { withSnapshots }: { readonly withSnapshots: boolean },
): TransactionDto {
  const performedBy = references.employees.get(transaction.performedBy.toString());
  if (performedBy === undefined) throw missingReference('employee');
  const source = accountRef(transaction.sourceAccountId, references);
  const destination = accountRef(transaction.destinationAccountId, references);
  return {
    id: transaction._id.toString(),
    transactionNumber: transaction.transactionNumber,
    type: transaction.type,
    ...(source === undefined ? {} : { source }),
    ...(destination === undefined ? {} : { destination }),
    amountMinor: fromStoredMinor(transaction.amountMinor),
    currency: transaction.currency,
    description: transaction.description,
    ...(withSnapshots
      ? {
          balanceSnapshots: transaction.balanceSnapshots.map((snapshot) => ({
            accountId: snapshot.accountId.toString(),
            beforeMinor: fromStoredMinor(snapshot.beforeMinor),
            afterMinor: fromStoredMinor(snapshot.afterMinor),
          })),
        }
      : {}),
    performedBy,
    createdAt: transaction.createdAt.toISOString(),
  };
}
