/** What both variants (table and record list) render, derived once from the columns. */
import type { ReactNode } from 'react';
import type { To } from 'react-router';
import type { MenuItem } from '@/components/ui/dropdown-menu-items';
import type { DataTableColumnMeta, SortOrder } from './data-table-features';

export interface RowLinkTarget {
  to: To;
  state?: unknown;
}

export interface ColumnView {
  id: string;
  label: ReactNode;
  meta: DataTableColumnMeta;
  /** Present only for a sortable column. `order` is set on the sorted column. */
  sort?: { order: SortOrder | undefined; toggle: () => void } | undefined;
}

/** A column offered by the record list's sort control. */
export interface SortOptionView {
  id: string;
  label: string;
  /** The sort in effect is on this column. */
  selected: boolean;
  /** Sorts by this column in its first direction, like its header button. */
  select: () => void;
  setOrder: (order: SortOrder) => void;
}

export interface CellView {
  column: ColumnView;
  content: ReactNode;
}

export interface RowView {
  id: string;
  cells: readonly CellView[];
  link: RowLinkTarget | undefined;
  actions: { label: string; items: readonly MenuItem[] } | undefined;
}

export interface DataTableViewProps {
  caption: string;
  rows: readonly RowView[];
  updating: boolean;
}
