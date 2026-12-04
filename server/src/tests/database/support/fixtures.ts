/**
 * Hand-written valid documents for the ten collections, as the database stores them
 * (money as bigint, counters as small integers). All data is synthetic.
 */
import { createHash, randomUUID } from 'node:crypto';
import { Types } from '../../../shared/odm.js';

export type ObjectId = InstanceType<typeof Types.ObjectId>;
export const newId = (): ObjectId => new Types.ObjectId();

let sequence = 0;
export function nextNumber(): number {
  sequence += 1;
  return sequence;
}

const digits = (value: number, length: number) => String(value).padStart(length, '0');
export const businessNumber = (prefix: 'CUS' | 'ACC' | 'EMP' | 'TRX', n = nextNumber()) =>
  `${prefix}-${digits(n, 8)}`;

export const sha256 = (value: string) => createHash('sha256').update(value).digest('hex');
/** Shaped like a bcrypt hash; it corresponds to no password. */
export const FAKE_BCRYPT = `$2b$12$${'a'.repeat(53)}`;

const when = () => new Date('2026-01-15T10:00:00.000Z');

export function customerDocument(overrides: Record<string, unknown> = {}) {
  const n = nextNumber();
  return {
    _id: newId(),
    customerNumber: businessNumber('CUS', n),
    firstName: 'Synthetic',
    lastName: 'Customer',
    nationalId: digits(100_000_000 + n, 9),
    email: `customer${String(n)}@example.test`,
    phone: '+972500000000',
    dateOfBirth: '1990-05-17',
    address: '1 Example Street',
    status: 'active' as 'active' | 'suspended' | 'inactive',
    activityVersion: 0,
    createdBy: newId(),
    createdAt: when(),
    updatedAt: when(),
    ...overrides,
  };
}

export function accountDocument(overrides: Record<string, unknown> = {}) {
  return {
    _id: newId(),
    accountNumber: businessNumber('ACC'),
    customerId: newId(),
    accountType: 'current' as 'current' | 'savings',
    balanceMinor: 0n,
    currency: 'ILS' as const,
    status: 'active' as 'active' | 'frozen' | 'closed',
    version: 0,
    openedBy: newId(),
    closedAt: null as Date | null,
    createdAt: when(),
    updatedAt: when(),
    ...overrides,
  };
}

export function depositDocument(overrides: Record<string, unknown> = {}) {
  const destination = newId();
  return {
    _id: newId(),
    transactionNumber: businessNumber('TRX'),
    type: 'deposit' as 'deposit' | 'withdrawal' | 'transfer',
    sourceAccountId: null as ObjectId | null,
    destinationAccountId: destination as ObjectId | null,
    amountMinor: 500n,
    currency: 'ILS' as const,
    balanceSnapshots: [{ accountId: destination, beforeMinor: 100n, afterMinor: 600n }],
    performedBy: newId(),
    idempotencyKey: randomUUID(),
    requestFingerprint: sha256('request'),
    description: 'Synthetic deposit',
    createdAt: when(),
    ...overrides,
  };
}

export function withdrawalDocument(overrides: Record<string, unknown> = {}) {
  const source = newId();
  return depositDocument({
    type: 'withdrawal',
    sourceAccountId: source,
    destinationAccountId: null,
    balanceSnapshots: [{ accountId: source, beforeMinor: 900n, afterMinor: 400n }],
    ...overrides,
  });
}

export function transferDocument(overrides: Record<string, unknown> = {}) {
  const source = newId();
  const destination = newId();
  return depositDocument({
    type: 'transfer',
    sourceAccountId: source,
    destinationAccountId: destination,
    balanceSnapshots: [
      { accountId: source, beforeMinor: 900n, afterMinor: 400n },
      { accountId: destination, beforeMinor: 0n, afterMinor: 500n },
    ],
    ...overrides,
  });
}

