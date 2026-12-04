/**
 * The shapes the financial screens read (10 §2): the Transaction (API-15, 23 to 27, 53)
 * and the FinancialOperation of the B+ recovery (API-51, 52, 54, 55; ADR-014). Neither
 * carries an idempotency key or a request fingerprint. Nothing here is stored in the
 * browser: answers live in the query cache, in memory, for the signed-in employee only.
 */
import { z } from 'zod';
import {
  TRANSACTION_TYPES,
  transactionSchema as historyTransactionSchema,
  type TransactionType,
} from '@/features/accounts/account-model';
import type { PermissionKey } from '@/lib/permissions';

export { TRANSACTION_TYPES, type TransactionType };

const minor = z.number().int().positive().max(Number.MAX_SAFE_INTEGER);
const balance = z.number().int().nonnegative().max(Number.MAX_SAFE_INTEGER);

/** API-24 and the execution answers. Snapshots only for an actor with `accounts.view`. */
export const transactionSchema = historyTransactionSchema.extend({
  balanceSnapshots: z
    .array(z.object({ accountId: z.string().min(1), beforeMinor: balance, afterMinor: balance }))
    .optional(),
});

export type Transaction = z.output<typeof transactionSchema>;

export const OPERATION_STATUSES = ['pending', 'executed', 'rejected', 'cancelled'] as const;
export type OperationStatus = (typeof OPERATION_STATUSES)[number];

/** The stored, definitive business rejections: the only codes that close a record. */
export const FINAL_REJECTION_CODES = [
  'ACCOUNT_NOT_FOUND',
  'ACCOUNT_NOT_ACTIVE',
  'CUSTOMER_NOT_ACTIVE',
  'INSUFFICIENT_BALANCE',
  'BALANCE_LIMIT_EXCEEDED',
] as const;
export type FinalRejectionCode = (typeof FINAL_REJECTION_CODES)[number];

export function isFinalRejectionCode(code: string): code is FinalRejectionCode {
  return FINAL_REJECTION_CODES.some((known) => known === code);
}

/** An account number appears only for an actor holding `accounts.view`. */
const operationAccountSchema = z.object({
  id: z.string().min(1),
  accountNumber: z.string().optional(),
});

export const financialOperationSchema = z.object({
  id: z.string().min(1),
  /** `null` only on a cancellation tombstone, as every payload field. */
  operation: z.enum(TRANSACTION_TYPES).nullable(),
  source: operationAccountSchema.optional(),
  destination: operationAccountSchema.optional(),
  amountMinor: minor.nullable(),
  currency: z.literal('ILS').nullable(),
  description: z.string().nullable(),
  status: z.enum(OPERATION_STATUSES),
  transaction: z.object({ id: z.string().min(1), transactionNumber: z.string() }).optional(),
  rejectionCode: z.enum(FINAL_REJECTION_CODES).optional(),
  createdAt: z.string(),
  resolvedAt: z.string().nullable(),
});

export type FinancialOperation = z.output<typeof financialOperationSchema>;

/** API-52: the employee's own pending operation, or `null` (FD-02: at most one). */
export const pendingOperationSchema = z.object({
  operation: financialOperationSchema.nullable(),
});

/** A pending operation always holds its payload; a tombstone is never pending. */
export interface PendingOperation extends FinancialOperation {
  operation: TransactionType;
  amountMinor: number;
}

export function isPendingOperation(
  operation: FinancialOperation | null | undefined,
): operation is PendingOperation {
  return (
    operation !== null &&
    operation !== undefined &&
    operation.status === 'pending' &&
    operation.operation !== null &&
    operation.amountMinor !== null
  );
}

/** The payload an employee reviewed; account IDs only, amounts in agorot. */
export type FinancialRequest =
  | { operation: 'deposit'; destinationAccountId: string; amountMinor: number; description: string }
  | { operation: 'withdrawal'; sourceAccountId: string; amountMinor: number; description: string }
  | {
      operation: 'transfer';
      sourceAccountId: string;
      destinationAccountId: string;
      amountMinor: number;
      description: string;
    };

export const OPERATION_LABEL: Readonly<Record<TransactionType, string>> = {
  deposit: 'Deposit',
  withdrawal: 'Withdrawal',
  transfer: 'Transfer',
};

/** The verb of the confirm and retry buttons ("Withdraw ₪1,250.00"). */
export const OPERATION_VERB: Readonly<Record<TransactionType, string>> = {
  deposit: 'Deposit',
  withdrawal: 'Withdraw',
  transfer: 'Transfer',
};

/** Lower-case noun for running text ("this withdrawal"). */
export const OPERATION_NOUN: Readonly<Record<TransactionType, string>> = {
  deposit: 'deposit',
  withdrawal: 'withdrawal',
  transfer: 'transfer',
};

/** The money permission of each operation (BR-RBAC). The server decides. */
export const OPERATION_PERMISSION: Readonly<Record<TransactionType, PermissionKey>> = {
  deposit: 'transactions.deposit',
  withdrawal: 'transactions.withdraw',
  transfer: 'transactions.transfer',
};

/** An operation dialog also needs `accounts.view` for its account pickers (TXN-D1..D3). */
export function startPermissions(kind: TransactionType): PermissionKey[] {
  return [OPERATION_PERMISSION[kind], 'accounts.view'];
}

/** The API path of each execution (API-25 to 27). */
export const EXECUTION_PATH: Readonly<Record<TransactionType, `/${string}`>> = {
  deposit: '/transactions/deposit',
  withdrawal: '/transactions/withdraw',
  transfer: '/transactions/transfer',
};

/** Fixed wording without figures, balances, or ownership details (BR-FIN-03). */
export const REJECTION_TEXT: Readonly<Record<FinalRejectionCode, { title: string; text: string }>> =
  {
    INSUFFICIENT_BALANCE: {
      title: 'Not enough balance',
      text: 'The source account does not have enough balance for this amount.',
    },
    ACCOUNT_NOT_ACTIVE: {
      title: 'Account is not active',
      text: 'A selected account is frozen or closed. A frozen account must be unfrozen first; a closed account cannot be used.',
    },
    CUSTOMER_NOT_ACTIVE: {
      title: 'Customer is not active',
      text: 'The owner of a selected account is suspended or inactive.',
    },
    ACCOUNT_NOT_FOUND: {
      title: 'Account not found',
      text: 'A selected account no longer exists.',
    },
    BALANCE_LIMIT_EXCEEDED: {
      title: 'Balance limit reached',
      text: 'The destination account would exceed the maximum balance of ₪10,000,000.00.',
    },
  };

/** The body of an execution: exactly the reviewed fields, nothing else (strict server schema). */
export function requestBody(request: FinancialRequest): Record<string, string | number> {
  switch (request.operation) {
    case 'deposit':
      return {
        destinationAccountId: request.destinationAccountId,
        amountMinor: request.amountMinor,
        description: request.description,
      };
    case 'withdrawal':
      return {
        sourceAccountId: request.sourceAccountId,
        amountMinor: request.amountMinor,
        description: request.description,
      };
    case 'transfer':
      return {
        sourceAccountId: request.sourceAccountId,
        destinationAccountId: request.destinationAccountId,
        amountMinor: request.amountMinor,
        description: request.description,
      };
  }
}
