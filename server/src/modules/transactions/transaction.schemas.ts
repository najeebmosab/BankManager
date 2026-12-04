/**
 * Strict request schemas of API-15, API-23 to 27, and the financial operation endpoints
 * API-51 to 55 (10 §6, FD-01). Unknown fields and operator objects fail. No currency,
 * balance, number, or status is accepted from the client.
 *
 * `amountMinor` is any positive safe integer here; the service applies the maximum, so
 * that an excess answers `AMOUNT_EXCEEDS_LIMIT` (10 §6, E8-03). The description is
 * normalized by the service (NFC, trimmed, 1 to 200 characters), as fingerprinted.
 */
import { z } from 'zod';
import { isCalendarDate } from '../../shared/business-date.js';
import { DESCRIPTION_MAX_LENGTH } from '../../shared/idempotency.js';
import { listQueryShape, objectIdString, pagedQueryShape } from '../../shared/list-query.js';
import { TRANSACTION_TYPES } from './transaction.model.js';

export const TRANSACTION_SORT_FIELDS = ['createdAt', 'amountMinor'] as const;

const businessDateInput = z.string().refine(isCalendarDate);
const dateOrder = ({ from, to }: { from?: string | undefined; to?: string | undefined }) =>
  from === undefined || to === undefined || from <= to;

/** API-15: one customer's movements, by type and business dates (as API-22). */
export const customerTransactionQuerySchema = z
  .strictObject({
    ...pagedQueryShape(TRANSACTION_SORT_FIELDS),
    type: z.enum(TRANSACTION_TYPES).optional(),
    from: businessDateInput.optional(),
    to: businessDateInput.optional(),
  })
  .refine(dateOrder, { path: ['from'] });

/** API-23: number search (escaped, anchored prefix; E8-06), type, account, performer, dates. */
export const transactionListQuerySchema = z
  .strictObject({
    ...listQueryShape(TRANSACTION_SORT_FIELDS),
    type: z.enum(TRANSACTION_TYPES).optional(),
    accountId: objectIdString.optional(),
    performedBy: objectIdString.optional(),
    from: businessDateInput.optional(),
    to: businessDateInput.optional(),
  })
  .refine(dateOrder, { path: ['from'] });

export const idParamsSchema = z.strictObject({ id: objectIdString });

const amountMinor = z.int().positive().max(Number.MAX_SAFE_INTEGER);
/** The length is checked again after normalization by the service. */
const description = z
  .string()
  .min(1)
  .max(DESCRIPTION_MAX_LENGTH * 2);

/** API-25. */
export const depositBodySchema = z.strictObject({
  destinationAccountId: objectIdString,
  amountMinor,
  description,
});

/** API-26. */
export const withdrawalBodySchema = z.strictObject({
  sourceAccountId: objectIdString,
  amountMinor,
  description,
});

/** API-27. */
export const transferBodySchema = z.strictObject({
  sourceAccountId: objectIdString,
  destinationAccountId: objectIdString,
  amountMinor,
  description,
});

/** API-51: the same payloads, named by their operation. */
export const registerOperationBodySchema = z.discriminatedUnion('operation', [
  depositBodySchema.extend({ operation: z.literal('deposit') }),
  withdrawalBodySchema.extend({ operation: z.literal('withdrawal') }),
  transferBodySchema.extend({ operation: z.literal('transfer') }),
]);

export type CustomerTransactionQuery = z.output<typeof customerTransactionQuerySchema>;
export type TransactionListQuery = z.output<typeof transactionListQuerySchema>;
export type DepositBody = z.output<typeof depositBodySchema>;
export type WithdrawalBody = z.output<typeof withdrawalBodySchema>;
export type TransferBody = z.output<typeof transferBodySchema>;
export type RegisterOperationBody = z.output<typeof registerOperationBodySchema>;
