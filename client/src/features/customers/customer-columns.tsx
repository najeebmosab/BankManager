import { DateCell, StackedCell, TextCell } from '@/components/data-table/cells';
import { createDataTableColumns } from '@/components/data-table/data-table-features';
import { StatusBadge } from '@/components/ui/status-badge';
import { type CustomerListItem, fullName } from './customer-model';

const column = createDataTableColumns<CustomerListItem>();

/**
 * CUS-01: name with the number under it, then identifiers, status, and the creation
 * date. Only the list form is shown: the national ID is masked, and the address and date
 * of birth are not part of it.
 */
export const customerColumns = column.columns([
  column.accessor('lastName', {
    header: 'Name',
    meta: { sortLabel: 'Name' },
    // The first cell is the row link: its name holds the customer name and number.
    cell: ({ row }) => (
      <StackedCell primary={fullName(row.original)} secondary={row.original.customerNumber} />
    ),
  }),
  column.accessor('customerNumber', {
    header: 'Number',
    meta: { priority: 3, recordOrder: 1 },
    cell: (info) => <span className="whitespace-nowrap tabular-nums">{info.getValue()}</span>,
  }),
  column.accessor('nationalId', {
    header: 'National ID',
    meta: { recordOrder: 2 },
    cell: (info) => <span className="whitespace-nowrap tabular-nums">{info.getValue()}</span>,
  }),
  column.accessor('phone', {
    header: 'Phone',
    meta: { priority: 2, recordOrder: 3 },
    cell: (info) => <TextCell value={info.getValue()} />,
  }),
  column.accessor('status', {
    header: 'Status',
    meta: { record: 'badge' },
    cell: (info) => <StatusBadge kind="customer" status={info.getValue()} />,
  }),
  column.accessor('createdAt', {
    header: 'Created',
    meta: { priority: 2, recordOrder: 4 },
    sortDescFirst: true,
    cell: (info) => <DateCell iso={info.getValue()} />,
  }),
]);
