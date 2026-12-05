import { DateTimeCell, MoneyCell, StackedCell, TextCell } from '@/components/data-table/cells';
import {
  createDataTableColumns,
  NUMERIC_COLUMN,
} from '@/components/data-table/data-table-features';
import { StatusBadge } from '@/components/ui/status-badge';
import { fullName } from '@/features/customers/customer-model';
import type { Transaction } from '@/features/transactions/transaction-model';

const column = createDataTableColumns<Transaction>();

/** The account a transaction touched, and its side; a transfer names both. */
function accountsOf(transaction: Transaction): { primary: string; secondary: string } {
  const { source, destination } = transaction;
  if (source && destination) {
    return { primary: source.accountNumber, secondary: `to ${destination.accountNumber}` };
  }
  if (destination) return { primary: destination.accountNumber, secondary: 'Destination' };
  if (source) return { primary: source.accountNumber, secondary: 'Source' };
  return { primary: '', secondary: '' };
}

/** DSH-01 "Recent transactions": six columns; Employee hides on narrower tables. */
export const RECENT_COLUMNS = column.columns([
  column.accessor('transactionNumber', {
    header: 'Transaction',
    // The first cell is the row link: its name holds the transaction number.
    cell: (info) => <span className="whitespace-nowrap tabular-nums">{info.getValue()}</span>,
  }),
  column.accessor('type', {
    header: 'Type',
    meta: { record: 'badge' },
    cell: (info) => <StatusBadge kind="transaction" status={info.getValue()} />,
  }),
  column.accessor((row) => accountsOf(row).primary, {
    id: 'accounts',
    header: 'Accounts',
    meta: { recordOrder: 1 },
    cell: ({ row }) => {
      const { primary, secondary } = accountsOf(row.original);
      return <StackedCell primary={primary} secondary={secondary} />;
    },
  }),
  column.accessor('amountMinor', {
    header: 'Amount',
    meta: { ...NUMERIC_COLUMN, recordOrder: 2 },
    cell: (info) => <MoneyCell minor={info.getValue()} />,
  }),
  column.accessor('createdAt', {
    header: 'Date and time',
    meta: { recordOrder: 3 },
    cell: (info) => <DateTimeCell iso={info.getValue()} />,
  }),
  column.accessor((row) => fullName(row.performedBy), {
    id: 'performedBy',
    header: 'Employee',
    meta: { priority: 2, recordOrder: 4 },
    cell: (info) => <TextCell value={info.getValue()} />,
  }),
]);
