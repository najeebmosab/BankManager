import { cn } from '@/lib/utils';
import type { DataTableColumnMeta } from './data-table-features';

const gutters = [
  'px-3 first:pl-5 last:pr-5',
  '@max-[48rem]/table:px-2 @max-[48rem]/table:first:pl-3 @max-[48rem]/table:last:pr-3',
];

/** Visibility and alignment shared by a column's header and cells. */
function columnClasses({ priority, align }: DataTableColumnMeta) {
  return cn(
    priority === 2 && '@max-[62rem]/table:hidden',
    priority === 3 && '@max-[80rem]/table:hidden',
    align === 'end' ? 'text-right tabular-nums' : 'text-left',
  );
}

export function headerCellClasses(meta: DataTableColumnMeta = {}) {
  return cn(
    'h-10 border-b border-border bg-surface-sunken py-2 align-middle',
    'text-xs font-semibold whitespace-nowrap text-fg-secondary',
    gutters,
    columnClasses(meta),
  );
}

export function bodyCellClasses(meta: DataTableColumnMeta = {}) {
  return cn(
    // 52px rows: `height` on a cell is a minimum, so long values still grow it.
    'h-13 border-b border-border-subtle py-2 align-middle [&:is(th)]:font-medium',
    gutters,
    columnClasses(meta),
  );
}
