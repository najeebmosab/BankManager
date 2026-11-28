import type { Types as MongooseTypes } from 'mongoose';
import { DESCRIPTION_MAX_LENGTH } from '../../shared/idempotency.js';
import { identifierPattern } from '../../shared/identifiers.js';
import {
  bson,
  closedDocument,
  type CollectionDefinition,
  hideInJson,
  lengthBetween,
  makeAppendOnly,
  SCHEMA_OPTIONS,
  setOnCreate,
} from '../../shared/model-support.js';
import {
  CURRENCY,
  MAX_BALANCE_MINOR,
  MAX_TRANSACTION_MINOR,
  MIN_BALANCE_MINOR,
  MIN_TRANSACTION_MINOR,
} from '../../shared/money.js';
import { odm, Schema } from '../../shared/odm.js';

export const TRANSACTION_TYPES = ['deposit', 'withdrawal', 'transfer'] as const;
export type TransactionType = (typeof TRANSACTION_TYPES)[number];

export interface BalanceSnapshot {
  accountId: MongooseTypes.ObjectId;
  beforeMinor: bigint;
  afterMinor: bigint;
}

export interface Transaction {
  transactionNumber: string;
  type: TransactionType;
  sourceAccountId: MongooseTypes.ObjectId | null;
  destinationAccountId: MongooseTypes.ObjectId | null;
  amountMinor: bigint;
  currency: typeof CURRENCY;
  /** One entry per affected account; for a transfer, the source comes first. */
  balanceSnapshots: BalanceSnapshot[];
  performedBy: MongooseTypes.ObjectId;
  idempotencyKey: string;
  requestFingerprint: string;
  description: string;
  createdAt: Date;
}

const LOWERCASE_UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

const balanceField = {
  type: Schema.Types.BigInt,
  required: true,
  validate: {
    validator: (value: bigint) =>
      value >= BigInt(MIN_BALANCE_MINOR) && value <= BigInt(MAX_BALANCE_MINOR),
    message: 'is outside the balance limits',
  },
} as const;

const snapshotSchema = new Schema<BalanceSnapshot>(
  {
    accountId: { type: Schema.Types.ObjectId, ref: 'Account', required: true },
    beforeMinor: balanceField,
    afterMinor: balanceField,
  },
  { _id: false, strict: 'throw' },
);

type Shape = Pick<
  Transaction,
  'type' | 'sourceAccountId' | 'destinationAccountId' | 'amountMinor' | 'balanceSnapshots'
>;

/** The accounts a movement affects, with the sign of each balance change. */
function expectedMovements(
  transaction: Shape,
): readonly (readonly [MongooseTypes.ObjectId, bigint])[] | undefined {
  const { type, sourceAccountId: source, destinationAccountId: destination } = transaction;
  const amount = transaction.amountMinor;
  if (type === 'deposit') {
    return source === null && destination ? [[destination, amount]] : undefined;
  }
  if (type === 'withdrawal') {
    return source && destination === null ? [[source, -amount]] : undefined;
  }
  // A required side can also be unset when its value failed to cast.
  if (!source || !destination || source.equals(destination)) return undefined;
  return [
    [source, -amount],
    [destination, amount],
  ];
}

export function isConsistentShape(transaction: Shape): boolean {
  const movements = expectedMovements(transaction);
  const snapshots = transaction.balanceSnapshots;
  if (movements === undefined || snapshots.length !== movements.length) return false;
  return movements.every(([accountId, change], index) => {
    const snapshot = snapshots[index];
    return (
      snapshot !== undefined &&
      // A value that failed to cast is left unset before field validation reports it.
      typeof snapshot.beforeMinor === 'bigint' &&
      typeof snapshot.afterMinor === 'bigint' &&
      accountId.equals(snapshot.accountId) &&
      snapshot.afterMinor - snapshot.beforeMinor === change
    );
  });
}

const transactionSchema = new Schema<Transaction>(
  {
    transactionNumber: {
      type: String,
      required: true,
      immutable: true,
      match: identifierPattern('TRX'),
    },
    type: { type: String, required: true, enum: TRANSACTION_TYPES, immutable: true },
    sourceAccountId: {
      type: Schema.Types.ObjectId,
      ref: 'Account',
      immutable: true,
    },
    destinationAccountId: {
      type: Schema.Types.ObjectId,
      ref: 'Account',
      immutable: true,
    },
    amountMinor: {
      type: Schema.Types.BigInt,
      required: true,
      immutable: true,
      validate: {
        validator: (value: bigint) =>
          value >= BigInt(MIN_TRANSACTION_MINOR) && value <= BigInt(MAX_TRANSACTION_MINOR),
        message: 'is outside the transaction limits',
      },
    },
    currency: {
      type: String,
      required: true,
      enum: [CURRENCY],
      immutable: true,
    },
    balanceSnapshots: { type: [snapshotSchema], required: true, immutable: true },
    performedBy: { type: Schema.Types.ObjectId, ref: 'Employee', required: true, immutable: true },
    idempotencyKey: {
      type: String,
      required: true,
      lowercase: true,
      match: LOWERCASE_UUID,
      immutable: true,
      select: false,
    },
    requestFingerprint: {
      type: String,
      required: true,
      match: /^[0-9a-f]{64}$/,
      immutable: true,
      select: false,
    },
    description: {
      type: String,
      required: true,
      trim: true,
      immutable: true,
      validate: lengthBetween(1, DESCRIPTION_MAX_LENGTH),
    },
  },
  {
    ...SCHEMA_OPTIONS,
    collection: 'transactions',
    timestamps: { createdAt: true, updatedAt: false },
    toJSON: hideInJson(['idempotencyKey', 'requestFingerprint']),
  },
);

