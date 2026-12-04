import { DateTimeCell, MoneyCell, TextCell } from '@/components/data-table/cells';
import {
  createDataTableColumns,
  NUMERIC_COLUMN,
} from '@/components/data-table/data-table-features';
import { StatusBadge } from '@/components/ui/status-badge';
import { fullName } from '@/features/customers/customer-model';
import { AccountSideCell } from './AccountSideCell';
import type { Transaction } from './transaction-model';

const column = createDataTableColumns<Transaction>();

/** TXN-01: seven columns; Employee hides under 80rem, the accounts under 62rem. */
export function transactionColumns(canViewAccounts: boolean) {
  return column.columns([
    column.accessor('transactionNumber', {
      header: 'Number',
      // The first cell is the row link: its name holds the transaction number.
      cell: (info) => <span className="whitespace-nowrap tabular-nums">{info.getValue()}</span>,
    }),
    column.accessor('type', {
      header: 'Type',
      meta: { record: 'badge' },
      cell: (info) => <StatusBadge kind="transaction" status={info.getValue()} />,
    }),
    column.accessor('amountMinor', {
      header: 'Amount',
      meta: { ...NUMERIC_COLUMN, recordOrder: 1 },
      cell: (info) => <MoneyCell minor={info.getValue()} />,
    }),
    column.accessor((row) => row.source?.accountNumber ?? '', {
      id: 'source',
      header: 'Source',
      meta: { priority: 2, recordOrder: 3 },
      cell: ({ row }) => (
        <AccountSideCell reference={row.original.source} linked={canViewAccounts} />
      ),
    }),
    column.accessor((row) => row.destination?.accountNumber ?? '', {
      id: 'destination',
      header: 'Destination',
      meta: { priority: 2, recordOrder: 4 },
      cell: ({ row }) => (
        <AccountSideCell reference={row.original.destination} linked={canViewAccounts} />
      ),
    }),
    column.accessor((row) => fullName(row.performedBy), {
      id: 'performedBy',
      header: 'Employee',
      meta: { priority: 3, recordOrder: 5 },
      cell: (info) => <TextCell value={info.getValue()} />,
    }),
    column.accessor('createdAt', {
      header: 'Date',
      meta: { recordOrder: 2 },
      sortDescFirst: true,
      cell: (info) => <DateTimeCell iso={info.getValue()} />,
    }),
  ]);
}
