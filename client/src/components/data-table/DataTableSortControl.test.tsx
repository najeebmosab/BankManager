import { act, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { type ReactNode, useState } from 'react';
import { createMemoryRouter, RouterProvider } from 'react-router';
import { describe, expect, it, vi } from 'vitest';
import { PermissionContext, type PermissionKey } from '@/lib/permissions';
import { DataTable, type DataTableProps } from './DataTable';
import { createDataTableColumns, type DataTableSort } from './data-table-features';
import { type ListParamsConfig, oneOf } from './list-params';
import { useListSearchParams } from './use-list-search-params';

interface Row {
  id: string;
  name: string;
  owner: string;
  status: string;
  code: string;
  balanceMinor: number;
}

type Field = 'name' | 'owner' | 'code' | 'balanceMinor';

const FIELDS: readonly Field[] = ['name', 'owner', 'code', 'balanceMinor'];

const ROWS: readonly Row[] = [
  { id: 'r-1', name: 'Alpha', owner: 'Owner', status: 'Active', code: 'C1', balanceMinor: 500 },
];

const column = createDataTableColumns<Row>();
const columns = column.columns([
  column.accessor('name', { header: 'Account' }),
  column.accessor('owner', { header: 'Owner', meta: { permissions: ['customers.view'] } }),
  // Not in any allowlist.
  column.accessor('status', { header: 'Status' }),
  // In the allowlist, but the column refuses sorting.
  column.accessor('code', { header: 'Code', enableSorting: false }),
  column.accessor('balanceMinor', {
    header: () => <span>Balance</span>,
    meta: { sortLabel: 'Balance' },
    sortDescFirst: true,
  }),
]);

type Overrides = Partial<DataTableProps<Row, Field>>;

const table = (props: Overrides = {}) => (
  <DataTable<Row, Field>
    caption="Accounts"
    columns={columns}
    rows={ROWS}
    getRowId={(row) => row.id}
    empty={{ title: 'No accounts yet', description: 'Nothing has been opened.' }}
    {...props}
  />
);

const sortedBy = (
  value: DataTableSort<Field>,
  onChange: (sort: DataTableSort<Field>) => void = vi.fn(),
) => ({ fields: FIELDS, value, onChange });

function renderIn(ui: ReactNode, granted: PermissionKey[] = ['customers.view'], initial = '/') {
  const router = createMemoryRouter(
    [{ path: '*', element: <PermissionContext value={new Set(granted)}>{ui}</PermissionContext> }],
    { initialEntries: [initial] },
  );
  return { router, ...render(<RouterProvider router={router} />) };
}

const control = () => screen.getByRole('group', { name: 'Accounts sorting' });
const queryControl = () => screen.queryByRole('group', { name: 'Accounts sorting' });
const field = () => screen.getByRole('combobox', { name: 'Sort by' });
const direction = () => screen.getByRole('combobox', { name: 'Direction' });
const optionsOf = (select: HTMLElement) =>
  within(select)
    .getAllByRole('option')
    .map((option) => option.textContent);

describe('DataTable sort control of the record list', () => {
  it('offers only allowlisted, sortable, permitted columns, and both directions', () => {
    renderIn(table({ sorting: sortedBy({ field: 'name', order: 'asc' }) }));

    expect(optionsOf(field())).toEqual(['Account', 'Owner', 'Balance']);
    expect(optionsOf(direction())).toEqual(['Ascending', 'Descending']);
    expect(field()).toHaveDisplayValue('Account');
    expect(direction()).toHaveDisplayValue('Ascending');
  });

  it('leaves out a column without its permission', () => {
    renderIn(table({ sorting: sortedBy({ field: 'name', order: 'asc' }) }), []);

    expect(optionsOf(field())).toEqual(['Account', 'Balance']);
  });

  it('is shown only under the width at which the record list is shown', () => {
    renderIn(table({ sorting: sortedBy({ field: 'name', order: 'asc' }) }));

    expect(control()).toHaveClass('hidden', '@max-[40rem]/sort:grid');
    expect(control().parentElement).toHaveClass('@container/sort');
    expect(screen.getByRole('list', { name: 'Accounts' })).toHaveClass(
      'hidden',
      '@max-[40rem]/table:block',
    );
    expect(within(screen.getByRole('table')).queryByRole('combobox')).not.toBeInTheDocument();
  });

  it('is absent without sorting, and when no column can be sorted', () => {
    const { unmount } = renderIn(table());
    expect(queryControl()).not.toBeInTheDocument();
    unmount();

    renderIn(
      table({
        sorting: { fields: ['code'], value: { field: 'code', order: 'asc' }, onChange: vi.fn() },
      }),
    );
    expect(queryControl()).not.toBeInTheDocument();
    expect(screen.queryByRole('combobox')).not.toBeInTheDocument();
  });

  it('sorts a newly chosen column in its first direction', async () => {
    const onChange = vi.fn();
    renderIn(table({ sorting: sortedBy({ field: 'name', order: 'desc' }, onChange) }));

    await userEvent.selectOptions(field(), 'Balance');
    expect(onChange).toHaveBeenLastCalledWith({ field: 'balanceMinor', order: 'desc' });
    await userEvent.selectOptions(field(), 'Owner');
    expect(onChange).toHaveBeenLastCalledWith({ field: 'owner', order: 'asc' });
    expect(onChange).toHaveBeenCalledTimes(2);
  });

  it('changes the direction of the sorted column, both ways', async () => {
    function Harness() {
      const [sort, setSort] = useState<DataTableSort<Field>>({ field: 'name', order: 'asc' });
      return table({ sorting: sortedBy(sort, setSort) });
    }
    renderIn(<Harness />);

    await userEvent.selectOptions(direction(), 'Descending');
    expect(direction()).toHaveDisplayValue('Descending');
    expect(field()).toHaveDisplayValue('Account');
    expect(screen.getByRole('columnheader', { name: 'Account' })).toHaveAttribute(
      'aria-sort',
      'descending',
    );
    await userEvent.selectOptions(direction(), 'Ascending');
    expect(screen.getByRole('columnheader', { name: 'Account' })).toHaveAttribute(
      'aria-sort',
      'ascending',
    );
  });

  it('shows only what the caller passes: no second copy of the sort', async () => {
    const onChange = vi.fn();
    renderIn(table({ sorting: sortedBy({ field: 'name', order: 'asc' }, onChange) }));

    await userEvent.selectOptions(field(), 'Balance');
    await userEvent.selectOptions(direction(), 'Descending');

    expect(onChange.mock.calls).toEqual([
      [{ field: 'balanceMinor', order: 'desc' }],
      [{ field: 'name', order: 'desc' }],
    ]);
    expect(field()).toHaveDisplayValue('Account');
    expect(direction()).toHaveDisplayValue('Ascending');
  });

  it('claims no column when the sorted one is not offered', async () => {
    const onChange = vi.fn();
    renderIn(table({ sorting: sortedBy({ field: 'owner', order: 'desc' }, onChange) }), []);

    expect(field()).toHaveDisplayValue('Choose a column');
    expect(direction()).toBeDisabled();
    await userEvent.selectOptions(field(), 'Account');
    expect(onChange).toHaveBeenCalledExactlyOnceWith({ field: 'name', order: 'asc' });
  });

  it('is reached by Tab in field then direction order', async () => {
    renderIn(table({ sorting: sortedBy({ field: 'name', order: 'asc' }) }));

    await userEvent.tab();
    expect(field()).toHaveFocus();
    await userEvent.tab();
    expect(direction()).toHaveFocus();
  });

  const STATES: readonly (readonly [string, Overrides, () => HTMLElement])[] = [
    ['loading', { rows: undefined }, () => screen.getByText('Loading')],
    ['updating', { updating: true }, () => screen.getByRole('table')],
    ['updating with no rows', { rows: [], updating: true }, () => screen.getByText('Loading')],
    ['empty', { rows: [] }, () => screen.getByRole('heading', { name: 'No accounts yet' })],
    [
      'no results',
      { rows: [], noResults: { onClear: vi.fn() } },
      () => screen.getByRole('heading', { name: 'No matching results' }),
    ],
    ['error', { error: { onRetry: vi.fn() } }, () => screen.getByRole('alert')],
    [
      'page beyond the end',
      {
        rows: [],
        pagination: {
          page: 3,
          pageSize: 20,
          total: 5,
          onPageChange: vi.fn(),
          onPageSizeChange: vi.fn(),
        },
      },
      () => screen.getByRole('heading', { name: 'This page has no rows' }),
    ],
  ];

  it.each(STATES)('stays usable and keeps focus in the %s state', async (_, state, shown) => {
    function Harness() {
      const [sort, setSort] = useState<DataTableSort<Field>>({ field: 'name', order: 'asc' });
      const changed = sort.field !== 'name' || sort.order !== 'asc';
      return table({ ...(changed ? state : {}), sorting: sortedBy(sort, setSort) });
    }
    renderIn(<Harness />);
    const select = direction();
    select.focus();

    await userEvent.selectOptions(select, 'Descending');

    expect(shown()).toBeInTheDocument();
    expect(direction()).toBe(select);
    expect(select).toHaveFocus();
    expect(select).toBeEnabled();
    expect(field()).toBeEnabled();
  });

  it('keeps focus when rows come back after loading', async () => {
    function Harness() {
      const [sort, setSort] = useState<DataTableSort<Field>>({ field: 'name', order: 'asc' });
      const [loading, setLoading] = useState(false);
      return (
        <>
          {table({
            rows: loading ? undefined : ROWS,
            sorting: sortedBy(sort, (next) => {
              setSort(next);
              setLoading(true);
            }),
          })}
          <button
            type="button"
            onMouseDown={(event) => {
              event.preventDefault();
            }}
            onClick={() => {
              setLoading(false);
            }}
          >
            Arrive
          </button>
        </>
      );
    }
    renderIn(<Harness />);
    const select = field();

    await userEvent.selectOptions(select, 'Balance');
    expect(screen.queryByRole('table')).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Arrive' }));

    expect(screen.getByRole('table')).toBeInTheDocument();
    expect(select).toHaveFocus();
    expect(select).toHaveDisplayValue('Balance');
  });
});

describe('DataTable sort control with URL list state', () => {
  const CONFIG: ListParamsConfig<Field, { status: string }> = {
    sortFields: FIELDS,
    defaultSort: { field: 'name', order: 'asc' },
    search: 'url',
    filters: { status: oneOf(['active']) },
  };

  function List() {
    const list = useListSearchParams(CONFIG);
    return table({
      sorting: sortedBy(list.state.sort, (sort) => {
        list.update({ sort });
      }),
    });
  }

  it('reads the address, writes it, returns to page 1, and follows Back', async () => {
    const { router } = renderIn(<List />, [], '/?sort=balanceMinor&order=asc&page=3&open=x');
    expect(field()).toHaveDisplayValue('Balance');
    expect(direction()).toHaveDisplayValue('Ascending');

    await userEvent.selectOptions(direction(), 'Descending');
    expect(router.state.location.search).toBe('?sort=balanceMinor&order=desc&open=x');

    // The default sort is left out of the address.
    await userEvent.selectOptions(field(), 'Account');
    expect(router.state.location.search).toBe('?open=x');
    expect(direction()).toHaveDisplayValue('Ascending');

    await act(async () => {
      await router.navigate(-1);
    });
    expect(field()).toHaveDisplayValue('Balance');
    expect(direction()).toHaveDisplayValue('Descending');
  });
});
