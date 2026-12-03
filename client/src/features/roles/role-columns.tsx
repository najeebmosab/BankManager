import { ClippedCell, CountCell, DateCell } from '@/components/data-table/cells';
import {
  createDataTableColumns,
  NUMERIC_COLUMN,
} from '@/components/data-table/data-table-features';
import { PERMISSION_KEYS } from '@/lib/permissions';
import type { Role } from './role-model';
import { ProtectedBadge } from './ProtectedBadge';

const column = createDataTableColumns<Role>();

/** ROL-01: role name and protection, then permission and employee counts. */
export const roleColumns = column.columns([
  column.accessor('name', {
    header: 'Role',
    cell: ({ row }) => (
      <span className="inline-flex flex-wrap items-center gap-2">
        <span>{row.original.name}</span>
        {row.original.isSystemRole ? <ProtectedBadge /> : null}
      </span>
    ),
  }),
  column.accessor('description', {
    header: 'Description',
    meta: { priority: 2, recordOrder: 3, wide: true },
    cell: (info) => <ClippedCell value={info.getValue()} />,
  }),
  column.accessor((role) => role.permissionKeys.length, {
    id: 'permissions',
    header: 'Permissions',
    meta: { ...NUMERIC_COLUMN, recordOrder: 1 },
    cell: (info) => `${String(info.getValue())} of ${String(PERMISSION_KEYS.length)}`,
  }),
  column.accessor('assignedEmployeeCount', {
    header: 'Employees',
    meta: { ...NUMERIC_COLUMN, recordOrder: 2 },
    cell: (info) => <CountCell value={info.getValue()} />,
  }),
  column.accessor('createdAt', {
    header: 'Created',
    meta: { priority: 3, recordOrder: 4 },
    sortDescFirst: true,
    cell: (info) => <DateCell iso={info.getValue()} />,
  }),
]);
