import { Plus, Wallet } from 'lucide-react';
import { useState } from 'react';
import { useNavigate } from 'react-router';
import { DataTable } from '@/components/data-table/DataTable';
import { defineSelectFilter, type FilterChip } from '@/components/data-table/filter-bar';
import { FilterBar } from '@/components/data-table/FilterBar';
import { type ListParamsConfig, matching, oneOf } from '@/components/data-table/list-params';
import { useListSearchParams } from '@/components/data-table/use-list-search-params';
import { Button } from '@/components/ui/button';
import type { MenuItem } from '@/components/ui/dropdown-menu-items';
import { fullName, OBJECT_ID_PATTERN } from '@/features/customers/customer-model';
import { PageHeader } from '@/layouts/PageHeader';
import { ApiError } from '@/lib/api-error';
import { useCan } from '@/lib/permissions';
import { type AccountDialog, accountActions, OPEN_PERMISSIONS } from './account-actions';
import { accountPath, useAccountList } from './account-api';
import { accountColumns } from './account-columns';
import { AccountDialogs } from './AccountDialogs';
import {
  type Account,
  ACCOUNT_SORT_FIELDS,
  ACCOUNT_STATUSES,
  ACCOUNT_TYPES,
  type AccountSortField,
  type AccountStatus,
  type AccountType,
} from './account-model';
import { OpenAccountDialog } from './OpenAccountDialog';

interface AccountFilters {
  status: AccountStatus;
  accountType: AccountType;
  customerId: string;
}

/**
 * Search (account number), status, type, customer, sort, order, and page live in the
 * address (ACC-01). An account number is not personal data. There is no date filter:
 * API-16 has none (Q-02).
 */
const ACCOUNT_LIST: ListParamsConfig<AccountSortField, AccountFilters> = {
  sortFields: ACCOUNT_SORT_FIELDS,
  defaultSort: { field: 'createdAt', order: 'desc' },
  search: 'url',
  filters: {
    status: oneOf(ACCOUNT_STATUSES),
    accountType: oneOf(ACCOUNT_TYPES),
    customerId: matching(OBJECT_ID_PATTERN),
  },
};

const STATUS_OPTIONS = [
  { value: 'active', label: 'Active' },
  { value: 'frozen', label: 'Frozen' },
  { value: 'closed', label: 'Closed' },
] as const;

const TYPE_OPTIONS = [
  { value: 'current', label: 'Current' },
  { value: 'savings', label: 'Savings' },
] as const;

type OpenDialog = { kind: 'open' } | { kind: 'lifecycle'; dialog: AccountDialog };

/** ACC-01 at /accounts. */
export function AccountsPage() {
  const can = useCan();
  const navigate = useNavigate();
  const list = useListSearchParams(ACCOUNT_LIST);
  const { state } = list;
  const { filters } = state;
  const query = useAccountList({
    page: state.page,
    pageSize: state.pageSize,
    sort: state.sort.field,
    order: state.sort.order,
    search: state.search,
    status: filters.status,
    accountType: filters.accountType,
    customerId: filters.customerId,
  });
  const [dialog, setDialog] = useState<OpenDialog | null>(null);

  const rows = query.data?.data;
  const total = query.data?.pagination.totalItems;
  const updating = query.isPlaceholderData;
  const canOpen = can(...OPEN_PERMISSIONS);
  const error = query.isError ? query.error : null;
  // No account exists at all: the reference shows no filter bar (ACC-01 `empty`).
  const empty = total === 0 && !list.filtered;

  const openButton = canOpen ? (
    <Button
      variant="primary"
      onClick={() => {
        setDialog({ kind: 'open' });
      }}
    >
      <Plus aria-hidden="true" />
      Open account
    </Button>
  ) : null;

  // The customer filter arrives by a link. Its name is known only from the holder the
  // server embedded, that is, with customers.view; no other request is made for it.
  const holder = query.isPlaceholderData
    ? undefined
    : rows?.find((row) => row.customerId === filters.customerId)?.customer;
  const chips: FilterChip[] =
    filters.customerId === undefined
      ? []
      : [
          {
            id: 'customerId',
            label: holder
              ? `Customer: ${fullName(holder)} (${holder.customerNumber})`
              : 'Customer filter',
            onRemove: () => {
              list.update({ filters: { customerId: undefined } });
            },
          },
        ];

  const rowActions = (account: Account): MenuItem[] => [
    { id: 'view', label: 'View details', icon: Wallet, to: accountPath(account.id) },
    ...accountActions(account).map((action): MenuItem => ({
      id: action.id,
      label: action.label,
      icon: action.icon,
      destructive: action.destructive,
      permissions: action.permissions,
      onSelect: () => {
        setDialog({ kind: 'lifecycle', dialog: { account, action: action.id } });
      },
    })),
  ];

  return (
    <>
      <PageHeader
        title="Accounts"
        subtitle="Current and savings accounts in Israeli new shekel (ILS)."
        actions={openButton}
      />
      {empty ? null : (
        <FilterBar
          updating={updating}
          search={{
            label: 'Search by account number',
            placeholder: 'Account number',
            value: state.search,
            onSearch: (search) => {
              list.update({ search });
            },
          }}
          filters={[
            defineSelectFilter({
              id: 'status',
              label: 'Status',
              allLabel: 'All statuses',
              options: STATUS_OPTIONS,
              value: filters.status,
              onChange: (status) => {
                list.update({ filters: { status } });
              },
            }),
            defineSelectFilter({
              id: 'accountType',
              label: 'Type',
              allLabel: 'All types',
              options: TYPE_OPTIONS,
              value: filters.accountType,
              onChange: (accountType) => {
                list.update({ filters: { accountType } });
              },
            }),
          ]}
          chips={chips}
          onClearAll={() => {
            list.clear();
          }}
        />
      )}
      <DataTable
        caption="Accounts"
        columns={accountColumns}
        rows={rows}
        getRowId={(account) => account.id}
        getRowLink={(account) => ({ to: accountPath(account.id) })}
        rowActions={{
          label: (account) => `Actions for account ${account.accountNumber}`,
          items: rowActions,
        }}
        sorting={{
          fields: ACCOUNT_SORT_FIELDS,
          value: state.sort,
          onChange: (sort) => {
            list.update({ sort });
          },
        }}
        updating={updating}
        error={
          error
            ? {
                requestId: error instanceof ApiError ? error.requestId : undefined,
                retrying: query.isFetching,
                onRetry: () => void query.refetch(),
              }
            : undefined
        }
        empty={{
          title: 'No accounts yet',
          icon: Wallet,
          description: canOpen
            ? 'Open the first account for an active customer.'
            : 'Accounts appear here after an employee with permission opens them.',
          actions: openButton,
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

      {dialog?.kind === 'open' ? (
        <OpenAccountDialog
          onOpenChange={(open) => {
            if (!open) setDialog(null);
          }}
          onOpened={(account) => {
            void navigate(accountPath(account.id));
          }}
        />
      ) : (
        <AccountDialogs
          dialog={dialog?.kind === 'lifecycle' ? dialog.dialog : null}
          onChange={(next) => {
            setDialog(next ? { kind: 'lifecycle', dialog: next } : null);
          }}
        />
      )}
    </>
  );
}
