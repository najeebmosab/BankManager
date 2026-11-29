import { useState } from 'react';
import {
  ClippedCell,
  CountCell,
  DateTimeCell,
  MoneyCell,
  TextCell,
} from '@/components/data-table/cells';
import { DataTable, type DataTableProps } from '@/components/data-table/DataTable';
import {
  createDataTableColumns,
  type DataTableSort,
  NUMERIC_COLUMN,
} from '@/components/data-table/data-table-features';
import { FilterBar } from '@/components/data-table/FilterBar';
import type { PageSize } from '@/components/data-table/page-size';
import { Pagination } from '@/components/data-table/Pagination';
import { UpdatingStatus } from '@/components/data-table/UpdatingStatus';
import type { DateRangeValue } from '@/components/forms/date-range';
import { LiveRegion } from '@/components/ui/live-region';
import { Demo } from '@/showcase/Demo';

interface SampleEntry {
  id: string;
  reference: string;
  action: string;
  description: string | null;
  employee: string;
  count: number | null;
  amountMinor: number | null;
  at: string | null;
}

const ENTRIES: readonly SampleEntry[] = [
  {
    id: 'entry-1',
    reference: 'REF-SAMPLE-0000000000000001-WITH-A-LONG-TAIL',
    action: 'Sample action',
    description:
      'A deliberately long synthetic description that cannot fit on one line of a table cell and is therefore clipped, with the full text kept in the title.',
    employee: 'Sample Employee With A Very Long Name-Of-Several-Parts',
    count: 1_234_567,
    amountMinor: 1_000_000_000,
    at: '2026-11-27T12:05:00Z',
  },
  {
    id: 'entry-2',
    reference: 'REF-SAMPLE-0000000000000002',
    action: 'Another sample action',
    description: null,
    employee: 'Sample Employee',
    count: null,
    amountMinor: null,
    at: null,
  },
];

const column = createDataTableColumns<SampleEntry>();
const columns = column.columns([
  column.accessor('action', { header: 'Action' }),
  column.accessor('at', {
    header: 'Time',
    cell: (info) => <DateTimeCell iso={info.getValue()} />,
  }),
  column.accessor('reference', { header: 'Reference', meta: { priority: 2, wide: true } }),
  column.accessor('employee', {
    header: 'Employee',
    cell: (info) => <TextCell value={info.getValue()} />,
  }),
  column.accessor('description', {
    header: 'Description',
    meta: { priority: 3, wide: true },
    cell: (info) => <ClippedCell value={info.getValue()} />,
  }),
  column.accessor('count', {
    header: 'Count',
    meta: { ...NUMERIC_COLUMN, priority: 3 },
    cell: (info) => <CountCell value={info.getValue()} />,
  }),
  column.accessor('amountMinor', {
    header: 'Amount',
    meta: { ...NUMERIC_COLUMN, record: 'value' },
    cell: (info) => <MoneyCell minor={info.getValue()} />,
  }),
]);

type StateProps = Pick<
  DataTableProps<SampleEntry, never>,
  'rows' | 'updating' | 'error' | 'noResults' | 'pagination'
> & { caption: string; onMessage: (message: string) => void };

function Example({ caption, onMessage, ...props }: StateProps) {
  return (
    <DataTable
      caption={caption}
      columns={columns}
      getRowId={(entry) => entry.id}
      skeletonRows={3}
      empty={{
        title: 'No entries yet',
        description: 'Entries appear here after the first action.',
      }}
      {...props}
      {...(props.error
        ? {
            error: {
              ...props.error,
              onRetry: () => {
                onMessage('Retry requested (simulated)');
              },
            },
          }
        : {})}
    />
  );
}

const SORT_FIELDS = ['action', 'amountMinor'] as const;
type SortField = (typeof SORT_FIELDS)[number];

/** Under 40rem the headers are gone, so the table offers its sort control instead. */
function NarrowSortingExample() {
  const [sort, setSort] = useState<DataTableSort<SortField>>({ field: 'action', order: 'asc' });
  // Stands in for the server: the table itself never sorts.
  const rows = [...ENTRIES].sort((a, b) => {
    const compared =
      sort.field === 'action'
        ? a.action.localeCompare(b.action)
        : (a.amountMinor ?? 0) - (b.amountMinor ?? 0);
    return sort.order === 'asc' ? compared : -compared;
  });

  return (
    <div className="max-w-sm min-w-0">
      <DataTable
        caption="Narrow entries"
        columns={columns}
        rows={rows}
        getRowId={(entry) => entry.id}
        sorting={{ fields: SORT_FIELDS, value: sort, onChange: setSort }}
        empty={{
          title: 'No entries yet',
          description: 'Entries appear here after the first action.',
        }}
      />
    </div>
  );
}

export default function DataTableStatesSection() {
  const [message, setMessage] = useState('');
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState<PageSize>(20);
  const [range, setRange] = useState<DateRangeValue>({ from: '2026-11-01', to: '' });

  return (
    <>
      <LiveRegion visuallyHidden={false} className="text-sm text-fg-secondary">
        {message}
      </LiveRegion>
      <Demo title="Many columns, long and empty values">
        <Example caption="Sample entries" rows={ENTRIES} onMessage={setMessage} />
      </Demo>
      <Demo title="Narrow container: sorting the record list">
        <NarrowSortingExample />
      </Demo>
      <Demo title="Updating: previous rows stay">
        <UpdatingStatus active />
        <Example caption="Updating entries" rows={ENTRIES} updating onMessage={setMessage} />
      </Demo>
      <Demo title="Loading">
        <Example caption="Loading entries" rows={undefined} onMessage={setMessage} />
      </Demo>
      <Demo title="Empty">
        <Example caption="Empty entries" rows={[]} onMessage={setMessage} />
      </Demo>
      <Demo title="No matching results">
        <Example
          caption="Filtered entries"
          rows={[]}
          noResults={{
            onClear: () => {
              setMessage('Filters cleared (simulated)');
            },
          }}
          onMessage={setMessage}
        />
      </Demo>
      <Demo title="Error">
        <Example
          caption="Failed entries"
          rows={undefined}
          error={{ requestId: 'req_sample02', onRetry: () => undefined }}
          onMessage={setMessage}
        />
      </Demo>
      <Demo title="Page beyond the end">
        <Example
          caption="Shortened entries"
          rows={[]}
          pagination={{
            label: 'Pagination of shortened entries',
            page: 4,
            pageSize: 20,
            total: 35,
            onPageChange: (next) => {
              setMessage(`Page ${String(next)} requested (simulated)`);
            },
            onPageSizeChange: () => undefined,
          }}
          onMessage={setMessage}
        />
      </Demo>
      <Demo title="Pagination">
        <Pagination
          label="Pagination with many records"
          page={page}
          pageSize={pageSize}
          total={1_234}
          onPageChange={setPage}
          onPageSizeChange={(size) => {
            setPageSize(size);
            setPage(1);
          }}
        />
        <Pagination
          label="Pagination with no records"
          page={1}
          pageSize={20}
          total={0}
          onPageChange={setPage}
          onPageSizeChange={setPageSize}
        />
      </Demo>
      <Demo title="Filter bar with a date range">
        <FilterBar
          dateRange={{ value: range, onApply: setRange }}
          onClearAll={() => {
            setRange({ from: '', to: '' });
          }}
        />
      </Demo>
    </>
  );
}
