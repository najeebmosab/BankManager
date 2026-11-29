/**
 * List state (page, page size, sort, search, filters) kept in URL search parameters.
 * Everything read from the address is checked against an allowlist; anything else falls
 * back to the default. Search text can be kept out of the address, which is required
 * where it is personal data (customer search).
 */
import { SEARCH_MAX_LENGTH } from '@/components/forms/search';
import type { DataTableSort, SortOrder } from './data-table-features';
import { DEFAULT_PAGE_SIZE, PAGE_SIZES, type PageSize } from './page-size';

export interface FilterCodec<TValue extends string> {
  /** The value when the text is allowed, otherwise `undefined`. */
  parse: (text: string) => TValue | undefined;
}

export function oneOf<const TValue extends string>(values: readonly TValue[]): FilterCodec<TValue> {
  return { parse: (text) => values.find((value) => value === text) };
}

/** For identifiers. The pattern must be anchored and must not use the `g` flag. */
export function matching(pattern: RegExp): FilterCodec<string> {
  return { parse: (text) => (pattern.test(text) ? text : undefined) };
}

/** A real calendar date written `YYYY-MM-DD`. */
export const isoDate: FilterCodec<string> = {
  parse: (text) => {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(text)) return undefined;
    const time = Date.parse(`${text}T00:00:00Z`);
    return !Number.isNaN(time) && new Date(time).toISOString().startsWith(text) ? text : undefined;
  },
};

type FilterValues<TFilters> = Record<keyof TFilters, string>;

export interface ListParamsConfig<TField extends string, TFilters extends FilterValues<TFilters>> {
  sortFields: readonly TField[];
  defaultSort: DataTableSort<NoInfer<TField>>;
  /** `private` keeps the search text in memory only, never in the address. */
  search: 'url' | 'private';
  /** One codec per filter parameter. Do not use page, pageSize, sort, order, search. */
  filters: { [K in keyof TFilters]: FilterCodec<TFilters[K]> };
}

export interface ListState<TField extends string, TFilters> {
  page: number;
  pageSize: PageSize;
  sort: DataTableSort<TField>;
  search: string;
  filters: Partial<TFilters>;
}

export interface ListChange<TField extends string, TFilters> {
  page?: number;
  pageSize?: PageSize;
  sort?: DataTableSort<TField>;
  search?: string;
  /** Only the named filters change; `undefined` removes one. */
  filters?: { [K in keyof TFilters]?: TFilters[K] | undefined };
}

function read<TSource, TKey extends keyof TSource>(source: TSource, key: TKey): TSource[TKey] {
  return source[key];
}

function assignDefined<TTarget, TKey extends keyof TTarget>(
  target: Partial<TTarget>,
  key: TKey,
  value: TTarget[TKey] | undefined,
) {
  if (value !== undefined) target[key] = value;
}

const SORT_ORDERS: readonly SortOrder[] = ['asc', 'desc'];

export function parseListParams<TField extends string, TFilters extends FilterValues<TFilters>>(
  config: ListParamsConfig<TField, TFilters>,
  params: URLSearchParams,
): ListState<TField, TFilters> {
  const pageText = params.get('page') ?? '';
  const page = /^[1-9]\d{0,8}$/.test(pageText) ? Number(pageText) : 1;
  const pageSize =
    PAGE_SIZES.find((size) => String(size) === params.get('pageSize')) ?? DEFAULT_PAGE_SIZE;
  const field = config.sortFields.find((candidate) => candidate === params.get('sort'));
  const order = SORT_ORDERS.find((candidate) => candidate === params.get('order'));
  const sort =
    field === undefined ? config.defaultSort : { field, order: order ?? config.defaultSort.order };
  const search =
    config.search === 'url' ? (params.get('search') ?? '').slice(0, SEARCH_MAX_LENGTH) : '';

  const filters: Partial<TFilters> = {};
  for (const key in config.filters) {
    const text = params.get(key);
    if (text === null) continue;
    const value = read(config.filters, key).parse(text);
    assignDefined(filters, key, value);
  }

  return { page, pageSize, sort, search, filters };
}

/** The next state. Any change other than the page itself returns to page 1. */
export function applyListChange<TField extends string, TFilters extends FilterValues<TFilters>>(
  config: ListParamsConfig<TField, TFilters>,
  state: ListState<TField, TFilters>,
  change: ListChange<TField, TFilters>,
): ListState<TField, TFilters> {
  const pageSize = change.pageSize ?? state.pageSize;
  const sort = change.sort ?? state.sort;
  const search = change.search ?? state.search;
  const filters: Partial<TFilters> = {};
  let changed =
    pageSize !== state.pageSize ||
    search !== state.search ||
    sort.field !== state.sort.field ||
    sort.order !== state.sort.order;

  for (const key in config.filters) {
    const named = change.filters !== undefined && Object.hasOwn(change.filters, key);
    const value = named ? change.filters && read(change.filters, key) : read(state.filters, key);
    if (value !== state.filters[key]) changed = true;
    assignDefined(filters, key, value);
  }

  return { page: change.page ?? (changed ? 1 : state.page), pageSize, sort, search, filters };
}

/** Writes the state, leaving defaults out and unrelated parameters untouched. */
export function writeListParams<TField extends string, TFilters extends FilterValues<TFilters>>(
  config: ListParamsConfig<TField, TFilters>,
  state: ListState<TField, TFilters>,
  current: URLSearchParams = new URLSearchParams(),
): URLSearchParams {
  const params = new URLSearchParams(current);
  const set = (key: string, value: string | undefined) => {
    if (value === undefined || value === '') params.delete(key);
    else params.set(key, value);
  };
  const isDefaultSort =
    state.sort.field === config.defaultSort.field && state.sort.order === config.defaultSort.order;

  set('search', config.search === 'url' ? state.search : undefined);
  for (const key in config.filters) set(key, state.filters[key]);
  set('sort', isDefaultSort ? undefined : state.sort.field);
  set('order', isDefaultSort ? undefined : state.sort.order);
  set('pageSize', state.pageSize === DEFAULT_PAGE_SIZE ? undefined : String(state.pageSize));
  set('page', state.page === 1 ? undefined : String(state.page));
  return params;
}
