/**
 * The AuditLog shape of 10 §2. Stored entries are copied field by field, so nothing
 * unnamed reaches a response. The employee is a minimal reference; `null` when the entry
 * has no authenticated employee (BR-AUD-04). Entity names are never resolved here.
 */
import type { Types } from 'mongoose';
import { z } from 'zod';
import { employeeRefSchema } from '../transactions/transaction.dto.js';
import { AUDIT_ACTIONS, AUDIT_ENTITY_TYPES, type AuditLog } from './audit-log.model.js';

export const auditLogSchema = z.strictObject({
  id: z.string(),
  employee: employeeRefSchema.nullable(),
  action: z.enum(AUDIT_ACTIONS),
  entityType: z.enum(AUDIT_ENTITY_TYPES),
  entityId: z.string().nullable(),
  changes: z.record(z.string(), z.unknown()).nullable(),
  requestId: z.string(),
  createdAt: z.iso.datetime(),
});

export type AuditLogDto = z.infer<typeof auditLogSchema>;

export type StoredAuditLog = AuditLog & { readonly _id: Types.ObjectId };

export function toAuditLog(
  entry: StoredAuditLog,
  employees: ReadonlyMap<string, z.infer<typeof employeeRefSchema>>,
): AuditLogDto {
  return {
    id: entry._id.toString(),
    employee:
      entry.employeeId === null ? null : (employees.get(entry.employeeId.toString()) ?? null),
    action: entry.action,
    entityType: entry.entityType,
    entityId: entry.entityId === null ? null : entry.entityId.toString(),
    changes: entry.changes,
    requestId: entry.requestId,
    createdAt: entry.createdAt.toISOString(),
  };
}
