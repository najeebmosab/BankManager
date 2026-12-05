import { type RowData, type SortingState, type Updater, useTable } from '@tanstack/react-table';
import type { LucideIcon } from 'lucide-react';
import { type ReactNode, useMemo, useRef } from 'react';
import { EmptyState } from '@/components/feedback/EmptyState';
import { ErrorState } from '@/components/feedback/ErrorState';
import { FilteredEmptyState } from '@/components/feedback/FilteredEmptyState';
import { LoadingSkeleton } from '@/components/feedback/LoadingSkeleton';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import type { MenuItem } from '@/components/ui/dropdown-menu-items';
import { LiveRegion } from '@/components/ui/live-region';
import { useCan } from '@/lib/permissions';
import { cn } from '@/lib/utils';
import {
  type DataTableColumns,
  type DataTableFeatures,
  dataTableFeatures,
  type DataTableSort,
} from './data-table-features';
import type { ColumnView, RowLinkTarget, RowView, SortOptionView } from './data-table-view';
import { DataTableGrid } from './DataTableGrid';
import { DataTableRecords } from './DataTableRecords';
import { DataTableSortControl } from './DataTableSortControl';
import { getPageCount } from './page-size';
import { Pagination, type PaginationProps } from './Pagination';

export interface DataTableSorting<TField extends string> {
  /**
   * The server's allowlist. Only columns whose id is listed are offered: as header
   * buttons in the table, and in the sort control above the record list.
   */
  fields: readonly TField[];
  value: DataTableSort<NoInfer<TField>>;
  /** A column's `sortDescFirst` decides the direction of its first activation. */
  onChange: (sort: DataTableSort<NoInfer<TField>>) => void;
}

export interface DataTableError {
  onRetry: () => void;
  retrying?: boolean | undefined;
  requestId?: string | undefined;
  /** Defaults to "{caption} could not be loaded". */
  title?: string | undefined;
  description?: ReactNode;
}

export interface DataTableEmptyContent {
  title: string;
  description: ReactNode;
  icon?: LucideIcon | undefined;
  /** Only actions the person is permitted to use. */
  actions?: ReactNode;
}

export interface DataTableNoResults {
  onClear: () => void;
  title?: string | undefined;
  description?: string | undefined;
}

export interface DataTableRowActions<TRow> {
  /** Names the row's menu trigger, for example "Actions for ACC-1". */
  label: (row: TRow) => string;
  /** Items name their permissions; a row with no permitted item has no menu. */
  items: (row: TRow) => readonly MenuItem[];
}

export interface DataTableProps<TRow extends RowData, TSortField extends string> {
  /** Names the table, its scroll region, and the record list, for example "Accounts". */
  caption: string;
  /** Module-level or memoized definitions from `createDataTableColumns`. */
  columns: DataTableColumns<TRow>;
  /** The current page, already sorted and filtered. `undefined` means first load. */
  rows: readonly TRow[] | undefined;
  /** A stable identifier from the data, never the position. */
  getRowId: (row: TRow) => string;
  /** The link to a row's record. Return `undefined` when it may not be opened. */
  getRowLink?: ((row: TRow) => RowLinkTarget | undefined) | undefined;
  rowActions?: DataTableRowActions<TRow> | undefined;
  sorting?: DataTableSorting<TSortField> | undefined;
  pagination?: PaginationProps | undefined;
  /** A newer result is on its way; the shown rows are the previous ones. */
  updating?: boolean | undefined;
  /** Replaces the rows. */
  error?: DataTableError | undefined;
  /** Shown when no record exists at all. */
  empty: DataTableEmptyContent;
  /** Pass only while a search or filter is applied. */
  noResults?: DataTableNoResults | undefined;
  skeletonRows?: number | undefined;
  /**
   * A heading row inside the table's card, above the rows, for a table that is a block
   * of a page (DSH-01 "Recent transactions"). Shown only with rows.
   */
  header?: ReactNode;
  className?: string | undefined;
}

const NO_ROWS: never[] = [];

/**
 * The shared list table (component catalog, "DataTable"). Server controlled: it renders
 * the rows it is given and reports sort and page requests. It holds no list state.
 */
