import type { Types as MongooseTypes } from 'mongoose';
import {
  bson,
  closedDocument,
  type CollectionDefinition,
  makeAppendOnly,
  SCHEMA_OPTIONS,
  setOnCreate,
} from '../../shared/model-support.js';
import { odm, Schema } from '../../shared/odm.js';
import {
  findAuditChangeViolations,
  FORBIDDEN_TOP_LEVEL_FIELDS,
  PERSONAL_FIELDS,
  REDACTED,
} from './audit-changes.js';

/** BR-AUD-02. */
export const AUDIT_ACTIONS = [
  'auth.login.succeeded',
  'auth.login.failed',
  'auth.logout',
  'auth.refresh.reuse_detected',
  'auth.password.changed',
  'auth.password.reset_requested',
  'auth.password.reset',
  'auth.account.activated',
  'profile.updated',
  'customer.created',
  'customer.updated',
  'customer.status_changed',
  'account.opened',
  'account.frozen',
  'account.unfrozen',
  'account.closed',
  'transaction.deposit',
  'transaction.withdrawal',
  'transaction.transfer',
  'transaction.cancelled',
  'employee.created',
  'employee.updated',
  'employee.status_changed',
  'employee.role_changed',
  'role.created',
  'role.updated',
  'role.deleted',
  'settings.updated',
] as const;

/** The settings record has the string ID `system`, so its entries use a null entity ID. */
export const AUDIT_ENTITY_TYPES = [
  'Customer',
  'Account',
  'Transaction',
  'FinancialOperation',
  'Employee',
  'Role',
  'Session',
  'settings',
] as const;

export const REQUEST_ID_MAX_LENGTH = 100;

export interface AuditLog {
  employeeId: MongooseTypes.ObjectId | null;
  action: (typeof AUDIT_ACTIONS)[number];
  entityType: (typeof AUDIT_ENTITY_TYPES)[number];
  entityId: MongooseTypes.ObjectId | null;
  changes: Record<string, unknown> | null;
  requestId: string;
  createdAt: Date;
}

const auditLogSchema = new Schema<AuditLog>(
  {
    employeeId: {
      type: Schema.Types.ObjectId,
      ref: 'Employee',
      immutable: true,
    },
    action: { type: String, required: true, enum: AUDIT_ACTIONS, immutable: true },
    entityType: { type: String, required: true, enum: AUDIT_ENTITY_TYPES, immutable: true },
    entityId: { type: Schema.Types.ObjectId, immutable: true },
    changes: {
      type: Schema.Types.Mixed,
      immutable: true,
      validate: {
        validator: (value: unknown) => findAuditChangeViolations(value).length === 0,
        // The message names no field value.
        message: 'contains data that must not be recorded',
      },
    },
    requestId: {
      type: String,
      required: true,
      maxlength: REQUEST_ID_MAX_LENGTH,
      match: /^[A-Za-z0-9_-]+$/,
      immutable: true,
    },
  },
  {
    ...SCHEMA_OPTIONS,
    collection: 'auditLogs',
    timestamps: { createdAt: true, updatedAt: false },
    minimize: false,
  },
);

auditLogSchema.pre('validate', function () {
  if (this.entityType === 'settings' && this.entityId !== null) {
    this.invalidate('entityId', 'must be null for settings');
  }
});
setOnCreate(auditLogSchema, { employeeId: null, entityId: null, changes: null });

makeAppendOnly(auditLogSchema, 'auditLogs');

export const AuditLogModel = odm.model('AuditLog', auditLogSchema);

export const auditLogCollection: CollectionDefinition = {
  name: 'auditLogs',
  validator: {
    $jsonSchema: closedDocument(
      ['employeeId', 'action', 'entityType', 'entityId', 'changes', 'requestId', 'createdAt'],
      {
        employeeId: bson.nullableObjectId,
        action: bson.enumOf(AUDIT_ACTIONS),
        entityType: bson.enumOf(AUDIT_ENTITY_TYPES),
        entityId: bson.nullableObjectId,
        // The database checks top-level fields only; nested content is an
        // application rule.
        changes: {
          bsonType: ['object', 'null'],
          properties: Object.fromEntries(
            PERSONAL_FIELDS.map((field) => [field, { enum: [REDACTED] }]),
          ),
          not: {
            anyOf: FORBIDDEN_TOP_LEVEL_FIELDS.map((field) => ({
              bsonType: 'object',
              required: [field],
            })),
          },
        },
        requestId: {
          bsonType: 'string',
          maxLength: REQUEST_ID_MAX_LENGTH,
          pattern: '^[A-Za-z0-9_-]+$',
        },
        createdAt: bson.date,
      },
    ),
    $or: [{ entityType: { $ne: 'settings' } }, { entityId: null }],
  },
  indexes: [
    {
      name: 'entityType_entityId_createdAt_id',
      key: { entityType: 1, entityId: 1, createdAt: 1, _id: 1 },
    },
    { name: 'entityType_createdAt_id', key: { entityType: 1, createdAt: 1, _id: 1 } },
    { name: 'employeeId_createdAt_id', key: { employeeId: 1, createdAt: 1, _id: 1 } },
    { name: 'action_createdAt_id', key: { action: 1, createdAt: 1, _id: 1 } },
    { name: 'createdAt_id', key: { createdAt: 1, _id: 1 } },
  ],
};
