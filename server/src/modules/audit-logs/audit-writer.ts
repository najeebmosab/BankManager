/**
 * The only way the application writes audit entries (BR-AUD, Q-09). Each action has its
 * own allowlist of recordable fields: identifiers are stored as strings, personal data
 * only as `[REDACTED]`, and `changes` is `null` when no field changed. Anything outside
 * the allowlist is refused, so the surrounding change fails with it (BR-AUD-01).
 * Error messages name no submitted field or value.
 */
import type { ClientSession } from 'mongoose';
import { describeDatabaseError } from '../../shared/database-errors.js';
import type { Logger } from '../../shared/logger.js';
import { mongo, Types } from '../../shared/odm.js';
import { findAuditChangeViolations, REDACTED } from './audit-changes.js';
import { type AuditLog, AuditLogModel, REQUEST_ID_MAX_LENGTH } from './audit-log.model.js';

type FieldKind = 'text' | 'identifier' | 'redacted';

/**
 * `self`: the actor is the affected employee. `required`: an actor is known.
 * `none`: no authenticated employee exists (BR-AUD-04). `optional`: either.
 */
type ActorRule = 'self' | 'required' | 'none' | 'optional';

interface ActionRule {
  readonly entityType: AuditLog['entityType'];
  readonly actor: ActorRule;
  readonly fields: Readonly<Record<string, FieldKind>>;
}

const NO_FIELDS: Readonly<Record<string, FieldKind>> = {};

/** A role's permission keys are recorded as one comma-separated text in catalog order. */
const ROLE_FIELDS: Readonly<Record<string, FieldKind>> = {
  name: 'text',
  description: 'text',
  permissionKeys: 'text',
};

/** The editable customer fields (08 §4.1): names in text, personal data redacted. */
const CUSTOMER_FIELDS: Readonly<Record<string, FieldKind>> = {
  firstName: 'text',
  lastName: 'text',
  nationalId: 'redacted',
  email: 'redacted',
  phone: 'redacted',
  dateOfBirth: 'redacted',
  address: 'redacted',
};

/** A money movement: its number, its accounts, and its amount in integer agorot. */
const TRANSACTION_FIELDS: Readonly<Record<string, FieldKind>> = {
  transactionNumber: 'text',
  sourceAccountId: 'identifier',
  destinationAccountId: 'identifier',
  amountMinor: 'text',
};

