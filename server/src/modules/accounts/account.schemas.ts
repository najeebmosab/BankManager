/**
 * Strict request schemas of API-14 and API-16 to 22 (10 §4, §5). Unknown fields and
 * operator objects fail. The client never sends a balance, currency, number, or status
 * when opening an account (BR-ACC-02).
 */
import { z } from 'zod';
import { isCalendarDate } from '../../shared/business-date.js';
import { listQueryShape, objectIdString, pagedQueryShape } from '../../shared/list-query.js';
import { TRANSACTION_TYPES } from '../transactions/transaction.model.js';
import { ACCOUNT_STATUSES, ACCOUNT_TYPES } from './account.model.js';

export const ACCOUNT_SORT_FIELDS = ['createdAt', 'accountNumber', 'balanceMinor'] as const;
export const CUSTOMER_ACCOUNT_SORT_FIELDS = ['createdAt'] as const;
export const ACCOUNT_HISTORY_SORT_FIELDS = ['createdAt', 'amountMinor'] as const;

/** API-16: account-number search, status, type, and one customer. */
export const accountListQuerySchema = z.strictObject({
  ...listQueryShape(ACCOUNT_SORT_FIELDS),
  status: z.enum(ACCOUNT_STATUSES).optional(),
  accountType: z.enum(ACCOUNT_TYPES).optional(),
  customerId: objectIdString.optional(),
});

/** API-14: one customer's accounts; there is no search (10 §4). */
export const customerAccountListQuerySchema = z.strictObject({
  ...pagedQueryShape(CUSTOMER_ACCOUNT_SORT_FIELDS),
  status: z.enum(ACCOUNT_STATUSES).optional(),
});

/** A `YYYY-MM-DD` business date (10 §1.2). */
const businessDateInput = z.string().refine(isCalendarDate);

/**
 * API-22 (as API-15): type, business-date range, and sort. No search field is named for
 * it, so none is accepted (D7-12). `from` must not be after `to` (BR-RPT-03).
 */
export const accountHistoryQuerySchema = z
  .strictObject({
    ...pagedQueryShape(ACCOUNT_HISTORY_SORT_FIELDS),
    type: z.enum(TRANSACTION_TYPES).optional(),
    from: businessDateInput.optional(),
    to: businessDateInput.optional(),
  })
  .refine(({ from, to }) => from === undefined || to === undefined || from <= to, {
    path: ['from'],
  });

export const accountIdParamsSchema = z.strictObject({ id: objectIdString });

/** API-18: only the customer and the type (BR-ACC-02). */
export const openAccountBodySchema = z.strictObject({
  customerId: objectIdString,
  accountType: z.enum(ACCOUNT_TYPES),
});

export type AccountListQuery = z.output<typeof accountListQuerySchema>;
export type CustomerAccountListQuery = z.output<typeof customerAccountListQuerySchema>;
export type AccountHistoryQuery = z.output<typeof accountHistoryQuerySchema>;
export type OpenAccountInput = z.output<typeof openAccountBodySchema>;
