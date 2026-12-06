/** Strict query schema of API-47 (10 §11). Unknown parameters and operators fail. */
import { z } from 'zod';
import { isCalendarDate } from '../../shared/business-date.js';
import { objectIdString, pagedQueryShape } from '../../shared/list-query.js';
import { AUDIT_ACTIONS, AUDIT_ENTITY_TYPES } from './audit-log.model.js';

export const AUDIT_SORT_FIELDS = ['createdAt'] as const;

const businessDateInput = z.string().refine(isCalendarDate);

export const auditLogQuerySchema = z
  .strictObject({
    ...pagedQueryShape(AUDIT_SORT_FIELDS),
    entityType: z.enum(AUDIT_ENTITY_TYPES).optional(),
    entityId: objectIdString.optional(),
    action: z.enum(AUDIT_ACTIONS).optional(),
    employeeId: objectIdString.optional(),
    from: businessDateInput.optional(),
    to: businessDateInput.optional(),
  })
  // `entityId` needs `entityType` (10 §11).
  .refine(({ entityId, entityType }) => entityId === undefined || entityType !== undefined, {
    path: ['entityId'],
  })
  .refine(({ from, to }) => from === undefined || to === undefined || from <= to, {
    path: ['from'],
  });

export type AuditLogQuery = z.infer<typeof auditLogQuerySchema>;
