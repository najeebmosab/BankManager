/**
 * The FinancialOperation shape (10 §2, FD-01): the answer of API-51, 52, 54, and 55.
 * Never the idempotency key or the request fingerprint. Account numbers only for an
 * actor holding `accounts.view`; the employee always sees the account IDs of their own
 * request. A cancellation tombstone has no payload, so its payload fields are `null`.
 */
import type { Types } from 'mongoose';
import { z } from 'zod';
import { fromStoredMinor } from '../../shared/money.js';
import {
  FINAL_REJECTION_CODES,
  type FinancialOperation,
  OPERATION_STATUSES,
} from './financial-operation.model.js';
import { TRANSACTION_TYPES } from './transaction.model.js';

const accountRefSchema = z.strictObject({ id: z.string(), accountNumber: z.string().optional() });

export const financialOperationSchema = z.strictObject({
  id: z.string(),
  operation: z.enum(TRANSACTION_TYPES).nullable(),
  source: accountRefSchema.optional(),
  destination: accountRefSchema.optional(),
  amountMinor: z.int().positive().nullable(),
  currency: z.literal('ILS').nullable(),
  description: z.string().nullable(),
  status: z.enum(OPERATION_STATUSES),
  transaction: z.strictObject({ id: z.string(), transactionNumber: z.string() }).optional(),
  rejectionCode: z.enum(FINAL_REJECTION_CODES).optional(),
  createdAt: z.iso.datetime(),
  resolvedAt: z.iso.datetime().nullable(),
});

/** API-52: the employee's own pending operation, or `null` (at most one, FD-02). */
export const pendingOperationSchema = z.strictObject({
  operation: financialOperationSchema.nullable(),
});

export type FinancialOperationDto = z.infer<typeof financialOperationSchema>;

export type StoredOperation = Omit<FinancialOperation, 'idempotencyKey' | 'requestFingerprint'> & {
  readonly _id: Types.ObjectId;
};

/** The fields a presentation reads; never the key or the fingerprint. */
export const OPERATION_PROJECTION = {
  performedBy: 1,
  operation: 1,
  sourceAccountId: 1,
  destinationAccountId: 1,
  amountMinor: 1,
  currency: 1,
  description: 1,
  status: 1,
  transactionId: 1,
  rejectionCode: 1,
  createdAt: 1,
  resolvedAt: 1,
} as const;

export interface OperationReferences {
  /** Present only when the actor holds `accounts.view`. */
  readonly accountNumbers?: ReadonlyMap<string, string>;
  readonly transactionNumber?: string;
}

function accountRef(id: Types.ObjectId | null, references: OperationReferences) {
  if (id === null) return undefined;
  const accountNumber = references.accountNumbers?.get(id.toString());
  return {
    id: id.toString(),
    ...(accountNumber === undefined ? {} : { accountNumber }),
  };
}

export function toFinancialOperation(
  stored: StoredOperation,
  references: OperationReferences,
): FinancialOperationDto {
  const source = accountRef(stored.sourceAccountId, references);
  const destination = accountRef(stored.destinationAccountId, references);
  return {
    id: stored._id.toString(),
    operation: stored.operation,
    ...(source === undefined ? {} : { source }),
    ...(destination === undefined ? {} : { destination }),
    amountMinor: stored.amountMinor === null ? null : fromStoredMinor(stored.amountMinor),
    currency: stored.currency,
    description: stored.description,
    status: stored.status,
    ...(stored.transactionId !== null && references.transactionNumber !== undefined
      ? {
          transaction: {
            id: stored.transactionId.toString(),
            transactionNumber: references.transactionNumber,
          },
        }
      : {}),
    ...(stored.rejectionCode === null ? {} : { rejectionCode: stored.rejectionCode }),
    createdAt: stored.createdAt.toISOString(),
    resolvedAt: stored.resolvedAt === null ? null : stored.resolvedAt.toISOString(),
  };
}
