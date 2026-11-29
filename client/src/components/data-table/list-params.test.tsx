import { act, renderHook } from '@testing-library/react';
import type { ReactNode } from 'react';
import { createMemoryRouter, RouterProvider } from 'react-router';
import { describe, expect, expectTypeOf, it } from 'vitest';
import {
  applyListChange,
  isoDate,
  type ListParamsConfig,
  matching,
  oneOf,
  parseListParams,
  writeListParams,
} from './list-params';
import { useListSearchParams } from './use-list-search-params';

type Field = 'createdAt' | 'name';

interface Filters {
  status: 'active' | 'closed';
  customerId: string;
  from: string;
}

const config: ListParamsConfig<Field, Filters> = {
  sortFields: ['createdAt', 'name'],
  defaultSort: { field: 'createdAt', order: 'desc' },
  search: 'url',
  filters: {
    status: oneOf(['active', 'closed']),
    customerId: matching(/^CUS-\d+$/),
    from: isoDate,
  },
};
const privateConfig: ListParamsConfig<Field, Filters> = { ...config, search: 'private' };

const defaults = {
  page: 1,
  pageSize: 20,
  sort: { field: 'createdAt', order: 'desc' },
  search: '',
  filters: {},
};

const parse = (query: string) => parseListParams(config, new URLSearchParams(query));

describe('parseListParams', () => {
  it('has defaults for an empty address', () => {
    expect(parse('')).toEqual(defaults);
  });

  it('reads allowed values with their types', () => {
    const state = parse(
      'page=3&pageSize=50&sort=name&order=asc&search=ab&status=closed&customerId=CUS-7&from=2026-02-28',
    );

    expect(state).toEqual({
      page: 3,
      pageSize: 50,
      sort: { field: 'name', order: 'asc' },
      search: 'ab',
      filters: { status: 'closed', customerId: 'CUS-7', from: '2026-02-28' },
    });
    expectTypeOf(state.filters.status).toEqualTypeOf<'active' | 'closed' | undefined>();
  });

  it.each([
    'page=0',
    'page=-1',
    'page=2.5',
    'page=1e3',
    'page=99999999999999999999',
    'pageSize=1000',
    'pageSize=21',
    'sort=passwordHash',
    'sort=passwordHash&order=asc',
    'order=sideways',
    'status=deleted',
    'customerId=%24ne',
    'from=2026-02-30',
    'from=2026-13-01',
    'from=yesterday',
    'unknown=1',
  ])('falls back to the defaults for %s', (query) => {
    expect(parse(query)).toEqual(defaults);
  });

  it('limits the search to 100 characters', () => {
    expect(parse(`search=${'a'.repeat(150)}`).search).toHaveLength(100);
  });

  it('never reads a private search from the address', () => {
    expect(parseListParams(privateConfig, new URLSearchParams('search=Name')).search).toBe('');
  });
});

describe('writeListParams', () => {
  it('leaves defaults out and keeps unrelated parameters', () => {
    const written = writeListParams(config, parse(''), new URLSearchParams('tab=accounts&page=4'));

    expect(written.toString()).toBe('tab=accounts');
  });

  it('round trips a full state', () => {
    const state = parse('page=2&pageSize=100&sort=name&order=desc&search=x&status=active');

    expect(parseListParams(config, writeListParams(config, state))).toEqual(state);
  });

  it('removes a private search from the address', () => {
    const written = writeListParams(
      privateConfig,
      { ...parse(''), search: 'Sample Name' },
      new URLSearchParams('search=Sample+Name'),
    );

    expect(written.toString()).toBe('');
  });
});

describe('applyListChange', () => {
  const state = parse('page=4&status=active');

  it.each([
    { search: 'x' },
    { pageSize: 50 as const },
    { sort: { field: 'name' as const, order: 'asc' as const } },
    { filters: { status: 'closed' as const } },
    { filters: { status: undefined } },
    { filters: { customerId: 'CUS-1' } },
  ])('returns to page 1 for %o', (change) => {
    expect(applyListChange(config, state, change).page).toBe(1);
  });

  it('keeps the page when nothing changes, and changes only the page when asked', () => {
    expect(applyListChange(config, state, {}).page).toBe(4);
    expect(
      applyListChange(config, state, {
        search: '',
        sort: { field: 'createdAt', order: 'desc' },
        filters: { status: 'active' },
      }).page,
    ).toBe(4);
    expect(applyListChange(config, state, { page: 5 })).toEqual({ ...state, page: 5 });
  });

  it('changes only the named filters and removes undefined ones', () => {
    const both = applyListChange(config, state, { filters: { customerId: 'CUS-1' } });
    expect(both.filters).toEqual({ status: 'active', customerId: 'CUS-1' });

    expect(applyListChange(config, both, { filters: { status: undefined } }).filters).toStrictEqual(
      { customerId: 'CUS-1' },
    );
  });
});

describe('useListSearchParams', () => {
  function setup(used: ListParamsConfig<Field, Filters>, initial: string) {
    let router: ReturnType<typeof createMemoryRouter> | undefined;
    const wrapper = ({ children }: { children: ReactNode }) => {
      router ??= createMemoryRouter([{ path: '*', element: children }], {
        initialEntries: [initial],
      });
      return <RouterProvider router={router} />;
    };
    const hook = renderHook(() => useListSearchParams(used), { wrapper });
    return {
      ...hook,
      query: () => router?.state.location.search,
      action: () => router?.state.historyAction,
    };
  }

  it('reads from the address and writes one change that resets the page', async () => {
    const { result, query, action } = setup(config, '/list?page=3&tab=a');
    expect(result.current.state.page).toBe(3);
    expect(result.current.filtered).toBe(false);

    await act(async () => {
      result.current.update({ filters: { status: 'active', from: '2026-01-01' } });
      await Promise.resolve();
    });

    expect(query()).toBe('?tab=a&status=active&from=2026-01-01');
    expect(result.current.state.page).toBe(1);
    expect(result.current.filtered).toBe(true);
    expect(action()).toBe('PUSH');
  });

  it('replaces the history entry while searching', async () => {
    const { result, query, action } = setup(config, '/list');

    await act(async () => {
      result.current.update({ search: 'abc' });
      await Promise.resolve();
    });

    expect(query()).toBe('?search=abc');
    expect(action()).toBe('REPLACE');
  });

  it('keeps a private search in memory only, and clears everything but the sort', async () => {
    const { result, query } = setup(privateConfig, '/list?page=2&sort=name&order=asc');

    await act(async () => {
      result.current.update({ search: 'Sample Name' });
      await Promise.resolve();
    });
    expect(result.current.state).toMatchObject({ search: 'Sample Name', page: 1 });
    expect(query()).toBe('?sort=name&order=asc');
    expect(result.current.filtered).toBe(true);

    await act(async () => {
      result.current.clear();
      await Promise.resolve();
    });

    expect(result.current.state.search).toBe('');
    expect(result.current.filtered).toBe(false);
    expect(query()).toBe('?sort=name&order=asc');
  });
});
