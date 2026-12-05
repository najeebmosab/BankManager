import { Briefcase } from 'lucide-react';
import { TextCell } from '@/components/data-table/cells';
import {
  createDataTableColumns,
  NUMERIC_COLUMN,
} from '@/components/data-table/data-table-features';
import { DataTable } from '@/components/data-table/DataTable';
import { isoDate, type ListParamsConfig } from '@/components/data-table/list-params';
import { useListSearchParams } from '@/components/data-table/use-list-search-params';
import { UpdatingStatus } from '@/components/data-table/UpdatingStatus';
import { Money } from '@/components/data-display/Money';
import { fullName } from '@/features/customers/customer-model';
import type { Activity } from '@/features/dashboard/dashboard-model';
import { countOf } from '@/features/dashboard/dashboard-text';
import { useEmployeeReport } from './report-api';
import {
  EMPLOYEE_REPORT_SORT_FIELDS,
  type EmployeeReportSortField,
  type ReportRange,
} from './report-keys';
import type { EmployeeActivity } from './report-model';
import { periodText } from './report-text';
import { ReportError, ReportSection } from './ReportParts';

/**
 * Sort, order, page, and page size live in the address beside the range (RPT-04). The
 * range is read by the page (`report-range.ts`); it is declared here only so that a
 * list change keeps it.
 */
const EMPLOYEE_REPORT: ListParamsConfig<EmployeeReportSortField, ReportRange> = {
  sortFields: EMPLOYEE_REPORT_SORT_FIELDS,
  defaultSort: { field: 'lastName', order: 'asc' },
  // API-46 accepts no search.
  search: 'private',
  filters: { from: isoDate, to: isoDate },
};

function ActivityCell({ activity }: { activity: Activity }) {
  return (
    <span className="inline-flex flex-col items-end">
      <Money minor={activity.amountMinor} />
      <span className="text-xs text-fg-muted group-hover/row:text-fg-on-soft">
        {countOf(activity.count, 'transaction')}
      </span>
    </span>
  );
}

const column = createDataTableColumns<EmployeeActivity>();

/** Only the minimal employee reference is shown (OI-06): name and number. */
const EMPLOYEE_COLUMNS = column.columns([
  column.accessor((row) => fullName(row.employee), {
    id: 'lastName',
    header: 'Employee',
    meta: { sortLabel: 'Last name' },
    cell: (info) => <TextCell value={info.getValue()} />,
  }),
  column.accessor((row) => row.employee.employeeNumber, {
    id: 'employeeNumber',
    header: 'Number',
    meta: { sortLabel: 'Employee number' },
    cell: (info) => <span className="whitespace-nowrap tabular-nums">{info.getValue()}</span>,
  }),
  column.accessor((row) => row.deposits.amountMinor, {
    id: 'deposits',
    header: 'Deposits',
    meta: NUMERIC_COLUMN,
    cell: ({ row }) => <ActivityCell activity={row.original.deposits} />,
  }),
  column.accessor((row) => row.withdrawals.amountMinor, {
    id: 'withdrawals',
    header: 'Withdrawals',
    meta: NUMERIC_COLUMN,
    cell: ({ row }) => <ActivityCell activity={row.original.withdrawals} />,
  }),
  column.accessor((row) => row.transfers.amountMinor, {
    id: 'transfers',
    header: 'Transfers',
    meta: NUMERIC_COLUMN,
    cell: ({ row }) => <ActivityCell activity={row.original.transfers} />,
  }),
]);

/**
 * RPT-04 (API-46): transactions per performing employee in the period, paginated and
 * sorted by the server. `reports.view` alone is enough (OI-06).
 */
export function EmployeeReportView({ range }: { range: ReportRange }) {
  const list = useListSearchParams(EMPLOYEE_REPORT);
  const { state } = list;
  const query = useEmployeeReport({
    ...range,
    page: state.page,
    pageSize: state.pageSize,
    sort: state.sort.field,
    order: state.sort.order,
  });
  const updating = query.isPlaceholderData;
  const total = query.data?.pagination.totalItems;

  if (query.isError) {
    return (
      <ReportError
        error={query.error}
        retrying={query.isFetching}
        onRetry={() => void query.refetch()}
      />
    );
  }

  return (
    <ReportSection
      title="Transactions performed in the period"
      caption={`${periodText(range)}. Employees with at least one transaction.`}
    >
      <UpdatingStatus active={updating} />
      <DataTable
        caption="Employee activity"
        columns={EMPLOYEE_COLUMNS}
        rows={query.data?.data}
        getRowId={(row) => row.employee.id}
        sorting={{
          fields: EMPLOYEE_REPORT_SORT_FIELDS,
          value: state.sort,
          onChange: (sort) => {
            list.update({ sort });
          },
        }}
        updating={updating}
        empty={{
          title: 'No employee activity in this period',
          icon: Briefcase,
          description:
            'Only employees with at least one transaction are listed. Choose another date range.',
        }}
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
    </ReportSection>
  );
}
