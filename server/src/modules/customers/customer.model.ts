import type { Types as MongooseTypes } from 'mongoose';
import { businessDate, isCalendarDate } from '../../shared/business-date.js';
import { identifierPattern } from '../../shared/identifiers.js';
import {
  bson,
  closedDocument,
  type CollectionDefinition,
  emailBson,
  emailField,
  phoneBson,
  phoneField,
  requiredText,
  SCHEMA_OPTIONS,
  singleLine,
  lengthBetween,
  refuseReplacement,
} from '../../shared/model-support.js';
import { odm, Schema } from '../../shared/odm.js';
import { maskNationalId, NATIONAL_ID_PATTERN } from './national-id.js';

export const CUSTOMER_STATUSES = ['active', 'suspended', 'inactive'] as const;
export type CustomerStatus = (typeof CUSTOMER_STATUSES)[number];

export const NAME_MAX_LENGTH = 50;
export const ADDRESS_MAX_LENGTH = 200;
export const MAX_AGE_YEARS = 120;

export interface Customer {
  customerNumber: string;
  firstName: string;
  lastName: string;
  nationalId: string;
  email: string;
  phone: string;
  /** `YYYY-MM-DD`; a calendar date, not an instant. */
  dateOfBirth: string;
  address: string;
  status: CustomerStatus;
  activityVersion: number;
  createdBy: MongooseTypes.ObjectId;
  createdAt: Date;
  updatedAt: Date;
}

/** A real date before today (Asia/Jerusalem) and at most 120 years ago. No minimum age. */
export function isValidDateOfBirth(value: string, today: string = businessDate()): boolean {
  if (!isCalendarDate(value)) return false;
  const earliest = `${String(Number(today.slice(0, 4)) - MAX_AGE_YEARS)}${today.slice(4)}`;
  return value < today && value >= earliest;
}

const customerSchema = new Schema<Customer>(
  {
    customerNumber: {
      type: String,
      required: true,
      immutable: true,
      match: identifierPattern('CUS'),
    },
    firstName: requiredText(1, NAME_MAX_LENGTH),
    lastName: requiredText(1, NAME_MAX_LENGTH),
    nationalId: { type: String, required: true, match: NATIONAL_ID_PATTERN },
    email: emailField,
    phone: phoneField,
    dateOfBirth: {
      type: String,
      required: true,
      validate: {
        validator: (value: string) => isValidDateOfBirth(value),
        message: 'must be a past calendar date within 120 years',
      },
    },
    address: {
      type: String,
      required: true,
      trim: true,
      validate: [lengthBetween(1, ADDRESS_MAX_LENGTH), singleLine],
    },
    status: { type: String, required: true, enum: CUSTOMER_STATUSES, default: 'active' },
    activityVersion: { type: Schema.Types.Int32, required: true, default: 0 },
    createdBy: { type: Schema.Types.ObjectId, ref: 'Employee', required: true, immutable: true },
  },
  {
    ...SCHEMA_OPTIONS,
    collection: 'customers',
    timestamps: true,
    // Safe by default: only an authorized detail response reads the full value.
    toJSON: {
      transform: (_document: unknown, result: Record<string, unknown>) => {
        const { nationalId } = result;
        if (typeof nationalId === 'string') result['nationalId'] = maskNationalId(nationalId);
        delete result['activityVersion'];
        return result;
      },
    },
  },
);

refuseReplacement(customerSchema, 'customers');

export const CustomerModel = odm.model('Customer', customerSchema);

export const customerCollection: CollectionDefinition = {
  name: 'customers',
  validator: {
    $jsonSchema: closedDocument(
      [
        'customerNumber',
        'firstName',
        'lastName',
        'nationalId',
        'email',
        'phone',
        'dateOfBirth',
        'address',
        'status',
        'activityVersion',
        'createdBy',
        'createdAt',
        'updatedAt',
      ],
      {
        customerNumber: { bsonType: 'string', pattern: identifierPattern('CUS').source },
        firstName: bson.text(1, NAME_MAX_LENGTH),
        lastName: bson.text(1, NAME_MAX_LENGTH),
        nationalId: { bsonType: 'string', pattern: NATIONAL_ID_PATTERN.source },
        email: emailBson,
        phone: phoneBson,
        // Format only: "past and within 120 years" depends on today (application rule).
        dateOfBirth: {
          bsonType: 'string',
          pattern: '^\\d{4}-(0[1-9]|1[0-2])-(0[1-9]|[12]\\d|3[01])$',
        },
        address: bson.line(1, ADDRESS_MAX_LENGTH),
        status: bson.enumOf(CUSTOMER_STATUSES),
        activityVersion: bson.counter,
        createdBy: bson.objectId,
        createdAt: bson.date,
        updatedAt: bson.date,
      },
    ),
  },
  indexes: [
    { name: 'customerNumber_unique', key: { customerNumber: 1 }, unique: true },
    { name: 'nationalId_unique', key: { nationalId: 1 }, unique: true },
    { name: 'status_createdAt_id', key: { status: 1, createdAt: 1, _id: 1 } },
    { name: 'lastName_firstName_id', key: { lastName: 1, firstName: 1, _id: 1 } },
    { name: 'firstName_id', key: { firstName: 1, _id: 1 } },
    { name: 'email', key: { email: 1 } },
    { name: 'phone', key: { phone: 1 } },
    { name: 'createdAt_id', key: { createdAt: 1, _id: 1 } },
  ],
};
