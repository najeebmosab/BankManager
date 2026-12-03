/**
 * The explicit Account shapes (10 §2, OI-07). Nothing is copied that is not named, so
 * `version` and `openedBy` never reach a response. The customer summary (ID, number,
 * first and last name) is embedded only for an actor holding `customers.view`. A
 * mutation answers an actor without `accounts.view` with the acknowledgement, which
 * holds no balance and no customer (D7-04, as P6-04 for customers).
 */
import type { Types } from 'mongoose';
import { z } from 'zod';
import { fromStoredMinor } from '../../shared/money.js';
import type { Customer } from '../customers/customer.model.js';
import { type Account, ACCOUNT_STATUSES, ACCOUNT_TYPES } from './account.model.js';

export const customerSummarySchema = z.strictObject({
  id: z.string(),
  customerNumber: z.string(),
  firstName: z.string(),
  lastName: z.string(),
});

export const accountDetailSchema = z.strictObject({
  id: z.string(),
  accountNumber: z.string(),
  customerId: z.string(),
  customer: customerSummarySchema.optional(),
  accountType: z.enum(ACCOUNT_TYPES),
  balanceMinor: z.int().nonnegative(),
  currency: z.literal('ILS'),
  status: z.enum(ACCOUNT_STATUSES),
  createdAt: z.iso.datetime(),
  updatedAt: z.iso.datetime(),
  closedAt: z.iso.datetime().nullable(),
});

/** API-18 to 21 without `accounts.view` (D7-04): identity, status, and version only. */
export const accountAcknowledgementSchema = z.strictObject({
  id: z.string(),
  accountNumber: z.string(),
  status: z.enum(ACCOUNT_STATUSES),
  updatedAt: z.iso.datetime(),
});

/** What a mutation answers: the Account, or the acknowledgement without `accounts.view`. */
export const accountSchema = z.union([accountDetailSchema, accountAcknowledgementSchema]);

export type CustomerSummaryDto = z.infer<typeof customerSummarySchema>;
export type AccountDetailDto = z.infer<typeof accountDetailSchema>;
export type AccountAcknowledgementDto = z.infer<typeof accountAcknowledgementSchema>;
export type AccountDto = AccountDetailDto | AccountAcknowledgementDto;

export type StoredAccount = Pick<
  Account,
  | 'accountNumber'
  | 'customerId'
  | 'accountType'
  | 'balanceMinor'
  | 'currency'
  | 'status'
  | 'createdAt'
  | 'updatedAt'
  | 'closedAt'
> & { readonly _id: Types.ObjectId };

export type StoredCustomerSummary = Pick<Customer, 'customerNumber' | 'firstName' | 'lastName'> & {
  readonly _id: Types.ObjectId;
};

/** The fields an account answer reads. */
export const ACCOUNT_PROJECTION = {
  accountNumber: 1,
  customerId: 1,
  accountType: 1,
  balanceMinor: 1,
  currency: 1,
  status: 1,
  createdAt: 1,
  updatedAt: 1,
  closedAt: 1,
} as const;

/** The fields a customer summary reads: never a national ID, contact data, or address. */
export const CUSTOMER_SUMMARY_PROJECTION = {
  customerNumber: 1,
  firstName: 1,
  lastName: 1,
} as const;

export function toCustomerSummary(customer: StoredCustomerSummary): CustomerSummaryDto {
  return {
    id: customer._id.toString(),
    customerNumber: customer.customerNumber,
    firstName: customer.firstName,
    lastName: customer.lastName,
  };
}

/** `customer` is passed only when the actor holds `customers.view` (OI-07). */
export function toAccountDetail(
  account: StoredAccount,
  customer?: StoredCustomerSummary,
): AccountDetailDto {
  return {
    id: account._id.toString(),
    accountNumber: account.accountNumber,
    customerId: account.customerId.toString(),
    ...(customer === undefined ? {} : { customer: toCustomerSummary(customer) }),
    accountType: account.accountType,
    balanceMinor: fromStoredMinor(account.balanceMinor),
    currency: account.currency,
    status: account.status,
    createdAt: account.createdAt.toISOString(),
    updatedAt: account.updatedAt.toISOString(),
    closedAt: account.closedAt === null ? null : account.closedAt.toISOString(),
  };
}

export function toAccountAcknowledgement(
  account: Pick<StoredAccount, '_id' | 'accountNumber' | 'status' | 'updatedAt'>,
): AccountAcknowledgementDto {
  return {
    id: account._id.toString(),
    accountNumber: account.accountNumber,
    status: account.status,
    updatedAt: account.updatedAt.toISOString(),
  };
}
