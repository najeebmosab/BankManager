import { ArrowDownToLine, ArrowLeftRight, ArrowUpFromLine, ReceiptText } from 'lucide-react';
import { useMemo, useState } from 'react';
import { useLocation, useNavigate, useParams } from 'react-router';
import { DataTable } from '@/components/data-table/DataTable';
import { defineSelectFilter, type FilterChip } from '@/components/data-table/filter-bar';
import { FilterBar } from '@/components/data-table/FilterBar';
import {
  isoDate,
  type ListParamsConfig,
  matching,
  oneOf,
} from '@/components/data-table/list-params';
import { useListSearchParams } from '@/components/data-table/use-list-search-params';
import { Button } from '@/components/ui/button';
import { OBJECT_ID_PATTERN } from '@/features/customers/customer-model';
import { PageHeader } from '@/layouts/PageHeader';
import { ApiError } from '@/lib/api-error';
import { useCan } from '@/lib/permissions';
import { FinancialDialog } from './FinancialDialog';
import {
  TRANSACTION_SORT_FIELDS,
  type TransactionSortField,
  TRANSACTIONS_PATH,
  transactionPath,
  useTransactionList,
} from './transaction-api';
import { transactionColumns } from './transaction-columns';
import { TransactionDetailsDialog } from './TransactionDetailsDialog';
import { startPermissions, TRANSACTION_TYPES, type TransactionType } from './transaction-model';

interface TransactionFilters {
  type: TransactionType;
  from: string;
  to: string;
  accountId: string;
  performedBy: string;
}

/**
 * Search (transaction number, not personal data), type, dates, account, employee, sort,
 * order, and page live in the address (TXN-01).
 */
const TRANSACTION_LIST: ListParamsConfig<TransactionSortField, TransactionFilters> = {
  sortFields: TRANSACTION_SORT_FIELDS,
  defaultSort: { field: 'createdAt', order: 'desc' },
  search: 'url',
  filters: {
    type: oneOf(TRANSACTION_TYPES),
    from: isoDate,
    to: isoDate,
    accountId: matching(OBJECT_ID_PATTERN),
    performedBy: matching(OBJECT_ID_PATTERN),
  },
};

const TYPE_OPTIONS = [
  { value: 'deposit', label: 'Deposit' },
  { value: 'withdrawal', label: 'Withdrawal' },
  { value: 'transfer', label: 'Transfer' },
] as const;

const ACTIONS = [
  { kind: 'deposit', label: 'Deposit', icon: ArrowDownToLine },
  { kind: 'withdrawal', label: 'Withdraw', icon: ArrowUpFromLine },
  { kind: 'transfer', label: 'Transfer', icon: ArrowLeftRight },
] as const;

/** Where TXN-02 returns to when it was opened from another page (ACC-03, CUS-04). */
export interface TransactionLinkState {
  returnTo: string;
}

function returnToOf(state: unknown): string | undefined {
  if (typeof state !== 'object' || state === null || !('returnTo' in state)) return undefined;
  const { returnTo } = state;
  // Only an in-application path; never an address from elsewhere.
  return typeof returnTo === 'string' && returnTo.startsWith('/') && !returnTo.startsWith('//')
    ? returnTo
    : undefined;
}

