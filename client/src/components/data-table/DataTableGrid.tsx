import { ArrowDown, ArrowUp, ChevronsUpDown } from 'lucide-react';
import { ActionMenu } from '@/components/ui/dropdown-menu';
import { RowLink } from '@/components/ui/link';
import { cn } from '@/lib/utils';
import { bodyCellClasses, headerCellClasses } from './data-table-classes';
import type { ColumnView, DataTableViewProps, RowView } from './data-table-view';
import { followRowLink } from './row-click';

function HeaderCell({ column }: { column: ColumnView }) {
  const { sort, meta } = column;
  const order = sort?.order;
  const Icon = order === 'asc' ? ArrowUp : order === 'desc' ? ArrowDown : ChevronsUpDown;

  return (
    <th
      scope="col"
      aria-sort={order ? (order === 'asc' ? 'ascending' : 'descending') : undefined}
      className={headerCellClasses(meta)}
    >
      {sort ? (
        <button
          type="button"
          onClick={sort.toggle}
          className={cn(
            // `align-top` keeps the 24px target from stretching the 20px line.
            'inline-flex min-h-6 items-center gap-1 border-0 bg-transparent p-0 align-top font-semibold',
            'hover:text-primary-text touch:min-h-11',
            meta.align === 'end' && 'flex-row-reverse',
          )}
        >
          <span>{column.label}</span>
          <Icon aria-hidden="true" className="size-4" />
        </button>
      ) : (
        column.label
      )}
    </th>
  );
}

function BodyRow({ row, hasActions }: { row: RowView; hasActions: boolean }) {
  return (
    <tr
      className={cn(
        'last:*:border-b-0',
        row.link && 'group/row cursor-pointer hover:bg-primary-soft',
      )}
      onClick={row.link ? followRowLink : undefined}
    >
      {row.cells.map(({ column, content }, index) => {
        // The first cell names the row for screen readers.
        const Cell = index === 0 ? 'th' : 'td';
        return (
          <Cell
            key={column.id}
            scope={index === 0 ? 'row' : undefined}
            className={bodyCellClasses(column.meta)}
          >
            {index === 0 && row.link ? (
              <RowLink to={row.link.to} state={row.link.state} data-row-link="">
                {content}
              </RowLink>
            ) : (
              content
            )}
          </Cell>
        );
      })}
      {hasActions ? (
        <td data-row-actions="" className={cn(bodyCellClasses(), 'w-px cursor-default text-right')}>
          {row.actions ? <ActionMenu label={row.actions.label} items={row.actions.items} /> : null}
        </td>
      ) : null}
    </tr>
  );
}

export type DataTableGridProps = DataTableViewProps & {
  columns: readonly ColumnView[];
  /** At least one row has a permitted action, so the actions column exists. */
  hasActions: boolean;
};

/** The table variant: a native table in a named, focusable scroll region. */
export function DataTableGrid({
  caption,
  columns,
  rows,
  hasActions,
  updating,
}: DataTableGridProps) {
  return (
    <div
      role="region"
      aria-label={caption}
      aria-busy={updating || undefined}
      tabIndex={0}
      // `relative` keeps screen-reader-only content from widening the page.
      className="relative overflow-x-auto rounded-[inherit] @max-[40rem]/table:hidden"
    >
      <table className="w-full border-collapse text-left">
        <caption className="sr-only">{caption}</caption>
        <thead>
          <tr>
            {columns.map((column) => (
              <HeaderCell key={column.id} column={column} />
            ))}
            {hasActions ? (
              <th scope="col" className={cn(headerCellClasses({ align: 'end' }), 'w-px')}>
                <span className="sr-only">Actions</span>
              </th>
            ) : null}
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <BodyRow key={row.id} row={row} hasActions={hasActions} />
          ))}
        </tbody>
      </table>
    </div>
  );
}
