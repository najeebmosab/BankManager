/**
 * The explicit Customer shapes (10 §2, OI-10). Nothing is copied that is not named, so
 * `activityVersion` and `createdBy` never reach a response. The list form carries the
 * masked national ID and neither the address nor the date of birth; only the detail
 * form, for an actor holding `customers.view`, carries every field. A mutation answers
 * an actor without `customers.view` with the acknowledgement, which holds no personal
 * information (P6-04).
 */
import type { Types } from 'mongoose';
import { z } from 'zod';
import { type Customer, CUSTOMER_STATUSES } from './customer.model.js';
import { maskNationalId } from './national-id.js';

const commonFields = {
  id: z.string(),
  customerNumber: z.string(),
  firstName: z.string(),
  lastName: z.string(),
  nationalId: z.string(),
  email: z.string(),
  phone: z.string(),
  status: z.enum(CUSTOMER_STATUSES),
  createdAt: z.iso.datetime(),
  updatedAt: z.iso.datetime(),
};

/** API-09: the national ID masked to its last four digits. */
export const customerListItemSchema = z.strictObject(commonFields);

/** API-10, and the answers of API-11 to 13 for an actor holding `customers.view`. */
export const customerDetailSchema = z.strictObject({
  ...commonFields,
  dateOfBirth: z.string(),
  address: z.string(),
});

/**
 * API-11 to 13 without `customers.view` (P6-04): the record's identity, its status, and
 * the version a later edit must name (P6-03). No name, national ID, contact data, date of
 * birth, or address.
 */
export const customerAcknowledgementSchema = z.strictObject({
  id: z.string(),
  customerNumber: z.string(),
  status: z.enum(CUSTOMER_STATUSES),
  updatedAt: z.iso.datetime(),
});

/** What a mutation answers: the detail form, or the acknowledgement without `customers.view`. */
export const customerSchema = z.union([customerDetailSchema, customerAcknowledgementSchema]);

export type CustomerListItemDto = z.infer<typeof customerListItemSchema>;
export type CustomerDetailDto = z.infer<typeof customerDetailSchema>;
export type CustomerAcknowledgementDto = z.infer<typeof customerAcknowledgementSchema>;
export type CustomerDto = CustomerDetailDto | CustomerAcknowledgementDto;

export type StoredCustomer = Pick<
  Customer,
  | 'customerNumber'
  | 'firstName'
  | 'lastName'
  | 'nationalId'
  | 'email'
  | 'phone'
  | 'dateOfBirth'
  | 'address'
  | 'status'
  | 'createdAt'
  | 'updatedAt'
> & { readonly _id: Types.ObjectId };

/** The fields a list reads; the address and date of birth are never loaded for it. */
export const LIST_PROJECTION = {
  customerNumber: 1,
  firstName: 1,
  lastName: 1,
  nationalId: 1,
  email: 1,
  phone: 1,
  status: 1,
  createdAt: 1,
  updatedAt: 1,
} as const;

export function toCustomerListItem(
  customer: Omit<StoredCustomer, 'dateOfBirth' | 'address'>,
): CustomerListItemDto {
  return {
    id: customer._id.toString(),
    customerNumber: customer.customerNumber,
    firstName: customer.firstName,
    lastName: customer.lastName,
    nationalId: maskNationalId(customer.nationalId),
    email: customer.email,
    phone: customer.phone,
    status: customer.status,
    createdAt: customer.createdAt.toISOString(),
    updatedAt: customer.updatedAt.toISOString(),
  };
}

export function toCustomerAcknowledgement(
  customer: Pick<StoredCustomer, '_id' | 'customerNumber' | 'status' | 'updatedAt'>,
): CustomerAcknowledgementDto {
  return {
    id: customer._id.toString(),
    customerNumber: customer.customerNumber,
    status: customer.status,
    updatedAt: customer.updatedAt.toISOString(),
  };
}

export function toCustomerDetail(customer: StoredCustomer): CustomerDetailDto {
  return {
    id: customer._id.toString(),
    customerNumber: customer.customerNumber,
    firstName: customer.firstName,
    lastName: customer.lastName,
    nationalId: customer.nationalId,
    email: customer.email,
    phone: customer.phone,
    dateOfBirth: customer.dateOfBirth,
    address: customer.address,
    status: customer.status,
    createdAt: customer.createdAt.toISOString(),
    updatedAt: customer.updatedAt.toISOString(),
  };
}