/** TXN-01 at /transactions; TXN-02 at /transactions/:id opens over it. */
export function TransactionsPage() {
  const can = useCan();
  const navigate = useNavigate();
  const location = useLocation();
  const { id } = useParams();
  const list = useListSearchParams(TRANSACTION_LIST);
  const { state } = list;
  const { filters } = state;
  const reversed =
    filters.from !== undefined && filters.to !== undefined && filters.from > filters.to;
  const query = useTransactionList({
    page: state.page,
    pageSize: state.pageSize,
    sort: state.sort.field,
    order: state.sort.order,
    search: state.search,
    type: filters.type,
    accountId: filters.accountId,
    performedBy: filters.performedBy,
    from: reversed ? undefined : filters.from,
    to: reversed ? undefined : filters.to,
  });
  const [operation, setOperation] = useState<TransactionType | null>(null);
  const canViewAccounts = can('accounts.view');
  const columns = useMemo(() => transactionColumns(canViewAccounts), [canViewAccounts]);

  const rows = query.data?.data;
  const total = query.data?.pagination.totalItems;
  const updating = query.isPlaceholderData;
  const error = query.isError ? query.error : null;
  const empty = total === 0 && !list.filtered;

  const actions = ACTIONS.filter((action) => can(...startPermissions(action.kind)));
  const actionButtons =
    actions.length > 0 ? (
      <>
        {actions.map((action) => (
          <Button
            key={action.kind}
            variant={action.kind === 'transfer' ? 'primary' : 'secondary'}
            onClick={() => {
              setOperation(action.kind);
            }}
          >
            <action.icon aria-hidden="true" />
            {action.label}
          </Button>
        ))}
      </>
    ) : null;

  // Filters that arrive by a link only; their names are not known here.
  const chips: FilterChip[] = [
    ...(filters.accountId === undefined
      ? []
      : [
          {
            id: 'accountId',
            label: 'Account filter',
            onRemove: () => {
              list.update({ filters: { accountId: undefined } });
            },
          },
        ]),
    ...(filters.performedBy === undefined
      ? []
      : [
          {
            id: 'performedBy',
            label: 'Employee filter',
            onRemove: () => {
              list.update({ filters: { performedBy: undefined } });
            },
          },
        ]),
  ];

  const closeDetails = () => {
    void navigate(returnToOf(location.state) ?? `${TRANSACTIONS_PATH}${location.search}`);
  };

  return (
    <>
      <PageHeader
        title="Transactions"
        subtitle="Deposits, withdrawals, and transfers. Records are permanent."
        actions={actionButtons}
      />
      {empty ? null : (
        <FilterBar
          updating={updating}
          search={{
            label: 'Search by transaction number',
            placeholder: 'Transaction number',
            value: state.search,
            onSearch: (search) => {
              list.update({ search });
            },
          }}
          filters={[
            defineSelectFilter({
              id: 'type',
              label: 'Type',
              allLabel: 'All types',
              options: TYPE_OPTIONS,
              value: filters.type,
              onChange: (type) => {
                list.update({ filters: { type } });
              },
            }),
          ]}
          dateRange={{
            value: { from: filters.from ?? '', to: filters.to ?? '' },
            onApply: ({ from, to }) => {
              list.update({ filters: { from: from || undefined, to: to || undefined } });
            },
          }}
          chips={chips}
          onClearAll={() => {
            list.clear();
          }}
        />
      )}
      <DataTable
        caption="Transactions"
        columns={columns}
        rows={rows}
        getRowId={(transaction) => transaction.id}
        getRowLink={(transaction) => ({
          to: `${transactionPath(transaction.id)}${location.search}`,
        })}
        sorting={{
          fields: TRANSACTION_SORT_FIELDS,
          value: state.sort,
          onChange: (sort) => {
            list.update({ sort });
          },
        }}
        updating={updating}
        error={
          error
            ? {
                title: 'Transactions could not be loaded',
                requestId: error instanceof ApiError ? error.requestId : undefined,
                retrying: query.isFetching,
                onRetry: () => void query.refetch(),
              }
            : undefined
        }
        empty={{
          title: 'No transactions yet',
          icon: ReceiptText,
          description:
            actions.length > 0
              ? 'Record the first deposit, withdrawal, or transfer.'
              : 'Transactions appear here after an employee with permission records them.',
          actions: actionButtons,
        }}
        noResults={list.filtered ? { onClear: list.clear } : undefined}
        pagination={
          total === undefined
            ? undefined
            : {
                page: state.page,
                pageSize: state.pageSize,
                total,
                onPageChange: (page) => {
                  list.update({ page });
                },
                onPageSizeChange: (pageSize) => {
                  list.update({ pageSize });
                },
              }
        }
      />
      {operation ? (
        <FinancialDialog
          key={operation}
          kind={operation}
          onOpenChange={(open) => {
            if (!open) setOperation(null);
          }}
        />
      ) : null}
      {id !== undefined ? (
        <TransactionDetailsDialog key={id} id={id} onClose={closeDetails} />
      ) : null}
    </>
  );
}