export function DataTable<TRow extends RowData, TSortField extends string = never>({
  caption,
  columns,
  rows,
  getRowId,
  getRowLink,
  rowActions,
  sorting,
  pagination,
  updating = false,
  error,
  empty,
  noResults,
  skeletonRows = 8,
  header,
  className,
}: DataTableProps<TRow, TSortField>) {
  const can = useCan();
  const region = useRef<HTMLDivElement>(null);
  /** For an action that removes its own button. */
  const keepFocus = (action: () => void) => () => {
    region.current?.focus();
    action();
  };
  const permittedColumns = useMemo(
    () => columns.filter((column) => can(...(column.meta?.permissions ?? []))),
    [columns, can],
  );
  const sortingState: SortingState = sorting
    ? [{ id: sorting.value.field, desc: sorting.value.order === 'desc' }]
    : [];

  const requestSort = (updater: Updater<SortingState>) => {
    if (!sorting) return;
    const [next] = typeof updater === 'function' ? updater(sortingState) : updater;
    const field = sorting.fields.find((candidate) => candidate === next?.id);
    if (next && field !== undefined) {
      sorting.onChange({ field, order: next.desc ? 'desc' : 'asc' });
    }
  };

  const table = useTable<DataTableFeatures, TRow>({
    features: dataTableFeatures,
    columns: permittedColumns,
    data: rows ?? NO_ROWS,
    getRowId: (row) => getRowId(row),
    manualSorting: true,
    enableSorting: sorting !== undefined,
    enableMultiSort: false,
    enableSortingRemoval: false,
    sortDescFirst: false,
    state: { sorting: sortingState },
    onSortingChange: requestSort,
  });

  const hasPageBeyondEnd = rows?.length === 0 && pagination !== undefined && pagination.total > 0;

  /** The one rule for both variants: header buttons and the record list's control. */
  const isSortable = (column: { id: string; getCanSort: () => boolean }) =>
    sorting !== undefined &&
    sorting.fields.some((field) => field === column.id) &&
    column.getCanSort();

  const sortOptions: SortOptionView[] = table
    .getAllLeafColumns()
    .filter(isSortable)
    .map((column) => {
      const { header, meta } = column.columnDef;
      return {
        id: column.id,
        label: meta?.sortLabel ?? (typeof header === 'string' ? header : column.id),
        selected: column.getIsSorted() !== false,
        select: () => {
          column.toggleSorting();
        },
        setOrder: (order) => {
          column.toggleSorting(order === 'desc');
        },
      };
    });

  const renderTable = () => {
    const columnViews: ColumnView[] = (table.getHeaderGroups()[0]?.headers ?? []).map((header) => {
      const { column } = header;
      return {
        id: column.id,
        label: <table.FlexRender header={header} />,
        meta: column.columnDef.meta ?? {},
        sort: isSortable(column)
          ? {
              order: column.getIsSorted() || undefined,
              toggle: () => {
                column.toggleSorting();
              },
            }
          : undefined,
      };
    });
    const byId = new Map(columnViews.map((view) => [view.id, view]));

    const rowViews: RowView[] = table.getRowModel().rows.map((row) => {
      const permitted = (rowActions?.items(row.original) ?? []).filter((item) =>
        can(...(item.permissions ?? [])),
      );
      return {
        id: row.id,
        link: getRowLink?.(row.original),
        actions:
          rowActions && permitted.length > 0
            ? { label: rowActions.label(row.original), items: permitted }
            : undefined,
        cells: row.getAllCells().flatMap((cell) => {
          const column = byId.get(cell.column.id);
          return column ? [{ column, content: <table.FlexRender cell={cell} /> }] : [];
        }),
      };
    });
    const view = { caption, rows: rowViews, updating };

    return (
      <>
        <div
          data-updating={updating || undefined}
          className="@container/table min-w-0 rounded-card border border-border bg-surface elevation-sm"
        >
          {header}
          <DataTableGrid
            {...view}
            columns={columnViews}
            hasActions={rowViews.some((row) => row.actions !== undefined)}
          />
          <DataTableRecords {...view} />
        </div>
        {pagination ? <Pagination {...pagination} /> : null}
      </>
    );
  };

  const renderContent = () => {
    if (error) {
      return (
        <Card>
          <ErrorState
            title={error.title ?? `${caption} could not be loaded`}
            {...(error.description ? { description: error.description } : {})}
            requestId={error.requestId}
            onRetry={keepFocus(error.onRetry)}
            retrying={error.retrying ?? false}
          />
        </Card>
      );
    }
    // An empty previous result is not worth keeping while the next one is on its way.
    if (rows === undefined || (updating && rows.length === 0)) {
      return <LoadingSkeleton count={skeletonRows} />;
    }
    if (rows.length > 0) return renderTable();

    if (hasPageBeyondEnd) {
      const last = getPageCount(pagination.total, pagination.pageSize);
      const target = Math.max(1, Math.min(pagination.page - 1, last));
      return (
        <Card>
          <EmptyState
            announce
            title="This page has no rows"
            description="The list has changed since this page was opened."
            actions={
              <Button
                onClick={keepFocus(() => {
                  pagination.onPageChange(target);
                })}
              >
                Go to page {target}
              </Button>
            }
          />
        </Card>
      );
    }
    return (
      <Card>
        {noResults ? (
          <FilteredEmptyState
            onClear={keepFocus(noResults.onClear)}
            {...(noResults.title ? { title: noResults.title } : {})}
            {...(noResults.description ? { description: noResults.description } : {})}
          />
        ) : (
          <EmptyState
            title={empty.title}
            description={empty.description}
            {...(empty.icon ? { icon: empty.icon } : {})}
            actions={empty.actions}
          />
        )}
      </Card>
    );
  };

  const filteredOut =
    !error && !updating && rows?.length === 0 && noResults !== undefined && !hasPageBeyondEnd;

  return (
    <div
      ref={region}
      role="group"
      aria-label={`${caption} results`}
      tabIndex={-1}
      className={cn('flex min-w-0 flex-col', className)}
    >
      {/* Outside the content, so it stays mounted, and keeps focus, in every state. */}
      {sorting && sortOptions.length > 0 ? (
        <DataTableSortControl caption={caption} options={sortOptions} order={sorting.value.order} />
      ) : null}
      <div className="flex min-w-0 flex-col gap-4">{renderContent()}</div>
      <LiveRegion>{filteredOut ? (noResults.title ?? 'No matching results') : ''}</LiveRegion>
    </div>
  );
}