/** The state-changing actions written in a transaction (Stage 04 plan 4.1, Stages 05 to 07). */
const RULES = {
  'auth.login.succeeded': { entityType: 'Employee', actor: 'self', fields: NO_FIELDS },
  'auth.logout': { entityType: 'Session', actor: 'required', fields: NO_FIELDS },
  'auth.refresh.reuse_detected': { entityType: 'Session', actor: 'required', fields: NO_FIELDS },
  'auth.password.changed': { entityType: 'Employee', actor: 'self', fields: NO_FIELDS },
  'auth.password.reset_requested': { entityType: 'Employee', actor: 'none', fields: NO_FIELDS },
  'auth.password.reset': { entityType: 'Employee', actor: 'none', fields: NO_FIELDS },
  'auth.account.activated': { entityType: 'Employee', actor: 'none', fields: NO_FIELDS },
  'profile.updated': {
    entityType: 'Employee',
    actor: 'self',
    fields: { firstName: 'text', lastName: 'text', phone: 'redacted' },
  },
  'employee.created': {
    entityType: 'Employee',
    actor: 'optional',
    fields: {
      firstName: 'text',
      lastName: 'text',
      status: 'text',
      roleId: 'identifier',
      email: 'redacted',
      phone: 'redacted',
    },
  },
  // Stage 05 administration (API-30 to 33, 37 to 39).
  'employee.updated': {
    entityType: 'Employee',
    actor: 'required',
    fields: { firstName: 'text', lastName: 'text', phone: 'redacted' },
  },
  'employee.status_changed': {
    entityType: 'Employee',
    actor: 'required',
    fields: { status: 'text' },
  },
  'employee.role_changed': {
    entityType: 'Employee',
    actor: 'required',
    fields: { roleId: 'identifier' },
  },
  // Stage 06 customers (API-11 to 13). Names and status are recorded; every personal
  // field only as `[REDACTED]` (BR-AUD-03). The customer is the entity (OI-16).
  'customer.created': {
    entityType: 'Customer',
    actor: 'required',
    fields: { ...CUSTOMER_FIELDS, customerNumber: 'text', status: 'text' },
  },
  'customer.updated': { entityType: 'Customer', actor: 'required', fields: CUSTOMER_FIELDS },
  'customer.status_changed': {
    entityType: 'Customer',
    actor: 'required',
    fields: { status: 'text' },
  },
  // Stage 07 accounts (API-18 to 21). The account is the entity (OI-16); its owner is
  // recorded as an identifier. Statuses may be recorded (BR-AUD-03) (D7-07).
  'account.opened': {
    entityType: 'Account',
    actor: 'required',
    fields: {
      accountNumber: 'text',
      customerId: 'identifier',
      accountType: 'text',
      status: 'text',
    },
  },
  'account.frozen': { entityType: 'Account', actor: 'required', fields: { status: 'text' } },
  'account.unfrozen': { entityType: 'Account', actor: 'required', fields: { status: 'text' } },
  'account.closed': { entityType: 'Account', actor: 'required', fields: { status: 'text' } },
  // Stage 08 money movements (API-25 to 27, API-53). The ledger record is the entity;
  // amounts may be recorded (BR-AUD-03), as text of integer agorot. Never the
  // idempotency key or the request fingerprint.
  'transaction.deposit': {
    entityType: 'Transaction',
    actor: 'required',
    fields: TRANSACTION_FIELDS,
  },
  'transaction.withdrawal': {
    entityType: 'Transaction',
    actor: 'required',
    fields: TRANSACTION_FIELDS,
  },
  'transaction.transfer': {
    entityType: 'Transaction',
    actor: 'required',
    fields: TRANSACTION_FIELDS,
  },
  // Stage 08 cancellation of a pending operation or a key (API-54, 55; FD-01 R7).
  'transaction.cancelled': {
    entityType: 'FinancialOperation',
    actor: 'required',
    fields: { status: 'text' },
  },
  'role.created': { entityType: 'Role', actor: 'required', fields: ROLE_FIELDS },
  'role.updated': { entityType: 'Role', actor: 'required', fields: ROLE_FIELDS },
  'role.deleted': { entityType: 'Role', actor: 'required', fields: { name: 'text' } },
  // Stage 10 settings (API-49). The settings record has the string ID `system`, so its
  // entry has no entity ID (08 §4.8). The bank name may be recorded (BR-AUD-03).
  'settings.updated': { entityType: 'settings', actor: 'required', fields: { bankName: 'text' } },
} as const satisfies Partial<Record<AuditLog['action'], ActionRule>>;

export type TransactionalAuditAction = keyof typeof RULES;

export type AuditId = InstanceType<typeof Types.ObjectId> | string;

/** Strings, or ObjectIds for identifier fields. Personal values are never stored. */
export interface AuditFieldChange {
  readonly from?: unknown;
  readonly to: unknown;
}

export interface AuditEntry {
  readonly action: TransactionalAuditAction;
  /** The authenticated employee, or `null` when there is none. */
  readonly actorId: AuditId | null;
  /**
   * The employee, role, customer, or for logout and reuse detection the session, affected.
   * `null` for the settings record only, which has no ObjectId (08 §4.8).
   */
  readonly entityId: AuditId | null;
  readonly requestId: string;
  /** A field whose `from` equals its `to` is left out. */
  readonly changes?: Readonly<Record<string, AuditFieldChange>>;
}

export interface SignInFailure {
  /** The employee matched by the submitted email, or `null`. The email is never stored. */
  readonly employeeId: AuditId | null;
  readonly requestId: string;
}

export type AuditRecord = Omit<AuditLog, 'createdAt'>;

export class AuditWriteError extends Error {
  override readonly name = 'AuditWriteError';

  constructor(reason: string) {
    super(`Audit entry refused: ${reason}.`);
  }
}

const OBJECT_ID = /^[0-9a-f]{24}$/;
const REQUEST_ID = /^[A-Za-z0-9_-]+$/;

function identifier(value: unknown): string {
  if (value instanceof mongo.ObjectId) return value.toHexString();
  if (typeof value === 'string' && OBJECT_ID.test(value)) return value;
  throw new AuditWriteError('an identifier is not valid');
}

