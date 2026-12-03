import { ClippedCell, DateCell, TextCell } from '@/components/data-table/cells';
import { createDataTableColumns } from '@/components/data-table/data-table-features';
import { type Employee, fullName } from './employee-model';
import { EmployeeStatusBadges } from './EmployeeStatusBadges';

const column = createDataTableColumns<Employee>();

/** EMP-01: name first, then role and status, then identifiers and dates. */
export const employeeColumns = column.columns([
  column.accessor('lastName', {
    header: 'Name',
    cell: ({ row }) => <TextCell value={fullName(row.original)} />,
  }),
  column.accessor('employeeNumber', {
    header: 'Number',
    meta: { recordOrder: 3 },
    cell: (info) => <span className="whitespace-nowrap">{info.getValue()}</span>,
  }),
  column.accessor('email', {
    header: 'Email',
    meta: { priority: 2, recordOrder: 4, wide: true },
    cell: (info) => <ClippedCell value={info.getValue()} />,
  }),
  column.accessor((employee) => employee.role.name, {
    id: 'role',
    header: 'Role',
    meta: { recordOrder: 1 },
    cell: (info) => <TextCell value={info.getValue()} />,
  }),
  column.accessor('status', {
    header: 'Status',
    meta: { record: 'badge' },
    cell: ({ row }) => <EmployeeStatusBadges employee={row.original} />,
  }),
  column.accessor('createdAt', {
    header: 'Created',
    meta: { recordOrder: 5 },
    sortDescFirst: true,
    cell: (info) => <DateCell iso={info.getValue()} />,
  }),
]);
