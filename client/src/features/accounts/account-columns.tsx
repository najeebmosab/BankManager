import {
  DateCell,
  DateTimeCell,
  MoneyCell,
  StackedCell,
  TextCell,
} from '@/components/data-table/cells';
import {
  createDataTableColumns,
  NUMERIC_COLUMN,
} from '@/components/data-table/data-table-features';
import { StatusBadge } from '@/components/ui/status-badge';
import { fullName } from '@/features/customers/customer-model';
import { AccountReference } from './AccountReference';
import { type Account, ACCOUNT_TYPE_LABEL, signedAmount, type Transaction } from './account-model';

const column = createDataTableColumns<Account>();

const accountNumberColumn = column.accessor('accountNumber', {
  header: 'Account',
  // The first cell is the row link: its name holds the account number.
  cell: (info) => <span className="whitespace-nowrap tabular-nums">{info.getValue()}</span>,
});

const typeColumn = column.accessor('accountType', {
  header: 'Type',
  meta: { priority: 2, recordOrder: 3 },
  cell: (info) => <TextCell value={ACCOUNT_TYPE_LABEL[info.getValue()]} />,
});

const statusColumn = column.accessor('status', {
  header: 'Status',
  meta: { record: 'badge' },
  cell: (info) => <StatusBadge kind="account" status={info.getValue()} />,
});

const openedColumn = column.accessor('createdAt', {
  header: 'Opened',
  meta: { priority: 2, recordOrder: 4 },
  sortDescFirst: true,
  cell: (info) => <DateCell iso={info.getValue()} />,
});

const balanceColumn = column.accessor('balanceMinor', {
  header: 'Balance',
  meta: { ...NUMERIC_COLUMN, recordOrder: 1 },
  cell: (info) => <MoneyCell minor={info.getValue()} />,
});

/**
 * ACC-01: number, holder (only with `customers.view`: the server sends the summary only
 * then), type, status, opening date, and balance.
 */
export const accountColumns = column.columns([
  accountNumberColumn,
  column.accessor('customerId', {
    id: 'customer',
    header: 'Customer',
    meta: { recordOrder: 2, permissions: ['customers.view'] },
    cell: ({ row }) => {
      const holder = row.original.customer;
      return holder ? (
        <StackedCell primary={fullName(holder)} secondary={holder.customerNumber} />
      ) : (
        <TextCell value={undefined} />
      );
    },
  }),
  typeColumn,
  statusColumn,
  openedColumn,
  balanceColumn,
]);

/** CUS-03: the accounts of one customer; the holder is the page itself. */
export const customerAccountColumns = column.columns([
  accountNumberColumn,
  typeColumn,
  statusColumn,
  openedColumn,
  balanceColumn,
]);

const history = createDataTableColumns<Transaction>();

/**
 * ACC-03. The amount is signed from this account's side (D-04); the direction is also
 * readable from the From and To columns. Rows do not open TXN-02 before Stage 08 (D7-09).
 */
export function historyColumns(accountId: string) {
  return history.columns([
    history.accessor('transactionNumber', {
      header: 'Number',
      cell: (info) => <span className="whitespace-nowrap tabular-nums">{info.getValue()}</span>,
    }),
    history.accessor('type', {
      header: 'Type',
      meta: { record: 'badge' },
      cell: (info) => <StatusBadge kind="transaction" status={info.getValue()} />,
    }),
    history.accessor((row) => row.source?.accountNumber ?? '', {
      id: 'source',
      header: 'From',
      meta: { priority: 2, recordOrder: 3 },
      cell: ({ row }) => <AccountReference reference={row.original.source} accountId={accountId} />,
    }),
    history.accessor((row) => row.destination?.accountNumber ?? '', {
      id: 'destination',
      header: 'To',
      meta: { priority: 2, recordOrder: 4 },
      cell: ({ row }) => (
        <AccountReference reference={row.original.destination} accountId={accountId} />
      ),
    }),
    history.accessor((row) => fullName(row.performedBy), {
      id: 'performedBy',
      header: 'Employee',
      meta: { priority: 3, recordOrder: 5 },
      cell: (info) => <TextCell value={info.getValue()} />,
    }),
    history.accessor('createdAt', {
      header: 'Date',
      meta: { recordOrder: 2 },
      sortDescFirst: true,
      cell: (info) => <DateTimeCell iso={info.getValue()} />,
    }),
    history.accessor('amountMinor', {
      header: 'Amount',
      meta: { ...NUMERIC_COLUMN, recordOrder: 1 },
      cell: ({ row }) => {
        const amount = signedAmount(row.original, accountId);
        return <MoneyCell minor={amount} signed tone={amount > 0 ? 'positive' : 'default'} />;
      },
    }),
  ]);
}
