import { CircleSlash } from 'lucide-react';
import { ClippedCell, DateTimeCell, TextCell } from '@/components/data-table/cells';
import { createDataTableColumns } from '@/components/data-table/data-table-features';
import { actionLabel, type AuditLogEntry, entityLabel } from './audit-model';

const column = createDataTableColumns<AuditLogEntry>();

export function employeeName(entry: AuditLogEntry): string {
  return entry.employee
    ? `${entry.employee.firstName} ${entry.employee.lastName}`
    : 'Not signed in';
}

/** AUD-01: time and action first, then the actor and the record. */
export const auditColumns = column.columns([
  column.accessor('createdAt', {
    header: 'Time',
    sortDescFirst: true,
    meta: { recordOrder: 1 },
    cell: (info) => <DateTimeCell iso={info.getValue()} />,
  }),
  column.accessor((entry) => actionLabel(entry.action), {
    id: 'action',
    header: 'Action',
    enableSorting: false,
    cell: (info) => <TextCell value={info.getValue()} />,
  }),
  column.display({
    id: 'employee',
    header: 'Employee',
    meta: { recordOrder: 2 },
    cell: ({ row }) =>
      row.original.employee ? (
        <TextCell value={employeeName(row.original)} />
      ) : (
        <span className="inline-flex items-center gap-1 text-fg-muted">
          <CircleSlash aria-hidden="true" className="size-3.5" />
          Not signed in
        </span>
      ),
  }),
  column.accessor((entry) => entityLabel(entry.entityType), {
    id: 'entityType',
    header: 'Record',
    enableSorting: false,
    meta: { recordOrder: 3 },
    cell: (info) => <TextCell value={info.getValue()} />,
  }),
  column.accessor((entry) => entry.entityId, {
    id: 'entityId',
    header: 'Record ID',
    enableSorting: false,
    meta: { priority: 3, recordOrder: 4, wide: true },
    cell: (info) => <ClippedCell value={info.getValue()} />,
  }),
]);

/** CUS-05: the record is the customer, so only time, action, and employee are shown. */
export const customerActivityColumns = column.columns([
  auditColumns[0],
  auditColumns[1],
  auditColumns[2],
]);
