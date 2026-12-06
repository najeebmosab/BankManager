/**
 * The audit viewer (API-47; BR-AUD-05). Read only: this module has no write path
 * besides the writer, and no route changes or deletes an entry. Newest first by
 * default; every order ends with `_id` (10 §1.2). Business dates are Asia/Jerusalem.
 */
import type { Types } from 'mongoose';
import { businessDayEnd, businessDayStart } from '../../shared/business-date.js';
import { type Pagination, paginationOf } from '../../shared/list-query.js';
import { odm } from '../../shared/odm.js';
import { EmployeeModel } from '../employees/employee.model.js';
import { AuditLogModel } from './audit-log.model.js';
import { type AuditLogDto, toAuditLog } from './audit-log.dto.js';
import type { AuditLogQuery } from './audit-log.schemas.js';

/** The filter of API-47; exported for the `explain` evidence. */
export function auditLogFilter(query: AuditLogQuery): Record<string, unknown> {
  const filter: Record<string, unknown> = {};
  if (query.entityType !== undefined) filter['entityType'] = query.entityType;
  if (query.entityId !== undefined) filter['entityId'] = query.entityId;
  if (query.action !== undefined) filter['action'] = query.action;
  if (query.employeeId !== undefined) filter['employeeId'] = query.employeeId;
  if (query.from !== undefined || query.to !== undefined) {
    filter['createdAt'] = odm.trusted({
      ...(query.from === undefined ? {} : { $gte: businessDayStart(query.from) }),
      ...(query.to === undefined ? {} : { $lt: businessDayEnd(query.to) }),
    });
  }
  return filter;
}

export function auditLogSort(query: Pick<AuditLogQuery, 'order'>): Record<string, 1 | -1> {
  const direction = (query.order ?? 'desc') === 'asc' ? 1 : -1;
  return { createdAt: direction, _id: direction };
}

export interface AuditLogPage {
  readonly data: AuditLogDto[];
  readonly pagination: Pagination;
}

export function createAuditLogService() {
  return {
    async list(query: AuditLogQuery): Promise<AuditLogPage> {
      const filter = auditLogFilter(query);
      const totalItems = await AuditLogModel.countDocuments(filter);
      const entries = await AuditLogModel.find(filter)
        .sort(auditLogSort(query))
        .skip((query.page - 1) * query.pageSize)
        .limit(query.pageSize)
        .lean();
      const ids = new Map<string, Types.ObjectId>();
      for (const { employeeId } of entries) {
        if (employeeId !== null) ids.set(employeeId.toString(), employeeId);
      }
      const employees =
        ids.size === 0
          ? []
          : await EmployeeModel.find(
              { _id: odm.trusted({ $in: [...ids.values()] }) },
              { employeeNumber: 1, firstName: 1, lastName: 1 },
            ).lean();
      const references = new Map(
        employees.map((employee) => [
          employee._id.toString(),
          {
            id: employee._id.toString(),
            employeeNumber: employee.employeeNumber,
            firstName: employee.firstName,
            lastName: employee.lastName,
          },
        ]),
      );
      return {
        data: entries.map((entry) => toAuditLog(entry, references)),
        pagination: paginationOf(query, totalItems),
      };
    },
  };
}

export type AuditLogService = ReturnType<typeof createAuditLogService>;
