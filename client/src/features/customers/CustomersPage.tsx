import { UserPlus, UserRound } from 'lucide-react';
import { useState } from 'react';
import { useNavigate } from 'react-router';
import { DataTable } from '@/components/data-table/DataTable';
import { defineSelectFilter } from '@/components/data-table/filter-bar';
import { FilterBar } from '@/components/data-table/FilterBar';
import { isoDate, type ListParamsConfig, oneOf } from '@/components/data-table/list-params';
import { useListSearchParams } from '@/components/data-table/use-list-search-params';
import { Button } from '@/components/ui/button';
import type { MenuItem } from '@/components/ui/dropdown-menu-items';
import { PageHeader } from '@/layouts/PageHeader';
import { ApiError } from '@/lib/api-error';
import { useCan } from '@/lib/permissions';
import { AddCustomerDialog } from './AddCustomerDialog';
import { customerActions, type CustomerDialog, dialogFor } from './customer-actions';
import { CustomerDialogs } from './CustomerDialogs';
import { customerPath, useCustomerList } from './customer-api';
import { customerColumns } from './customer-columns';
import {
  CUSTOMER_SORT_FIELDS,
  CUSTOMER_STATUSES,
  type CustomerListItem,
  type CustomerSortField,
  type CustomerStatus,
  fullName,
} from './customer-model';

interface CustomerFilters {
  status: CustomerStatus;
  from: string;
  to: string;
}

/**
 * Status, dates, sort, order, page, and page size live in the address. The search text
 * is personal data: it stays in component state, never in the address or history.
 */
const CUSTOMER_LIST: ListParamsConfig<CustomerSortField, CustomerFilters> = {
  sortFields: CUSTOMER_SORT_FIELDS,
  defaultSort: { field: 'createdAt', order: 'desc' },
  search: 'private',
  filters: { status: oneOf(CUSTOMER_STATUSES), from: isoDate, to: isoDate },
};

const STATUS_OPTIONS = [
  { value: 'active', label: 'Active' },
  { value: 'suspended', label: 'Suspended' },
  { value: 'inactive', label: 'Inactive' },
] as const;

type OpenDialog = { kind: 'add' } | CustomerDialog;

/** CUS-01 at /customers. */
export function CustomersPage() {
  const can = useCan();
  const navigate = useNavigate();
  const list = useListSearchParams(CUSTOMER_LIST);
  const { state } = list;
  const { filters } = state;
  // A range that arrived in the address with its ends reversed is not sent.
  const reversed =
    filters.from !== undefined && filters.to !== undefined && filters.from > filters.to;
  const query = useCustomerList({
    page: state.page,
    pageSize: state.pageSize,
    sort: state.sort.field,
    order: state.sort.order,
    search: state.search,
    status: filters.status,
    from: reversed ? undefined : filters.from,
    to: reversed ? undefined : filters.to,
  });
  const [dialog, setDialog] = useState<OpenDialog | null>(null);

  const rows = query.data?.data;
  const total = query.data?.pagination.totalItems;
  const updating = query.isPlaceholderData;
  const canAdd = can('customers.create');
  const error = query.isError ? query.error : null;

  const addButton = canAdd ? (
    <Button
      variant="primary"
      onClick={() => {
        setDialog({ kind: 'add' });
      }}
    >
      <UserPlus aria-hidden="true" />
      Add customer
    </Button>
  ) : null;

  const rowActions = (customer: CustomerListItem): MenuItem[] => [
    { id: 'view', label: 'View profile', icon: UserRound, to: customerPath(customer.id) },
    ...customerActions(customer).map((action): MenuItem => ({
      id: action.id,
      label: action.label,
      icon: action.icon,
      destructive: action.destructive,
      permissions: action.permissions,
      onSelect: () => {
        setDialog(dialogFor(customer, action.id));
      },
    })),
  ];

  return (
    <>
      <PageHeader
        title="Customers"
        subtitle="Find a customer and open the profile."
        actions={addButton}
      />
      <FilterBar
        updating={updating}
        search={{
          label: 'Search customers by number, name, national ID, email, or phone',
          placeholder: 'Search customers',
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
        ]}
        dateRange={{
          legend: 'Created between (Asia/Jerusalem)',
          value: { from: filters.from ?? '', to: filters.to ?? '' },
          onApply: ({ from, to }) => {
            list.update({ filters: { from: from || undefined, to: to || undefined } });
          },
        }}
        onClearAll={() => {
          list.clear();
        }}
      />
      <DataTable
        caption="Customers"
        columns={customerColumns}
        rows={rows}
        getRowId={(customer) => customer.id}
        getRowLink={(customer) => ({ to: customerPath(customer.id) })}
        rowActions={{
          label: (customer) => `Actions for ${fullName(customer)}, ${customer.customerNumber}`,
          items: rowActions,
        }}
        sorting={{
          fields: CUSTOMER_SORT_FIELDS,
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
          title: 'No customers yet',
          description: canAdd
            ? 'Add the first customer to start opening accounts.'
            : 'Customers appear here after an employee with permission adds them.',
          actions: addButton,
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

      {dialog?.kind === 'add' ? (
        <AddCustomerDialog
          onOpenChange={(open) => {
            if (!open) setDialog(null);
          }}
          onCreated={(customer) => {
            void navigate(customerPath(customer.id));
          }}
        />
      ) : (
        <CustomerDialogs
          dialog={dialog}
          onClose={() => {
            setDialog(null);
          }}
        />
      )}
    </>
  );
}
