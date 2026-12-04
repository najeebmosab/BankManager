/**
 * The financial operation record (ADR-014 option B+, FD-01; 08 §4.10). The server's
 * durable record of every money request an employee registers: the request is stored
 * before it can execute, and it ends in exactly one terminal state.
 *
 * - `pending`: registered, not executed. At most one per employee (partial unique index,
 *   FD-02). It executes only through an explicit execution request of its owner.
 * - `executed`: the ledger record `transactionId` was committed in the same transaction.
 * - `rejected`: a definitive business rejection (`rejectionCode`), decided by reads
 *   before any write; no money moved and the request never executes (R4).
 * - `cancelled`: cancelled by its owner; never executes. A record without a payload is
 *   a cancellation tombstone for a key whose registration answer was lost (R7).
 *
 * Terminal states never change: every update of the application is conditional on
 * `status: 'pending'` (enforced below for Mongoose updates). Records are never deleted
 * or expired: the runtime database user has no remove privilege on the collection.
 * The idempotency key and the request fingerprint are never returned (10 §2).
 */
import type { Types as MongooseTypes } from 'mongoose';
import { DESCRIPTION_MAX_LENGTH } from '../../shared/idempotency.js';
import {
  bson,
  closedDocument,
  type CollectionDefinition,
  hideInJson,
  lengthBetween,
  refuseReplacement,
  SCHEMA_OPTIONS,
  setOnCreate,
} from '../../shared/model-support.js';
import { CURRENCY, MAX_TRANSACTION_MINOR, MIN_TRANSACTION_MINOR } from '../../shared/money.js';
import { odm, Schema } from '../../shared/odm.js';
import { TRANSACTION_TYPES, type TransactionType } from './transaction.model.js';

export const OPERATION_STATUSES = ['pending', 'executed', 'rejected', 'cancelled'] as const;
export type OperationStatus = (typeof OPERATION_STATUSES)[number];

/** The definitive business rejections (R4, review M3). No other code closes a record. */
export const FINAL_REJECTION_CODES = [
  'ACCOUNT_NOT_FOUND',
  'ACCOUNT_NOT_ACTIVE',
  'CUSTOMER_NOT_ACTIVE',
  'INSUFFICIENT_BALANCE',
  'BALANCE_LIMIT_EXCEEDED',
] as const;
export type FinalRejectionCode = (typeof FINAL_REJECTION_CODES)[number];

export interface FinancialOperation {
  performedBy: MongooseTypes.ObjectId;
  idempotencyKey: string;
  /** `null` only on a cancellation tombstone, as every payload field. */
  requestFingerprint: string | null;
  operation: TransactionType | null;
  sourceAccountId: MongooseTypes.ObjectId | null;
  destinationAccountId: MongooseTypes.ObjectId | null;
  amountMinor: bigint | null;
  currency: typeof CURRENCY | null;
  description: string | null;
  status: OperationStatus;
  transactionId: MongooseTypes.ObjectId | null;
  rejectionCode: FinalRejectionCode | null;
  createdAt: Date;
  resolvedAt: Date | null;
}

const LOWERCASE_UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

const operationSchema = new Schema<FinancialOperation>(
  {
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
      match: /^[0-9a-f]{64}$/,
      immutable: true,
      select: false,
    },
    operation: { type: String, enum: [...TRANSACTION_TYPES, null], immutable: true },
    sourceAccountId: { type: Schema.Types.ObjectId, ref: 'Account', immutable: true },
    destinationAccountId: { type: Schema.Types.ObjectId, ref: 'Account', immutable: true },
    amountMinor: {
      type: Schema.Types.BigInt,
      immutable: true,
      validate: {
        validator: (value: bigint | null) =>
          value === null ||
          (value >= BigInt(MIN_TRANSACTION_MINOR) && value <= BigInt(MAX_TRANSACTION_MINOR)),
        message: 'is outside the transaction limits',
      },
    },
    currency: { type: String, enum: [CURRENCY, null], immutable: true },
    description: {
      type: String,
      trim: true,
      immutable: true,
      validate: {
        validator: (value: string | null) =>
          value === null || lengthBetween(1, DESCRIPTION_MAX_LENGTH).validator(value),
        message: `must have 1 to ${String(DESCRIPTION_MAX_LENGTH)} characters`,
      },
    },
    status: { type: String, required: true, enum: OPERATION_STATUSES },
    transactionId: { type: Schema.Types.ObjectId, ref: 'Transaction' },
    rejectionCode: { type: String, enum: [...FINAL_REJECTION_CODES, null] },
    resolvedAt: { type: Date },
  },
  {
    ...SCHEMA_OPTIONS,
    collection: 'financialOperations',
    timestamps: { createdAt: true, updatedAt: false },
    toJSON: hideInJson(['idempotencyKey', 'requestFingerprint']),
  },
);

setOnCreate(operationSchema, {
  requestFingerprint: null,
  operation: null,
  sourceAccountId: null,
  destinationAccountId: null,
  amountMinor: null,
  currency: null,
  description: null,
  transactionId: null,
  rejectionCode: null,
  resolvedAt: null,
});

