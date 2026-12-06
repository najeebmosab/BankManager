/**
 * The AuditLog shape of 10 §2 (API-47) and the wording of the audit screens. The action
 * list is exactly the BR-AUD-02 catalogue. `changes` is the allowlisted, redacted record
 * of the writer: a field maps to `{ from?, to }`, or to `[REDACTED]` for personal data.
 */
import { z } from 'zod';
import type { ChangeRow } from '@/components/data-display/ChangeDiff';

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
export type AuditAction = (typeof AUDIT_ACTIONS)[number];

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
export type AuditEntityType = (typeof AUDIT_ENTITY_TYPES)[number];

export const ACTION_LABEL: Readonly<Record<AuditAction, string>> = {
  'auth.login.succeeded': 'Signed in',
  'auth.login.failed': 'Sign-in failed',
  'auth.logout': 'Signed out',
  'auth.refresh.reuse_detected': 'Reused session credential detected',
  'auth.password.changed': 'Password changed',
  'auth.password.reset_requested': 'Password reset requested',
  'auth.password.reset': 'Password reset',
  'auth.account.activated': 'Account activated',
  'profile.updated': 'Profile updated',
  'customer.created': 'Customer created',
  'customer.updated': 'Customer updated',
  'customer.status_changed': 'Customer status changed',
  'account.opened': 'Account opened',
  'account.frozen': 'Account frozen',
  'account.unfrozen': 'Account unfrozen',
  'account.closed': 'Account closed',
  'transaction.deposit': 'Deposit recorded',
  'transaction.withdrawal': 'Withdrawal recorded',
  'transaction.transfer': 'Transfer recorded',
  'transaction.cancelled': 'Financial operation cancelled',
  'employee.created': 'Employee created',
  'employee.updated': 'Employee updated',
  'employee.status_changed': 'Employee status changed',
  'employee.role_changed': 'Employee role changed',
  'role.created': 'Role created',
  'role.updated': 'Role updated',
  'role.deleted': 'Role deleted',
  'settings.updated': 'Settings updated',
};

export const ENTITY_LABEL: Readonly<Record<AuditEntityType, string>> = {
  Customer: 'Customer',
  Account: 'Account',
  Transaction: 'Transaction',
  FinancialOperation: 'Financial operation',
  Employee: 'Employee',
  Role: 'Role',
  Session: 'Session',
  settings: 'Settings',
};

const FIELD_LABEL: Readonly<Record<string, string>> = {
  firstName: 'First name',
  lastName: 'Last name',
  nationalId: 'National ID',
  email: 'Email',
  phone: 'Phone',
  dateOfBirth: 'Date of birth',
  address: 'Address',
  status: 'Status',
  roleId: 'Role (ID)',
  name: 'Name',
  description: 'Description',
  permissionKeys: 'Permissions',
  customerNumber: 'Customer number',
  accountNumber: 'Account number',
  customerId: 'Customer (ID)',
  accountType: 'Account type',
  transactionNumber: 'Transaction number',
  sourceAccountId: 'Source account (ID)',
  destinationAccountId: 'Destination account (ID)',
  amountMinor: 'Amount (agorot)',
  bankName: 'Bank name',
};

const employeeRefSchema = z.object({
  id: z.string(),
  employeeNumber: z.string(),
  firstName: z.string(),
  lastName: z.string(),
});
export type AuditEmployee = z.output<typeof employeeRefSchema>;

export const auditLogSchema = z.object({
  id: z.string().min(1),
  employee: employeeRefSchema.nullable(),
  // A value this client does not know is shown as received, never dropped.
  action: z.string(),
  entityType: z.string(),
  entityId: z.string().nullable(),
  changes: z.record(z.string(), z.unknown()).nullable(),
  requestId: z.string(),
  createdAt: z.string(),
});
export type AuditLogEntry = z.output<typeof auditLogSchema>;

export const REDACTED_MARK = '[REDACTED]';

const isKnownAction = (action: string): action is AuditAction =>
  AUDIT_ACTIONS.some((known) => known === action);
const isKnownEntity = (type: string): type is AuditEntityType =>
  AUDIT_ENTITY_TYPES.some((known) => known === type);

export const actionLabel = (action: string): string =>
  isKnownAction(action) ? ACTION_LABEL[action] : action;
export const entityLabel = (type: string): string =>
  isKnownEntity(type) ? ENTITY_LABEL[type] : type;

const fieldLabel = (field: string): string =>
  Object.hasOwn(FIELD_LABEL, field) ? (FIELD_LABEL[field] ?? field) : field;

function textOf(value: unknown): string | undefined {
  if (typeof value === 'string') return value;
  if (typeof value === 'number' || typeof value === 'boolean') return String(value);
  return undefined;
}

/**
 * The rows of the comparison. A `[REDACTED]` field never carries a value; an entry that
 * does not match the recorded shape shows that the field changed and nothing more.
 */
export function changeRows(changes: AuditLogEntry['changes']): ChangeRow[] {
  if (changes === null) return [];
  return Object.entries(changes).map(([field, change]) => {
    const label = fieldLabel(field);
    const id = field;
    if (change === REDACTED_MARK) return { id, field: label, redacted: true };
    if (typeof change === 'object' && change !== null) {
      const { from, to } = change as { from?: unknown; to?: unknown };
      return { id, field: label, before: textOf(from), after: textOf(to) };
    }
    return { id, field: label, redacted: true };
  });
}
