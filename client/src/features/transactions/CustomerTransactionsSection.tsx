import { ReceiptText } from 'lucide-react';
import { useMemo } from 'react';
import { useLocation } from 'react-router';
import { DataTable } from '@/components/data-table/DataTable';
import { defineSelectFilter } from '@/components/data-table/filter-bar';
import { FilterBar } from '@/components/data-table/FilterBar';
import { isoDate, type ListParamsConfig, oneOf } from '@/components/data-table/list-params';
import { useListSearchParams } from '@/components/data-table/use-list-search-params';
import { ApiError } from '@/lib/api-error';
import { useCan } from '@/lib/permissions';
import {
  TRANSACTION_SORT_FIELDS,
  type TransactionSortField,
  transactionPath,
  useCustomerTransactions,
} from './transaction-api';
import { transactionColumns } from './transaction-columns';
import { TRANSACTION_TYPES, type TransactionType } from './transaction-model';

interface Filters {
  type: TransactionType;
  from: string;
  to: string;
}

/** Type, dates, sort, order, and page live in the address beside `section` (CUS-04). */
const CUSTOMER_TRANSACTIONS: ListParamsConfig<TransactionSortField, Filters> = {
  sortFields: TRANSACTION_SORT_FIELDS,
  defaultSort: { field: 'createdAt', order: 'desc' },
  // API-15 accepts no search.
  search: 'private',
  filters: { type: oneOf(TRANSACTION_TYPES), from: isoDate, to: isoDate },
};

const TYPE_OPTIONS = [
  { value: 'deposit', label: 'Deposit' },
  { value: 'withdrawal', label: 'Withdrawal' },
  { value: 'transfer', label: 'Transfer' },
] as const;

/**
 * CUS-04: every movement that touched an account of this customer (API-15). Mounted
 * only with `customers.view` and `transactions.view`. A row opens TXN-02, which returns
 * here; account numbers link to ACC-02 only with `accounts.view`.
 */
export function CustomerTransactionsSection({ customerId }: { customerId: string }) {
  const can = useCan();
  const location = useLocation();
  const list = useListSearchParams(CUSTOMER_TRANSACTIONS);
  const { state } = list;
  const { filters } = state;
  const reversed =
    filters.from !== undefined && filters.to !== undefined && filters.from > filters.to;
  const query = useCustomerTransactions(customerId, {
    page: state.page,
    pageSize: state.pageSize,
    sort: state.sort.field,
    order: state.sort.order,
    type: filters.type,
    from: reversed ? undefined : filters.from,
    to: reversed ? undefined : filters.to,
  });
  const canViewAccounts = can('accounts.view');
  const columns = useMemo(() => transactionColumns(canViewAccounts), [canViewAccounts]);

  const rows = query.data?.data;
  const total = query.data?.pagination.totalItems;
  const updating = query.isPlaceholderData;
  const error = query.isError ? query.error : null;
  const empty = total === 0 && !list.filtered;

  return (
    <>
      {empty ? null : (
        <FilterBar
          updating={updating}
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
          onClearAll={() => {
            list.clear();
          }}
        />
      )}
      <DataTable
        caption="Transactions of this customer"
        columns={columns}
        rows={rows}
        getRowId={(transaction) => transaction.id}
        getRowLink={(transaction) => ({
          to: transactionPath(transaction.id),
          state: { returnTo: `${location.pathname}${location.search}` },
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
          description: 'No money has moved on an account of this customer.',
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
    </>
  );
}
