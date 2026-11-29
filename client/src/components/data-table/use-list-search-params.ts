import { useState } from 'react';
import { useSearchParams } from 'react-router';
import {
  applyListChange,
  type ListChange,
  type ListParamsConfig,
  type ListState,
  parseListParams,
  writeListParams,
} from './list-params';

export interface ListSearchParams<TField extends string, TFilters> {
  /** Read from the address (private search from memory). There is no second copy. */
  state: ListState<TField, TFilters>;
  /** Several changes made at once belong in one call. */
  update: (change: ListChange<TField, TFilters>) => void;
  /** Removes the search and every filter; keeps sort and page size. */
  clear: () => void;
  /** A search or a filter is applied. */
  filtered: boolean;
}

/** Define the configuration at module scope. Needs a router. */
export function useListSearchParams<
  TField extends string,
  TFilters extends Record<keyof TFilters, string>,
>(config: ListParamsConfig<TField, TFilters>): ListSearchParams<TField, TFilters> {
  const [params, setParams] = useSearchParams();
  const [privateSearch, setPrivateSearch] = useState('');
  const parsed = parseListParams(config, params);
  const state = config.search === 'url' ? parsed : { ...parsed, search: privateSearch };

  const commit = (next: ListState<TField, TFilters>, replace: boolean) => {
    if (config.search === 'private') setPrivateSearch(next.search);
    const written = writeListParams(config, next, params);
    if (written.toString() !== params.toString()) {
      setParams(written, { replace, preventScrollReset: true });
    }
  };

  return {
    state,
    update: (change) => {
      // Typing must not add one history entry per pause.
      commit(applyListChange(config, state, change), change.search !== undefined);
    },
    clear: () => {
      commit({ ...state, page: 1, search: '', filters: {} }, false);
    },
    filtered: state.search !== '' || Object.keys(state.filters).length > 0,
  };
}
