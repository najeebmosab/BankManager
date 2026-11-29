/**
 * The one TanStack Table feature set of the product. Only row sorting is registered, in
 * manual mode, and no row model factory: the table never sorts, filters, or paginates
 * rows. Those belong to the server.
 */
import {
  createColumnHelper,
  type RowData,
  rowSortingFeature,
  tableFeatures,
  type TableOptions,
} from '@tanstack/react-table';
import type { PermissionKey } from '@/lib/permissions';

export interface DataTableColumnMeta {
  /** `end` right-aligns with tabular figures: money and counts. */
  align?: 'start' | 'end';
  /** 2 hides under 62rem of table width, 3 under 80rem. The record list keeps all. */
  priority?: 1 | 2 | 3;
  /** Place in the record list. The first column is always the record title. */
  record?: 'field' | 'badge' | 'value';
  /** Order among the record fields, lowest first; unset ones follow in column order. */
  recordOrder?: number;
  /** A long identifier that takes a whole row of the record. */
  wide?: boolean;
  /**
   * The column's name in the record list's sort control. Needed only for a sortable
   * column whose `header` is not plain text.
   */
  sortLabel?: string;
  /** Every key must be granted, or the column is left out of both variants. */
  permissions?: readonly PermissionKey[];
}

/** Type-only slot: it declares the type of `meta` on every column. */
const columnMeta: DataTableColumnMeta = {};

export const dataTableFeatures = tableFeatures({ rowSortingFeature, columnMeta });

export type DataTableFeatures = typeof dataTableFeatures;

export type DataTableColumns<TRow extends RowData> = TableOptions<
  DataTableFeatures,
  TRow
>['columns'];

/**
 * Typed column definitions for one row type. Define columns at module scope (or memoize
 * them): `const column = createDataTableColumns<Account>(); column.columns([...])`.
 * Group (nested header) columns are not supported.
 *
 * A column is sortable only when its id is in the table's `sorting.fields` allowlist.
 */
export function createDataTableColumns<TRow extends RowData>() {
  return createColumnHelper<DataTableFeatures, TRow>();
}

/** Meta of a money or count column. */
export const NUMERIC_COLUMN: DataTableColumnMeta = { align: 'end' };

export type SortOrder = 'asc' | 'desc';

export interface DataTableSort<TField extends string> {
  field: TField;
  order: SortOrder;
}