const objectId = (value: unknown) => new Types.ObjectId(identifier(value));

function requestIdOf(value: string): string {
  if (value.length > REQUEST_ID_MAX_LENGTH || !REQUEST_ID.test(value)) {
    throw new AuditWriteError('the request identifier is not valid');
  }
  return value;
}

function fieldValue(kind: FieldKind, value: unknown): string {
  if (kind === 'identifier') return identifier(value);
  if (typeof value === 'string') return value;
  throw new AuditWriteError('a recorded value must be a string');
}

function isPlainObject(value: unknown): value is Readonly<Record<string, unknown>> {
  return (
    typeof value === 'object' && value !== null && Object.getPrototypeOf(value) === Object.prototype
  );
}

function recordedChanges(
  allowed: Readonly<Record<string, FieldKind>>,
  changes: unknown,
): AuditLog['changes'] {
  if (changes === undefined) return null;
  if (!isPlainObject(changes)) throw new AuditWriteError('the changes are not an object');

  const recorded: [string, unknown][] = [];
  for (const [field, change] of Object.entries(changes)) {
    // Own keys only: `constructor` and the like are not allowlisted.
    const kind = Object.hasOwn(allowed, field) ? allowed[field] : undefined;
    if (kind === undefined) throw new AuditWriteError('a field is not allowed for this action');
    if (
      !isPlainObject(change) ||
      !Object.keys(change).every((key) => key === 'from' || key === 'to')
    ) {
      throw new AuditWriteError('a change must hold only "from" and "to"');
    }
    const to = fieldValue(kind, change['to']);
    const from = change['from'] === undefined ? undefined : fieldValue(kind, change['from']);
    if (from === to) continue;
    if (kind === 'redacted') recorded.push([field, REDACTED]);
    else recorded.push([field, from === undefined ? { to } : { from, to }]);
  }
  if (recorded.length === 0) return null;

  const result = Object.fromEntries(recorded);
  // The second line of defence: a secret-looking value in an allowed field.
  if (findAuditChangeViolations(result).length > 0) {
    throw new AuditWriteError('a value must not be recorded');
  }
  return result;
}

/** The document that `writeAudit` stores. Pure; refuses before anything is written. */
export function buildAuditRecord(entry: AuditEntry): AuditRecord {
  if (!Object.hasOwn(RULES, entry.action)) {
    throw new AuditWriteError('the action is not written by this function');
  }
  const rule: ActionRule = RULES[entry.action];
  if ((rule.entityType === 'settings') !== (entry.entityId === null)) {
    throw new AuditWriteError('the entity does not fit this action');
  }
  const entityId = entry.entityId === null ? null : objectId(entry.entityId);
  const employeeId = entry.actorId === null ? null : objectId(entry.actorId);
  const actorAccepted = {
    self: entityId !== null && employeeId?.equals(entityId) === true,
    required: employeeId !== null,
    none: employeeId === null,
    optional: true,
  }[rule.actor];
  if (!actorAccepted) throw new AuditWriteError('the actor does not fit this action');

  return {
    employeeId,
    action: entry.action,
    entityType: rule.entityType,
    entityId,
    changes: recordedChanges(rule.fields, entry.changes),
    requestId: requestIdOf(entry.requestId),
  };
}

/** Writes the entry of a state change in that change's transaction (BR-AUD-01). */
export async function writeAudit(entry: AuditEntry, session: ClientSession): Promise<void> {
  if (!session.inTransaction()) {
    throw new AuditWriteError('a state change needs the transaction session');
  }
  await AuditLogModel.create([buildAuditRecord(entry)], { session });
}

/**
 * Records `auth.login.failed`, outside any transaction (S4-5). It never rejects, so a
 * failure cannot change the sign-in response; it is logged without request data.
 */
export async function recordSignInFailure(failure: SignInFailure, logger: Logger): Promise<void> {
  try {
    await AuditLogModel.create({
      employeeId: null,
      action: 'auth.login.failed',
      entityType: 'Employee',
      entityId: failure.employeeId === null ? null : objectId(failure.employeeId),
      changes: null,
      requestId: requestIdOf(failure.requestId),
    });
  } catch (error) {
    const { name, code } = describeDatabaseError(error);
    logger.error('a failed sign-in could not be audited', { error: name, code });
  }
}
