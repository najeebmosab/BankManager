import { Plus, Wallet } from 'lucide-react';
import { useState } from 'react';
import { useNavigate } from 'react-router';
import { DataTable } from '@/components/data-table/DataTable';
import { defineSelectFilter } from '@/components/data-table/filter-bar';
import { FilterBar } from '@/components/data-table/FilterBar';
import { type ListParamsConfig, oneOf } from '@/components/data-table/list-params';
import { useListSearchParams } from '@/components/data-table/use-list-search-params';
import { Button } from '@/components/ui/button';
import type { CustomerDetail } from '@/features/customers/customer-model';
import { fullName, STATUS_LABEL } from '@/features/customers/customer-model';
import { ApiError } from '@/lib/api-error';
import { useCan } from '@/lib/permissions';
import { OPEN_PERMISSIONS } from './account-actions';
import { accountPath, useCustomerAccounts } from './account-api';
import { customerAccountColumns } from './account-columns';
import {
  ACCOUNT_STATUSES,
  type AccountStatus,
  CUSTOMER_ACCOUNT_SORT_FIELDS,
  type CustomerAccountSortField,
} from './account-model';
import { OpenAccountDialog } from './OpenAccountDialog';

/** Status, sort (createdAt only), and page live in the address beside `section` (CUS-03). */
const CUSTOMER_ACCOUNTS: ListParamsConfig<CustomerAccountSortField, { status: AccountStatus }> = {
  sortFields: CUSTOMER_ACCOUNT_SORT_FIELDS,
  defaultSort: { field: 'createdAt', order: 'desc' },
  // API-14 accepts no search (D7-12).
  search: 'private',
  filters: { status: oneOf(ACCOUNT_STATUSES) },
};

const STATUS_OPTIONS = [
  { value: 'active', label: 'Active' },
  { value: 'frozen', label: 'Frozen' },
  { value: 'closed', label: 'Closed' },
] as const;

/**
 * CUS-03: the Accounts section of the customer profile (API-14). Mounted only for an
 * actor holding `accounts.view` (the profile already needs `customers.view`).
 */
export function CustomerAccountsSection({ customer }: { customer: CustomerDetail }) {
  const can = useCan();
  const navigate = useNavigate();
  const list = useListSearchParams(CUSTOMER_ACCOUNTS);
  const { state } = list;
  const query = useCustomerAccounts(customer.id, {
    page: state.page,
    pageSize: state.pageSize,
    sort: state.sort.field,
    order: state.sort.order,
    status: state.filters.status,
  });
  const [opening, setOpening] = useState(false);

  const rows = query.data?.data;
  const total = query.data?.pagination.totalItems;
  const updating = query.isPlaceholderData;
  const error = query.isError ? query.error : null;
  const empty = total === 0 && !list.filtered;
  const canOpen = can(...OPEN_PERMISSIONS);
  const active = customer.status === 'active';

  const openButton =
    canOpen && active ? (
      <Button
        variant="primary"
        onClick={() => {
          setOpening(true);
        }}
      >
        <Plus aria-hidden="true" />
        Open account
      </Button>
    ) : null;
  // Never offered for a suspended or inactive customer; the reason is text (CUS-03).
  const reason =
    canOpen && !active ? (
      <p className="text-fg-muted">
        An account can be opened only for an active customer. This customer is{' '}
        {STATUS_LABEL[customer.status].toLowerCase()}.
      </p>
    ) : null;

  return (
    <>
      {/* With no account at all the action sits in the empty state, as in the reference. */}
      {(openButton && !empty) || reason ? (
        <div className="flex flex-wrap items-center gap-3">
          {empty ? null : openButton}
          {reason}
        </div>
      ) : null}
      {empty ? null : (
        <FilterBar
          updating={updating}
          filters={[
            defineSelectFilter({
              id: 'status',
              label: 'Status',
              allLabel: 'All statuses',
              options: STATUS_OPTIONS,
              value: state.filters.status,
              onChange: (status) => {
                list.update({ filters: { status } });
              },
            }),
          ]}
          onClearAll={() => {
            list.clear();
          }}
        />
      )}
      <DataTable
        caption={`Accounts of ${fullName(customer)}`}
        columns={customerAccountColumns}
        rows={rows}
        getRowId={(account) => account.id}
        getRowLink={(account) => ({ to: accountPath(account.id) })}
        sorting={{
          fields: CUSTOMER_ACCOUNT_SORT_FIELDS,
          value: state.sort,
          onChange: (sort) => {
            list.update({ sort });
          },
        }}
        updating={updating}
        error={
          error
            ? {
                title: 'Accounts could not be loaded',
                requestId: error instanceof ApiError ? error.requestId : undefined,
                retrying: query.isFetching,
                onRetry: () => void query.refetch(),
              }
            : undefined
        }
        empty={{
          title: 'No accounts yet',
          icon: Wallet,
          description: 'No account has been opened for this customer.',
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
      {opening ? (
        <OpenAccountDialog
          customer={customer}
          onOpenChange={setOpening}
          onOpened={(account) => {
            void navigate(accountPath(account.id));
          }}
        />
      ) : null}
    </>
  );
}
