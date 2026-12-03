/**
 * Strict request schemas of API-09 to 13 (10 §4, 08 §4.1, OI-10). Unknown fields and
 * operator objects fail; the client never sets `customerNumber`, `status`, or
 * `createdBy` through create or edit.
 */
import { z } from 'zod';
import { isCalendarDate } from '../../shared/business-date.js';
import { listQueryShape, objectIdString } from '../../shared/list-query.js';
import { singleLine } from '../../shared/model-support.js';
import { emailInput, phoneInput, recordable } from '../auth/auth.schemas.js';
import {
  ADDRESS_MAX_LENGTH,
  CUSTOMER_STATUSES,
  isValidDateOfBirth,
  NAME_MAX_LENGTH,
} from './customer.model.js';
import { NATIONAL_ID_PATTERN } from './national-id.js';

export const CUSTOMER_SORT_FIELDS = ['createdAt', 'lastName', 'customerNumber'] as const;

/** A `YYYY-MM-DD` business date (10 §1.2). */
const businessDateInput = z.string().refine(isCalendarDate);

/** API-09. `from` must not be after `to` (BR-RPT-03). */
export const customerListQuerySchema = z
  .strictObject({
    ...listQueryShape(CUSTOMER_SORT_FIELDS),
    status: z.enum(CUSTOMER_STATUSES).optional(),
    from: businessDateInput.optional(),
    to: businessDateInput.optional(),
  })
  .refine(({ from, to }) => from === undefined || to === undefined || from <= to, {
    path: ['from'],
  });

export const customerIdParamsSchema = z.strictObject({ id: objectIdString });

/** First or last name: 1 to 50 characters, recorded in the audit (BR-AUD-03). */
const customerNameInput = z
  .string()
  .trim()
  .refine((value) => value !== '' && Array.from(value).length <= NAME_MAX_LENGTH, {
    abort: true,
  })
  .refine(recordable)
  .meta({ minLength: 1, maxLength: NAME_MAX_LENGTH });

/** Exactly nine digits; synthetic, no checksum (OI-10). */
const nationalIdInput = z.string().trim().regex(NATIONAL_ID_PATTERN);

/** A real past calendar date, at most 120 years ago; no minimum age (OI-10). */
const dateOfBirthInput = z
  .string()
  .refine((value) => isValidDateOfBirth(value))
  .meta({ format: 'date' });

/** One line of 1 to 200 characters. */
const addressInput = z
  .string()
  .trim()
  .refine(
    (value) =>
      value !== '' && Array.from(value).length <= ADDRESS_MAX_LENGTH && singleLine.validator(value),
  )
  .meta({ minLength: 1, maxLength: ADDRESS_MAX_LENGTH });

const customerFields = {
  firstName: customerNameInput,
  lastName: customerNameInput,
  nationalId: nationalIdInput,
  email: emailInput,
  phone: phoneInput,
  dateOfBirth: dateOfBirthInput,
  address: addressInput,
};

/** API-11. */
export const createCustomerBodySchema = z.strictObject(customerFields);

/**
 * The version an edit was prepared from (P6-03): the record's `updatedAt` exactly as the
 * API returned it, to the millisecond. Required, so no edit can skip the check.
 */
const expectedUpdatedAtInput = z.iso.datetime({ precision: 3 });

/**
 * API-12: `expectedUpdatedAt` and any of the API-11 fields, at least one; the national ID
 * is editable (OI-10).
 */
export const updateCustomerBodySchema = z
  .strictObject({
    expectedUpdatedAt: expectedUpdatedAtInput,
    firstName: customerFields.firstName.optional(),
    lastName: customerFields.lastName.optional(),
    nationalId: customerFields.nationalId.optional(),
    email: customerFields.email.optional(),
    phone: customerFields.phone.optional(),
    dateOfBirth: customerFields.dateOfBirth.optional(),
    address: customerFields.address.optional(),
  })
  .refine((body) => Object.keys(body).some((key) => key !== 'expectedUpdatedAt'))
  .meta({ minProperties: 2 });

/** API-13. */
export const customerStatusBodySchema = z.strictObject({ status: z.enum(CUSTOMER_STATUSES) });

export const CUSTOMER_EDITABLE_FIELDS = [
  'firstName',
  'lastName',
  'nationalId',
  'email',
  'phone',
  'dateOfBirth',
  'address',
] as const;

export type CustomerListQuery = z.output<typeof customerListQuerySchema>;
export type CreateCustomerInput = z.output<typeof createCustomerBodySchema>;
export type UpdateCustomerInput = z.output<typeof updateCustomerBodySchema>;
