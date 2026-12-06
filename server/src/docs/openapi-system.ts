/**
 * API-47 to 49 in the API document (Stage 10). Query parameters and bodies come from the
 * validation schemas that the routes apply; responses from strict schemas.
 */
import { z } from 'zod';
import { auditLogSchema } from '../modules/audit-logs/audit-log.dto.js';
import { auditLogQuerySchema } from '../modules/audit-logs/audit-log.schemas.js';
import { settingsSchema } from '../modules/settings/settings.dto.js';
import { updateSettingsBodySchema } from '../modules/settings/settings.schemas.js';
import type { AdministrationOperation } from './openapi-administration.js';

export const SYSTEM_OPERATIONS: Readonly<
  Record<string, Readonly<Record<string, AdministrationOperation>>>
> = {
  '/api/v1/audit-logs': {
    get: {
      operationId: 'listAuditLogs',
      summary:
        'Browse audit entries, newest first. Read only: no other audit endpoint exists. from and to are Asia/Jerusalem business dates, both included; entityId requires entityType',
      tag: 'Audit logs',
      permission: 'auditLogs.view',
      query: auditLogQuerySchema,
      data: z.array(auditLogSchema),
      paginated: true,
      errors: [{ 403: ['FORBIDDEN'] }],
    },
  },
  '/api/v1/settings': {
    get: {
      operationId: 'getSettings',
      summary:
        'The bank name, currency, and time zone. updatedBy and updatedAt only with settings.manage',
      tag: 'Settings',
      permission: 'authentication only',
      data: settingsSchema,
    },
    patch: {
      operationId: 'updateSettings',
      summary: 'Change the bank name; currency and timezone are read only and fail with 400',
      tag: 'Settings',
      permission: 'settings.manage',
      body: updateSettingsBodySchema,
      data: settingsSchema,
      errors: [{ 403: ['FORBIDDEN'] }, { 409: ['CONCURRENT_MODIFICATION'] }],
    },
  },
};
