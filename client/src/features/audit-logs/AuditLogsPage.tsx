import { ScrollText } from 'lucide-react';
import { useLocation, useNavigate } from 'react-router';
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
import { useEmployeeList } from '@/features/employees/employee-api';
import { OBJECT_ID_PATTERN } from '@/features/customers/customer-model';
import { PageHeader } from '@/layouts/PageHeader';
import { ApiError } from '@/lib/api-error';
import { useCan } from '@/lib/permissions';
import { auditColumns } from './audit-columns';
import { AUDIT_SORT_FIELDS, type AuditSortField, useAuditList } from './audit-api';
import {
  ACTION_LABEL,
  AUDIT_ACTIONS,
  AUDIT_ENTITY_TYPES,
  type AuditLogEntry,
  ENTITY_LABEL,
} from './audit-model';
import { AuditEntryDialog } from './AuditEntryDialog';

interface AuditFilters {
  entityType: (typeof AUDIT_ENTITY_TYPES)[number];
  entityId: string;
  action: (typeof AUDIT_ACTIONS)[number];
  employeeId: string;
  from: string;
  to: string;
}

/** Filters, sort, and page live in the address (AUD-01). Sorting is by time only. */
const AUDIT_LIST: ListParamsConfig<AuditSortField, AuditFilters> = {
  sortFields: AUDIT_SORT_FIELDS,
  defaultSort: { field: 'createdAt', order: 'desc' },
  search: 'url',
  filters: {
    entityType: oneOf(AUDIT_ENTITY_TYPES),
    entityId: matching(OBJECT_ID_PATTERN),
    action: oneOf(AUDIT_ACTIONS),
    employeeId: matching(OBJECT_ID_PATTERN),
    from: isoDate,
    to: isoDate,
  },
};

const ACTION_OPTIONS = AUDIT_ACTIONS.map((value) => ({ value, label: ACTION_LABEL[value] }));
const ENTITY_OPTIONS = AUDIT_ENTITY_TYPES.map((value) => ({ value, label: ENTITY_LABEL[value] }));

interface EntryState {
  auditEntryId: string;
}

function entryIdOf(state: unknown): string | undefined {
  if (typeof state !== 'object' || state === null || !('auditEntryId' in state)) return undefined;
  const { auditEntryId } = state as Partial<EntryState>;
  return typeof auditEntryId === 'string' ? auditEntryId : undefined;
}

/** AUD-01 at /audit-logs; AUD-02 opens over it from the loaded rows. */
export function AuditLogsPage() {
  const can = useCan();
  const location = useLocation();
  const navigate = useNavigate();
  const list = useListSearchParams(AUDIT_LIST);
  const { state } = list;
  const { filters } = state;
  const reversed =
    filters.from !== undefined && filters.to !== undefined && filters.from > filters.to;
  const query = useAuditList({
    page: state.page,
    pageSize: state.pageSize,
    order: state.sort.order,
    entityType: filters.entityType,
    entityId: filters.entityId,
    action: filters.action,
    employeeId: filters.employeeId,
    from: reversed ? undefined : filters.from,
    to: reversed ? undefined : filters.to,
  });
  // The employee select exists only with employees.view (first 100); otherwise no
  // employee request is sent (AUD-01).
  const canViewEmployees = can('employees.view');
  const employees = useEmployeeList(
    { page: 1, pageSize: 100, sort: 'lastName', order: 'asc', search: '' },
    { enabled: canViewEmployees },
  );
  const employeeOptions = canViewEmployees
    ? (employees.data?.data ?? []).map((employee) => ({
        value: employee.id,
        label: `${employee.firstName} ${employee.lastName} (${employee.employeeNumber})`,
      }))
    : [];

  const rows = query.data?.data;
  const total = query.data?.pagination.totalItems;
  const updating = query.isPlaceholderData;
  const error = query.isError ? query.error : null;
  const selectedId = entryIdOf(location.state);
  const selected: AuditLogEntry | undefined = rows?.find((entry) => entry.id === selectedId);

  const closeEntry = () => {
    void navigate(
      { search: location.search },
      { replace: true, state: null, preventScrollReset: true },
    );
  };

  const nameOfEmployee =
    rows?.find((entry) => entry.employee?.id === filters.employeeId)?.employee ?? undefined;
  const chips: FilterChip[] =
    !canViewEmployees && filters.employeeId !== undefined
      ? [
          {
            id: 'employeeId',
            label: nameOfEmployee
              ? `Employee: ${nameOfEmployee.firstName} ${nameOfEmployee.lastName}`
              : 'Employee filter',
            onRemove: () => {
              list.update({ filters: { employeeId: undefined } });
            },
          },
        ]
      : [];
  if (filters.entityId !== undefined) {
    chips.push({
      id: 'entityId',
      label: 'Record filter',
      onRemove: () => {
        list.update({ filters: { entityId: undefined } });
      },
    });
  }

  return (
    <>
      <PageHeader
        title="Audit Logs"
        subtitle="Who did what, to which record, and when. Entries are permanent and read only."
      />
      <FilterBar
        updating={updating}
        label="Audit log filters"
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
          defineSelectFilter({
            id: 'entityType',
            label: 'Record type',
            allLabel: 'All record types',
            options: ENTITY_OPTIONS,
            value: filters.entityType,
            onChange: (entityType) => {
              // A record ID means nothing without its type.
              list.update({ filters: { entityType, entityId: undefined } });
            },
          }),
          ...(canViewEmployees
            ? [
                defineSelectFilter({
                  id: 'employeeId',
                  label: 'Employee',
                  allLabel: 'All employees',
                  options: employeeOptions,
                  value: filters.employeeId,
                  onChange: (employeeId) => {
                    list.update({ filters: { employeeId } });
                  },
                }),
              ]
            : []),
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
      <DataTable
        caption="Audit log"
        columns={auditColumns}
        rows={rows}
        getRowId={(entry) => entry.id}
        getRowLink={(entry) => ({
          to: { search: location.search },
          state: { auditEntryId: entry.id } satisfies EntryState,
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
                title: 'Audit entries could not be loaded',
                requestId: error instanceof ApiError ? error.requestId : undefined,
                retrying: query.isFetching,
                onRetry: () => void query.refetch(),
              }
            : undefined
        }
        empty={{
          title: 'No audit entries yet',
          icon: ScrollText,
          description: 'Entries appear here as employees use the application.',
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
          onClose={closeEntry}
          onShowEmployee={(employeeId) => {
            void navigate(
              {
                search: new URLSearchParams({
                  ...Object.fromEntries(new URLSearchParams(location.search)),
                  employeeId,
                  page: '1',
                }).toString(),
              },
              { replace: true, state: null },
            );
          }}
        />
      ) : null}
    </>
  );
}
