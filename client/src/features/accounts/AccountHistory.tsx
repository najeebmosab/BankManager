import { ReceiptText } from 'lucide-react';
import { useMemo } from 'react';
import { useLocation } from 'react-router';
import { Money } from '@/components/data-display/Money';
import { SubjectSummary } from '@/components/data-display/SubjectSummary';
import { DataTable } from '@/components/data-table/DataTable';
import { defineSelectFilter } from '@/components/data-table/filter-bar';
import { FilterBar } from '@/components/data-table/FilterBar';
import { isoDate, type ListParamsConfig, oneOf } from '@/components/data-table/list-params';
import { useListSearchParams } from '@/components/data-table/use-list-search-params';
import { transactionPath } from '@/features/transactions/transaction-api';
import { ApiError } from '@/lib/api-error';
import { useAccountHistory } from './account-api';
import { historyColumns } from './account-columns';
import {
  type Account,
  ACCOUNT_TYPE_LABEL,
  HISTORY_SORT_FIELDS,
  type HistorySortField,
  TRANSACTION_TYPES,
  type TransactionType,
} from './account-model';

interface HistoryFilters {
  type: TransactionType;
  from: string;
  to: string;
}

/** Type, dates, sort, order, and page live in the address beside `section` (ACC-03). */
const HISTORY_LIST: ListParamsConfig<HistorySortField, HistoryFilters> = {
  sortFields: HISTORY_SORT_FIELDS,
  defaultSort: { field: 'createdAt', order: 'desc' },
  // API-22 accepts no search (D7-12); nothing is read from or written to `search`.
  search: 'private',
  filters: { type: oneOf(TRANSACTION_TYPES), from: isoDate, to: isoDate },
};

const TYPE_OPTIONS = [
  { value: 'deposit', label: 'Deposit' },
  { value: 'withdrawal', label: 'Withdrawal' },
  { value: 'transfer', label: 'Transfer' },
] as const;

/**
 * ACC-03: the money movements of one account, read only (API-22). Mounted only for an
 * actor holding `transactions.view`. A row opens TXN-02, which returns here (D7-09).
 */
export function AccountHistory({ account }: { account: Account }) {
  const location = useLocation();
  const list = useListSearchParams(HISTORY_LIST);
  const { state } = list;
  const { filters } = state;
  // A range that arrived in the address with its ends reversed is not sent.
  const reversed =
    filters.from !== undefined && filters.to !== undefined && filters.from > filters.to;
  const query = useAccountHistory(account.id, {
    page: state.page,
    pageSize: state.pageSize,
    sort: state.sort.field,
    order: state.sort.order,
    type: filters.type,
    from: reversed ? undefined : filters.from,
    to: reversed ? undefined : filters.to,
  });
  const columns = useMemo(() => historyColumns(account.id), [account.id]);

  const rows = query.data?.data;
  const total = query.data?.pagination.totalItems;
  const updating = query.isPlaceholderData;
  const error = query.isError ? query.error : null;
  const empty = total === 0 && !list.filtered;

  return (
    <>
      <SubjectSummary
        title="Current balance"
        meta={`${ACCOUNT_TYPE_LABEL[account.accountType]} account`}
        status={<Money minor={account.balanceMinor} strong />}
      />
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
        caption={`Transactions of account ${account.accountNumber}`}
        columns={columns}
        rows={rows}
        getRowId={(transaction) => transaction.id}
        getRowLink={(transaction) => ({
          to: transactionPath(transaction.id),
          state: { returnTo: `${location.pathname}${location.search}` },
        })}
        sorting={{
          fields: HISTORY_SORT_FIELDS,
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
          description: 'No money has moved on this account.',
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
