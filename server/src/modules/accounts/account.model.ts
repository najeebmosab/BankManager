import type { Types as MongooseTypes } from 'mongoose';
import { identifierPattern } from '../../shared/identifiers.js';
import {
  bson,
  closedDocument,
  type CollectionDefinition,
  hideInJson,
  SCHEMA_OPTIONS,
  setOnCreate,
  refuseReplacement,
} from '../../shared/model-support.js';
import { CURRENCY, MAX_BALANCE_MINOR, MIN_BALANCE_MINOR } from '../../shared/money.js';
import { odm, Schema } from '../../shared/odm.js';

export const ACCOUNT_TYPES = ['current', 'savings'] as const;
export const ACCOUNT_STATUSES = ['active', 'frozen', 'closed'] as const;
export type AccountType = (typeof ACCOUNT_TYPES)[number];
export type AccountStatus = (typeof ACCOUNT_STATUSES)[number];

export interface Account {
  accountNumber: string;
  customerId: MongooseTypes.ObjectId;
  accountType: AccountType;
  balanceMinor: bigint;
  currency: typeof CURRENCY;
  status: AccountStatus;
  version: number;
  openedBy: MongooseTypes.ObjectId;
  closedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

const accountSchema = new Schema<Account>(
  {
    accountNumber: {
      type: String,
      required: true,
      immutable: true,
      match: identifierPattern('ACC'),
    },
    customerId: { type: Schema.Types.ObjectId, ref: 'Customer', required: true, immutable: true },
    accountType: { type: String, required: true, enum: ACCOUNT_TYPES, immutable: true },
    balanceMinor: {
      type: Schema.Types.BigInt,
      required: true,
      default: 0n,
      validate: {
        validator: (value: bigint) =>
          value >= BigInt(MIN_BALANCE_MINOR) && value <= BigInt(MAX_BALANCE_MINOR),
        message: 'is outside the balance limits',
      },
    },
    currency: {
      type: String,
      required: true,
      enum: [CURRENCY],
      immutable: true,
    },
    status: { type: String, required: true, enum: ACCOUNT_STATUSES, default: 'active' },
    version: { type: Schema.Types.Int32, required: true, default: 0 },
    openedBy: { type: Schema.Types.ObjectId, ref: 'Employee', required: true, immutable: true },
    closedAt: { type: Date, default: null },
  },
  {
    ...SCHEMA_OPTIONS,
    collection: 'accounts',
    timestamps: true,
    toJSON: {
      ...hideInJson(['version']),
      // JSON has no bigint; the DTOs of later stages convert with `fromStoredMinor`.
      flattenMaps: true,
    },
  },
);

setOnCreate(accountSchema, { currency: CURRENCY });
refuseReplacement(accountSchema, 'accounts');

export const AccountModel = odm.model('Account', accountSchema);

export const accountCollection: CollectionDefinition = {
  name: 'accounts',
  validator: {
    $jsonSchema: closedDocument(
      [
        'accountNumber',
        'customerId',
        'accountType',
        'balanceMinor',
        'currency',
        'status',
        'version',
        'openedBy',
        'closedAt',
        'createdAt',
        'updatedAt',
      ],
      {
        accountNumber: { bsonType: 'string', pattern: identifierPattern('ACC').source },
        customerId: bson.objectId,
        accountType: bson.enumOf(ACCOUNT_TYPES),
        balanceMinor: bson.money(MIN_BALANCE_MINOR, MAX_BALANCE_MINOR),
        currency: bson.enumOf([CURRENCY]),
        status: bson.enumOf(ACCOUNT_STATUSES),
        version: bson.counter,
        openedBy: bson.objectId,
        closedAt: bson.nullableDate,
        createdAt: bson.date,
        updatedAt: bson.date,
      },
    ),
    // `closedAt` is set exactly when the account is closed, and only at a zero balance.
    $or: [
      { status: { $in: ['active', 'frozen'] }, closedAt: null },
      { status: 'closed', closedAt: { $type: 'date' }, balanceMinor: 0 },
    ],
  },
  indexes: [
    { name: 'accountNumber_unique', key: { accountNumber: 1 }, unique: true },
    { name: 'customerId_status', key: { customerId: 1, status: 1 } },
    {
      name: 'status_accountType_createdAt_id',
      key: { status: 1, accountType: 1, createdAt: 1, _id: 1 },
    },
    { name: 'createdAt_id', key: { createdAt: 1, _id: 1 } },
    { name: 'balanceMinor_id', key: { balanceMinor: 1, _id: 1 } },
    { name: 'closedAt', key: { closedAt: 1 } },
  ],
};