setOnCreate(transactionSchema, {
  currency: CURRENCY,
  sourceAccountId: null,
  destinationAccountId: null,
});

transactionSchema.pre('validate', function () {
  if (!isConsistentShape(this)) {
    this.invalidate('type', 'accounts, amount, and balance snapshots do not match the type');
  }
});
makeAppendOnly(transactionSchema, 'transactions');

export const TransactionModel = odm.model('Transaction', transactionSchema);

const element = (index: number) => ({ $arrayElemAt: ['$balanceSnapshots', index] });
const field = (index: number, name: string) => ({
  $let: { vars: { entry: element(index) }, in: `$$entry.${name}` },
});
/** Snapshot `index` belongs to `account` and moved by `+amount` or `-amount`. */
const moved = (index: number, account: string, direction: 'up' | 'down') => [
  { $eq: [field(index, 'accountId'), account] },
  {
    $eq: [
      direction === 'up'
        ? { $subtract: [field(index, 'afterMinor'), field(index, 'beforeMinor')] }
        : { $subtract: [field(index, 'beforeMinor'), field(index, 'afterMinor')] },
      '$amountMinor',
    ],
  },
];

const typed = (type: TransactionType, source: object, destination: object, snapshots: number) => ({
  properties: {
    type: { enum: [type] },
    sourceAccountId: source,
    destinationAccountId: destination,
    balanceSnapshots: { minItems: snapshots, maxItems: snapshots },
  },
});

const none = { bsonType: 'null' };

export const transactionCollection: CollectionDefinition = {
  name: 'transactions',
  validator: {
    $and: [
      {
        $jsonSchema: {
          ...closedDocument(
            [
              'transactionNumber',
              'type',
              'sourceAccountId',
              'destinationAccountId',
              'amountMinor',
              'currency',
              'balanceSnapshots',
              'performedBy',
              'idempotencyKey',
              'requestFingerprint',
              'description',
              'createdAt',
            ],
            {
              transactionNumber: { bsonType: 'string', pattern: identifierPattern('TRX').source },
              type: bson.enumOf(TRANSACTION_TYPES),
              sourceAccountId: bson.nullableObjectId,
              destinationAccountId: bson.nullableObjectId,
              amountMinor: bson.money(MIN_TRANSACTION_MINOR, MAX_TRANSACTION_MINOR),
              currency: bson.enumOf([CURRENCY]),
              balanceSnapshots: {
                bsonType: 'array',
                minItems: 1,
                maxItems: 2,
                items: {
                  bsonType: 'object',
                  additionalProperties: false,
                  required: ['accountId', 'beforeMinor', 'afterMinor'],
                  properties: {
                    accountId: bson.objectId,
                    beforeMinor: bson.money(MIN_BALANCE_MINOR, MAX_BALANCE_MINOR),
                    afterMinor: bson.money(MIN_BALANCE_MINOR, MAX_BALANCE_MINOR),
                  },
                },
              },
              performedBy: bson.objectId,
              idempotencyKey: { bsonType: 'string', pattern: LOWERCASE_UUID.source },
              requestFingerprint: bson.sha256,
              description: bson.text(1, DESCRIPTION_MAX_LENGTH),
              createdAt: bson.date,
            },
          ),
          oneOf: [
            typed('deposit', none, bson.objectId, 1),
            typed('withdrawal', bson.objectId, none, 1),
            typed('transfer', bson.objectId, bson.objectId, 2),
          ],
        },
      },
      {
        $expr: {
          $switch: {
            branches: [
              {
                case: { $eq: ['$type', 'deposit'] },
                then: { $and: moved(0, '$destinationAccountId', 'up') },
              },
              {
                case: { $eq: ['$type', 'withdrawal'] },
                then: { $and: moved(0, '$sourceAccountId', 'down') },
              },
              {
                case: { $eq: ['$type', 'transfer'] },
                then: {
                  $and: [
                    { $ne: ['$sourceAccountId', '$destinationAccountId'] },
                    ...moved(0, '$sourceAccountId', 'down'),
                    ...moved(1, '$destinationAccountId', 'up'),
                  ],
                },
              },
            ],
            default: false,
          },
        },
      },
    ],
  },
  indexes: [
    { name: 'transactionNumber_unique', key: { transactionNumber: 1 }, unique: true },
    {
      name: 'performedBy_idempotencyKey_unique',
      key: { performedBy: 1, idempotencyKey: 1 },
      unique: true,
    },
    { name: 'sourceAccountId_createdAt_id', key: { sourceAccountId: 1, createdAt: 1, _id: 1 } },
    {
      name: 'destinationAccountId_createdAt_id',
      key: { destinationAccountId: 1, createdAt: 1, _id: 1 },
    },
    { name: 'type_createdAt_id', key: { type: 1, createdAt: 1, _id: 1 } },
    { name: 'performedBy_createdAt_id', key: { performedBy: 1, createdAt: 1, _id: 1 } },
    { name: 'createdAt_id', key: { createdAt: 1, _id: 1 } },
    { name: 'amountMinor_id', key: { amountMinor: 1, _id: 1 } },
  ],
};