export class OperationTransitionViolation extends Error {
  override readonly name = 'OperationTransitionViolation';

  constructor() {
    super('A financial operation can change only while it is pending.');
  }
}

/**
 * Guard rail for terminal immutability: a Mongoose update must name `status: 'pending'`
 * in its filter, and nothing is deleted. Direct driver calls are not covered; the
 * runtime user has no remove privilege, and the tests check every transition.
 */
function requirePendingFilter(filter: unknown): void {
  const status =
    typeof filter === 'object' && filter !== null
      ? (filter as Readonly<Record<string, unknown>>)['status']
      : undefined;
  if (status !== 'pending') throw new OperationTransitionViolation();
}

operationSchema.pre(
  ['updateOne', 'updateMany', 'findOneAndUpdate'],
  { document: false, query: true },
  function () {
    requirePendingFilter(this.getFilter());
  },
);
operationSchema.pre(
  ['deleteOne', 'deleteMany', 'findOneAndDelete'],
  { document: false, query: true },
  () => {
    throw new OperationTransitionViolation();
  },
);
operationSchema.pre(['updateOne', 'deleteOne'], { document: true, query: false }, () => {
  throw new OperationTransitionViolation();
});
operationSchema.pre('save', function () {
  if (!this.isNew) throw new OperationTransitionViolation();
});
refuseReplacement(operationSchema, 'financialOperations');

export const FinancialOperationModel = odm.model('FinancialOperation', operationSchema);

const objectIdType = { $type: 'objectId' };
const dateType = { $type: 'date' };

/** A cancellation tombstone: no payload (R7). */
const TOMBSTONE = {
  requestFingerprint: null,
  operation: null,
  sourceAccountId: null,
  destinationAccountId: null,
  amountMinor: null,
  currency: null,
  description: null,
  status: 'cancelled',
  transactionId: null,
  rejectionCode: null,
  resolvedAt: dateType,
};

/** Each operation names exactly the accounts it moves money between. */
const SHAPES = [
  { operation: 'deposit', sourceAccountId: null, destinationAccountId: objectIdType },
  { operation: 'withdrawal', sourceAccountId: objectIdType, destinationAccountId: null },
  {
    operation: 'transfer',
    sourceAccountId: objectIdType,
    destinationAccountId: objectIdType,
    $expr: { $ne: ['$sourceAccountId', '$destinationAccountId'] },
  },
];

/** The ledger reference and the rejection are set exactly with their terminal state. */
const STATES = [
  { status: 'pending', transactionId: null, rejectionCode: null, resolvedAt: null },
  { status: 'executed', transactionId: objectIdType, rejectionCode: null, resolvedAt: dateType },
  {
    status: 'rejected',
    transactionId: null,
    rejectionCode: { $type: 'string' },
    resolvedAt: dateType,
  },
  { status: 'cancelled', transactionId: null, rejectionCode: null, resolvedAt: dateType },
];

export const financialOperationCollection: CollectionDefinition = {
  name: 'financialOperations',
  validator: {
    $jsonSchema: closedDocument(
      [
        'performedBy',
        'idempotencyKey',
        'requestFingerprint',
        'operation',
        'sourceAccountId',
        'destinationAccountId',
        'amountMinor',
        'currency',
        'description',
        'status',
        'transactionId',
        'rejectionCode',
        'createdAt',
        'resolvedAt',
      ],
      {
        performedBy: bson.objectId,
        idempotencyKey: { bsonType: 'string', pattern: LOWERCASE_UUID.source },
        requestFingerprint: bson.nullableSha256,
        operation: bson.enumOf([...TRANSACTION_TYPES, null]),
        sourceAccountId: bson.nullableObjectId,
        destinationAccountId: bson.nullableObjectId,
        amountMinor: {
          bsonType: ['long', 'null'],
          minimum: MIN_TRANSACTION_MINOR,
          maximum: MAX_TRANSACTION_MINOR,
        },
        currency: bson.enumOf([CURRENCY, null]),
        description: { ...bson.text(1, DESCRIPTION_MAX_LENGTH), bsonType: ['string', 'null'] },
        status: bson.enumOf(OPERATION_STATUSES),
        transactionId: bson.nullableObjectId,
        rejectionCode: bson.enumOf([...FINAL_REJECTION_CODES, null]),
        createdAt: bson.date,
        resolvedAt: bson.nullableDate,
      },
    ),
    $or: [
      TOMBSTONE,
      {
        $and: [
          {
            requestFingerprint: { $type: 'string' },
            amountMinor: { $type: 'long' },
            currency: CURRENCY,
            description: { $type: 'string' },
          },
          { $or: SHAPES },
          { $or: STATES },
        ],
      },
    ],
  },
  indexes: [
    {
      name: 'performedBy_idempotencyKey_unique',
      key: { performedBy: 1, idempotencyKey: 1 },
      unique: true,
    },
    // FD-02: at most one pending operation per employee, enforced by the database.
    {
      name: 'performedBy_pending_unique',
      key: { performedBy: 1 },
      unique: true,
      partialFilterExpression: { status: 'pending' },
    },
  ],
};
