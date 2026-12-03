/**
 * Checks before a request is sent. They repeat the server rules of API-11 and API-12
 * (server/src/modules/customers/customer.schemas.ts); the server stays the authority.
 */
import { z } from 'zod';
import { BUSINESS_TIME_ZONE } from '@/lib/dates';
import { type CustomerDetail, NATIONAL_ID_PATTERN } from './customer-model';

const NAME_MAX_LENGTH = 50;
const EMAIL_MAX_LENGTH = 254;
const ADDRESS_MAX_LENGTH = 200;
const MAX_AGE_YEARS = 120;
const PHONE_PATTERN = /^\+?[0-9]{7,15}$/;

export const PHONE_HINT = '7 to 15 digits, optional leading +.';
export const NATIONAL_ID_HINT = '9 digits. Synthetic numbers only.';
const NOT_AN_EMAIL = 'Enter an email address, such as name@example.com.';

const codePoints = (value: string) => Array.from(value).length;

/** Today's business date (Asia/Jerusalem) as `YYYY-MM-DD`. */
export function businessToday(now: Date = new Date()): string {
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: BUSINESS_TIME_ZONE,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(now);
  const part = (type: Intl.DateTimeFormatPartTypes) =>
    parts.find((candidate) => candidate.type === type)?.value ?? '';
  return `${part('year')}-${part('month')}-${part('day')}`;
}

/** A real calendar date written `YYYY-MM-DD`. */
export function isCalendarDate(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const time = Date.parse(`${value}T00:00:00Z`);
  return !Number.isNaN(time) && new Date(time).toISOString().startsWith(value);
}

const name = (label: string) =>
  z
    .string()
    .trim()
    .min(1, `${label} is required.`)
    .refine((value) => codePoints(value) <= NAME_MAX_LENGTH, {
      message: `${label} can have at most ${String(NAME_MAX_LENGTH)} characters.`,
    });

function dateOfBirth(today: string) {
  const earliest = `${String(Number(today.slice(0, 4)) - MAX_AGE_YEARS)}${today.slice(4)}`;
  return z
    .string()
    .trim()
    .min(1, 'Date of birth is required.')
    .refine(isCalendarDate, { message: 'Enter a real date.', abort: true })
    .refine((value) => value < today, { message: 'The date of birth must be in the past.' })
    .refine((value) => value >= earliest, {
      message: `The date of birth cannot be more than ${String(MAX_AGE_YEARS)} years ago.`,
    });
}

/** Add and edit share every rule (CUS-D1, CUS-D2). `today` is fixed per opening. */
export function customerFormSchema(today: string = businessToday()) {
  return z.object({
    firstName: name('First name'),
    lastName: name('Last name'),
    nationalId: z
      .string()
      .trim()
      .min(1, 'National ID is required.')
      .regex(NATIONAL_ID_PATTERN, 'The national ID must be exactly 9 digits.'),
    dateOfBirth: dateOfBirth(today),
    email: z
      .string()
      .trim()
      .min(1, 'Email is required.')
      .max(EMAIL_MAX_LENGTH, NOT_AN_EMAIL)
      .pipe(z.email(NOT_AN_EMAIL)),
    phone: z
      .string()
      .trim()
      .min(1, 'Phone is required.')
      .regex(PHONE_PATTERN, 'Use 7 to 15 digits, with an optional leading +.'),
    address: z
      .string()
      .trim()
      .min(1, 'Address is required.')
      .refine((value) => !/[\r\n]/.test(value), { message: 'Address must be a single line.' })
      .refine((value) => codePoints(value) <= ADDRESS_MAX_LENGTH, {
        message: `Address can have at most ${String(ADDRESS_MAX_LENGTH)} characters.`,
      }),
  });
}

export type CustomerFormSchema = ReturnType<typeof customerFormSchema>;
export type CustomerFormInput = z.input<CustomerFormSchema>;
export type CustomerFormValues = z.output<CustomerFormSchema>;

export const CUSTOMER_FIELDS = [
  'firstName',
  'lastName',
  'nationalId',
  'dateOfBirth',
  'email',
  'phone',
  'address',
] as const satisfies readonly (keyof CustomerFormValues)[];

export const EMPTY_CUSTOMER_FORM: CustomerFormInput = {
  firstName: '',
  lastName: '',
  nationalId: '',
  dateOfBirth: '',
  email: '',
  phone: '',
  address: '',
};

export function formValuesOf(customer: CustomerDetail): CustomerFormValues {
  return {
    firstName: customer.firstName,
    lastName: customer.lastName,
    nationalId: customer.nationalId,
    dateOfBirth: customer.dateOfBirth,
    email: customer.email,
    phone: customer.phone,
    address: customer.address,
  };
}

/** The server stores emails in lower case, so a change of case alone is no change. */
function sameValue(field: keyof CustomerFormValues, left: string, right: string): boolean {
  return field === 'email' ? left.toLowerCase() === right.toLowerCase() : left === right;
}

/** Only changed fields are sent (CUS-D2). Values are already trimmed by the schema. */
export function changedFields(
  before: CustomerFormValues,
  after: CustomerFormValues,
): Partial<CustomerFormValues> {
  const changes: Partial<CustomerFormValues> = {};
  for (const field of CUSTOMER_FIELDS) {
    if (!sameValue(field, before[field], after[field])) changes[field] = after[field];
  }
  return changes;
}

/** The record already holds every value of `body`. */
export function recordShows(record: CustomerDetail, body: Partial<CustomerFormValues>): boolean {
  const current = formValuesOf(record);
  return CUSTOMER_FIELDS.every((field) => {
    const value = body[field];
    return value === undefined || sameValue(field, current[field], value);
  });
}