/** A pending deposit registration (FD-01), as the database stores it. */
export function operationDocument(overrides: Record<string, unknown> = {}) {
  return {
    _id: newId(),
    performedBy: newId(),
    idempotencyKey: randomUUID(),
    requestFingerprint: sha256('operation'),
    operation: 'deposit' as 'deposit' | 'withdrawal' | 'transfer' | null,
    sourceAccountId: null as ObjectId | null,
    destinationAccountId: newId() as ObjectId | null,
    amountMinor: 500n as bigint | null,
    currency: 'ILS' as 'ILS' | null,
    description: 'Synthetic deposit' as string | null,
    status: 'pending' as 'pending' | 'executed' | 'rejected' | 'cancelled',
    transactionId: null as ObjectId | null,
    rejectionCode: null as string | null,
    createdAt: when(),
    resolvedAt: null as Date | null,
    ...overrides,
  };
}

export function employeeDocument(overrides: Record<string, unknown> = {}) {
  const n = nextNumber();
  return {
    _id: newId(),
    employeeNumber: businessNumber('EMP', n),
    firstName: 'Synthetic',
    lastName: 'Employee',
    email: `employee${String(n)}@example.test`,
    passwordHash: null as string | null,
    phone: '+972500000001',
    roleId: newId(),
    status: 'active' as 'active' | 'inactive',
    activatedAt: null as Date | null,
    passwordChangedAt: null as Date | null,
    lastLoginAt: null as Date | null,
    version: 0,
    createdAt: when(),
    updatedAt: when(),
    ...overrides,
  };
}

export function credentialToken(overrides: Record<string, unknown> = {}) {
  return {
    tokenHash: sha256(`token-${String(nextNumber())}`),
    purpose: 'activation' as 'activation' | 'password_reset',
    expiresAt: new Date('2026-01-16T10:00:00.000Z'),
    issuedAt: when(),
    issuedBy: null as ObjectId | null,
    ...overrides,
  };
}

export function roleDocument(overrides: Record<string, unknown> = {}) {
  return {
    _id: newId(),
    name: `Custom Role ${String(nextNumber())}`,
    description: '',
    permissionIds: [newId()],
    isSystemRole: false,
    version: 0,
    createdAt: when(),
    updatedAt: when(),
    ...overrides,
  };
}

export function protectedRoleDocument(overrides: Record<string, unknown> = {}) {
  return roleDocument({
    name: 'System Administrator',
    permissionIds: Array.from({ length: 26 }, newId),
    isSystemRole: true,
    systemKey: 'SYSTEM_ADMINISTRATOR',
    guardVersion: 0,
    ...overrides,
  });
}

export function permissionDocument(overrides: Record<string, unknown> = {}) {
  return {
    _id: newId(),
    key: 'customers.view',
    name: 'View customers',
    module: 'Customers',
    description: 'List customers.',
    ...overrides,
  };
}

export function sessionDocument(overrides: Record<string, unknown> = {}) {
  const n = nextNumber();
  return {
    _id: newId(),
    employeeId: newId(),
    refreshTokenHash: sha256(`refresh-${String(n)}`),
    previousTokenHash: null as string | null,
    rotatedAt: null as Date | null,
    rotationCount: 0,
    rememberMe: false,
    // Far in the future, so TTL removal cannot interfere with a test.
    expiresAt: new Date('2099-01-01T00:00:00.000Z'),
    revokedAt: null as Date | null,
    revokedReason: null as 'logout' | null,
    createdAt: when(),
    updatedAt: when(),
    ...overrides,
  };
}

export function auditDocument(overrides: Record<string, unknown> = {}) {
  return {
    _id: newId(),
    employeeId: newId() as ObjectId | null,
    action: 'customer.updated' as const,
    entityType: 'Customer' as 'Customer' | 'settings',
    entityId: newId() as ObjectId | null,
    changes: { email: '[REDACTED]' } as Record<string, unknown> | null,
    requestId: 'request-1',
    createdAt: when(),
    ...overrides,
  };
}

export function settingsDocument(overrides: Record<string, unknown> = {}) {
  return {
    _id: 'system' as const,
    bankName: 'Synthetic Bank',
    currency: 'ILS' as const,
    timezone: 'Asia/Jerusalem' as const,
    updatedBy: null as ObjectId | null,
    updatedAt: when(),
    ...overrides,
  };
}

export function without(document: object, field: string): Record<string, unknown> {
  return Object.fromEntries(Object.entries(document).filter(([key]) => key !== field));
}
