import { ActionMenu } from '@/components/ui/dropdown-menu';
import { RowLink } from '@/components/ui/link';
import { cn } from '@/lib/utils';
import type { CellView, DataTableViewProps, RowView } from './data-table-view';

const order = ({ column }: CellView) => column.meta.recordOrder ?? Number.MAX_SAFE_INTEGER;

function RecordItem({ row }: { row: RowView }) {
  const [title, ...rest] = row.cells;
  const badges = rest.filter(({ column }) => column.meta.record === 'badge');
  const values = rest.filter(({ column }) => column.meta.record === 'value');
  const fields = rest
    .filter(({ column }) => (column.meta.record ?? 'field') === 'field')
    .sort((a, b) => order(a) - order(b));

  return (
    <li className="border-b border-border px-4 py-3 last:border-b-0">
      <div className="flex flex-wrap items-center gap-2">
        {/* The title keeps a usable width, so badges wrap before a name breaks. */}
        <div className="min-w-[min(100%,10rem)] flex-1 wrap-anywhere">
          {row.link ? (
            <RowLink
              to={row.link.to}
              state={row.link.state}
              className="inline-flex min-h-10 max-w-full items-center touch:min-h-11"
            >
              {title?.content}
            </RowLink>
          ) : (
            title?.content
          )}
        </div>
        {/* A badge carries its own words; the column name is for screen readers. */}
        {badges.map(({ column, content }) => (
          <div key={column.id}>
            <span className="sr-only">{column.label}: </span>
            {content}
          </div>
        ))}
        {row.actions ? <ActionMenu label={row.actions.label} items={row.actions.items} /> : null}
      </div>
      {values.map(({ column, content }) => (
        <p key={column.id} className="text-xl">
          <span className="sr-only">{column.label}: </span>
          {content}
        </p>
      ))}
      {fields.length > 0 ? (
        <dl className="mt-1 grid grid-cols-[repeat(auto-fill,minmax(8rem,1fr))] gap-x-4 gap-y-2">
          {fields.map(({ column, content }) => (
            <div key={column.id} className={cn('min-w-0', column.meta.wide && 'col-span-full')}>
              <dt className="text-xs text-fg-muted">{column.label}</dt>
              <dd className={cn('wrap-anywhere', column.meta.align === 'end' && 'tabular-nums')}>
                {content}
              </dd>
            </div>
          ))}
        </dl>
      ) : null}
    </li>
  );
}

/** The narrow variant: a list of labelled records that keeps every column. */
export function DataTableRecords({ caption, rows, updating }: DataTableViewProps) {
  return (
    <ul
      aria-label={caption}
      aria-busy={updating || undefined}
      className="hidden @max-[40rem]/table:block"
    >
      {rows.map((row) => (
        <RecordItem key={row.id} row={row} />
      ))}
    </ul>
  );
}
