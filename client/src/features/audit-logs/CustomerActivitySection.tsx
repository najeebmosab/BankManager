import { History } from 'lucide-react';
import { useLocation, useNavigate } from 'react-router';
import { DataTable } from '@/components/data-table/DataTable';
import { defineSelectFilter } from '@/components/data-table/filter-bar';
import { FilterBar } from '@/components/data-table/FilterBar';
import { isoDate, type ListParamsConfig, oneOf } from '@/components/data-table/list-params';
import { useListSearchParams } from '@/components/data-table/use-list-search-params';
import { ApiError } from '@/lib/api-error';
import { customerActivityColumns } from './audit-columns';
import { AUDIT_SORT_FIELDS, type AuditSortField, useAuditList } from './audit-api';
import { ACTION_LABEL, AUDIT_ACTIONS } from './audit-model';
import { AuditEntryDialog } from './AuditEntryDialog';

interface Filters {
  action: (typeof AUDIT_ACTIONS)[number];
  from: string;
  to: string;
}

/** Action, dates, order, and page live in the address beside `section` (CUS-05). */
const CUSTOMER_ACTIVITY: ListParamsConfig<AuditSortField, Filters> = {
  sortFields: AUDIT_SORT_FIELDS,
  defaultSort: { field: 'createdAt', order: 'desc' },
  // API-47 offers no search.
  search: 'private',
  filters: { action: oneOf(AUDIT_ACTIONS), from: isoDate, to: isoDate },
};

/** Only the actions that concern a customer record (BR-AUD-02, OI-16). */
const CUSTOMER_ACTIONS = AUDIT_ACTIONS.filter((action) => action.startsWith('customer.'));
const ACTION_OPTIONS = CUSTOMER_ACTIONS.map((value) => ({ value, label: ACTION_LABEL[value] }));

function entryIdOf(state: unknown): string | undefined {
  if (typeof state !== 'object' || state === null || !('auditEntryId' in state)) return undefined;
  const { auditEntryId } = state as { auditEntryId?: unknown };
  return typeof auditEntryId === 'string' ? auditEntryId : undefined;
}

/**
 * CUS-05: who changed this customer record and when (API-47 with `entityType=Customer`
 * and the customer's ID; BR-AUD-05, OI-16). Mounted only with `auditLogs.view`; customer
 * responses never embed activity. Personal values are never recorded, so none appear.
 */
export function CustomerActivitySection({ customerId }: { customerId: string }) {
  const location = useLocation();
  const navigate = useNavigate();
  const list = useListSearchParams(CUSTOMER_ACTIVITY);
  const { state } = list;
  const { filters } = state;
  const reversed =
    filters.from !== undefined && filters.to !== undefined && filters.from > filters.to;
  const query = useAuditList({
    page: state.page,
    pageSize: state.pageSize,
    order: state.sort.order,
    entityType: 'Customer',
    entityId: customerId,
    action: filters.action,
    from: reversed ? undefined : filters.from,
    to: reversed ? undefined : filters.to,
  });
  const rows = query.data?.data;
  const total = query.data?.pagination.totalItems;
  const updating = query.isPlaceholderData;
  const error = query.isError ? query.error : null;
  const empty = total === 0 && !list.filtered;
  const selected = rows?.find((entry) => entry.id === entryIdOf(location.state));

  return (
    <>
      <p className="text-sm text-fg-muted">
        Changes to this customer record. Personal data is never recorded, only that it changed.
      </p>
      {empty ? null : (
        <FilterBar
          updating={updating}
          filters={[
            defineSelectFilter({
              id: 'action',
              label: 'Action',
              allLabel: 'All actions',
              options: ACTION_OPTIONS,
              value: filters.action,
              onChange: (action) => {
                list.update({ filters: { action } });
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
        caption="Activity of this customer"
        columns={customerActivityColumns}
        rows={rows}
        getRowId={(entry) => entry.id}
        getRowLink={(entry) => ({
          to: { search: location.search },
          state: { auditEntryId: entry.id },
        })}
        sorting={{
          fields: AUDIT_SORT_FIELDS,
          value: state.sort,
          onChange: (sort) => {
            list.update({ sort });
          },
        }}
        updating={updating}
        error={
          error
            ? {
                title: 'Activity could not be loaded',
                requestId: error instanceof ApiError ? error.requestId : undefined,
                retrying: query.isFetching,
                onRetry: () => void query.refetch(),
              }
            : undefined
        }
        empty={{
          title: 'No recorded activity',
          icon: History,
          description: 'This customer has no recorded activity.',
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
      {selected ? (
        <AuditEntryDialog
          key={selected.id}
          entry={selected}
          // The employee filter belongs to the audit log page, not to this section.
          onShowEmployee={(employeeId) => {
            void navigate(`/audit-logs?employeeId=${employeeId}`);
          }}
          onClose={() => {
            void navigate(
              { search: location.search },
              { replace: true, state: null, preventScrollReset: true },
            );
          }}
        />
      ) : null}
    </>
  );
}
