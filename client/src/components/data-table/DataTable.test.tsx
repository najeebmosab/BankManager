import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { type ReactNode, useState } from 'react';
import { createMemoryRouter, RouterProvider } from 'react-router';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { PermissionContext, type PermissionKey } from '@/lib/permissions';
import { ClippedCell, CountCell, DateCell, DateTimeCell, MoneyCell, TextCell } from './cells';
import { DataTable, type DataTableProps } from './DataTable';
import { createDataTableColumns, type DataTableSort, NUMERIC_COLUMN } from './data-table-features';

class ResizeObserverStub {
  observe = vi.fn();
  unobserve = vi.fn();
  disconnect = vi.fn();
}
vi.stubGlobal('ResizeObserver', ResizeObserverStub);

afterEach(() => {
  window.getSelection()?.removeAllRanges();
});

interface Row {
  id: string;
  name: string;
  owner: string | null;
  status: string;
  balanceMinor: number;
}

type Field = 'name' | 'balanceMinor';

const ROWS: readonly Row[] = [
  { id: 'r-2', name: 'Zulu', owner: 'Sample Owner', status: 'Active', balanceMinor: 500 },
  { id: 'r-1', name: 'Alpha', owner: null, status: 'Frozen', balanceMinor: 123_456 },
];

const column = createDataTableColumns<Row>();
const columns = column.columns([
  column.accessor('name', { header: 'Account' }),
  column.accessor('owner', {
    header: 'Owner',
    meta: { priority: 2, recordOrder: 2, permissions: ['customers.view'] },
    cell: (info) => <TextCell value={info.getValue()} />,
  }),
  column.accessor('status', { header: 'Status', meta: { record: 'badge' } }),
  column.accessor('balanceMinor', {
    header: 'Balance',
    meta: { ...NUMERIC_COLUMN, priority: 3, recordOrder: 1 },
    sortDescFirst: true,
    cell: (info) => <MoneyCell minor={info.getValue()} />,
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

function renderIn(ui: ReactNode, granted: PermissionKey[] = ['customers.view']) {
  const router = createMemoryRouter([
    {
      path: '*',
      element: <PermissionContext value={new Set(granted)}>{ui}</PermissionContext>,
    },
  ]);
  return { router, ...render(<RouterProvider router={router} />) };
}

const grid = () => screen.getByRole('table', { name: 'Accounts' });
const records = () => screen.getByRole('list', { name: 'Accounts' });
const header = (name: string) => within(grid()).getByRole('columnheader', { name });
const firstColumn = () =>
  within(grid())
    .getAllByRole('rowheader')
    .map((cell) => cell.textContent);

describe('DataTable structure', () => {
  it('is a captioned native table in a named, focusable scroll region', () => {
    renderIn(table());

    const region = screen.getByRole('region', { name: 'Accounts' });
    expect(region).toHaveAttribute('tabindex', '0');
    expect(region).not.toHaveAttribute('aria-busy');
    expect(within(region).getByRole('table', { name: 'Accounts' })).toBe(grid());
    expect(within(grid()).getAllByRole('columnheader')).toHaveLength(4);
    expect(within(grid()).queryByRole('button')).not.toBeInTheDocument();
    expect(within(grid()).queryByRole('link')).not.toBeInTheDocument();
  });

  it('keeps the server order and renders every row it is given', () => {
    renderIn(
      table({
        sorting: {
          fields: ['name', 'balanceMinor'],
          value: { field: 'name', order: 'asc' },
          onChange: vi.fn(),
        },
        pagination: {
          page: 2,
          pageSize: 20,
          total: 22,
          onPageChange: vi.fn(),
          onPageSizeChange: vi.fn(),
        },
      }),
    );

    expect(firstColumn()).toEqual(['Zulu', 'Alpha']);
    expect(screen.getByRole('navigation', { name: 'Pagination' })).toHaveTextContent('21–22 of 22');
  });

  it('uses the given row identifier, so a row keeps its element when rows move', async () => {
    function Harness() {
      const [rows, setRows] = useState(ROWS);
      return (
        <>
          <button
            type="button"
            onClick={() => {
              setRows([...ROWS].reverse());
            }}
          >
            Reorder
          </button>
          {table({ rows })}
        </>
      );
    }
    renderIn(<Harness />);
    const row = () => within(grid()).getByRole('rowheader', { name: 'Zulu' }).closest('tr');
    const before = row();

    await userEvent.click(screen.getByRole('button', { name: 'Reorder' }));

    expect(firstColumn()).toEqual(['Alpha', 'Zulu']);
    expect(row()).toBe(before);
  });

  it('marks column priorities and right-aligns numeric columns', () => {
    renderIn(table());

    expect(header('Account').className).not.toMatch(/table:hidden/);
    expect(header('Owner')).toHaveClass('@max-[62rem]/table:hidden');
    expect(header('Balance')).toHaveClass('@max-[80rem]/table:hidden', 'text-right');
    expect(within(grid()).getByRole('cell', { name: '₪1,234.56' })).toHaveClass(
      'text-right',
      'tabular-nums',
      '@max-[80rem]/table:hidden',
    );
  });

  it('renders every column in the record list from the same definitions', () => {
    renderIn(table());

    const [first, second] = within(records()).getAllByRole('listitem');
    expect(first).toHaveTextContent('Zulu');
    expect(first).toHaveTextContent('Status: Active');
    expect(
      within(first ?? records())
        .getAllByRole('term')
        .map((term) => term.textContent),
    ).toEqual(['Balance', 'Owner']);
    expect(second).toHaveTextContent('₪1,234.56');
    expect(second).toHaveTextContent('—');
  });

  it('leaves out a column without its permission in both variants', () => {
    renderIn(table(), []);

    expect(within(grid()).queryByRole('columnheader', { name: 'Owner' })).not.toBeInTheDocument();
    expect(screen.queryByText('Sample Owner')).not.toBeInTheDocument();
    expect(screen.queryByText('Owner')).not.toBeInTheDocument();
  });
});

describe('DataTable sorting', () => {
  function Harness({ onSort }: { onSort: (sort: DataTableSort<Field>) => void }) {
    const [sort, setSort] = useState<DataTableSort<Field>>({ field: 'name', order: 'asc' });
    return table({
      sorting: {
        fields: ['name', 'balanceMinor'],
        value: sort,
        onChange: (next) => {
          onSort(next);
          setSort(next);
        },
      },
    });
  }

  it('offers buttons only for allowlisted columns and states the sort with aria-sort', () => {
    renderIn(<Harness onSort={vi.fn()} />);

    expect(
      within(grid())
        .getAllByRole('button')
        .map((button) => button.textContent),
    ).toEqual(['Account', 'Balance']);
    expect(header('Account')).toHaveAttribute('aria-sort', 'ascending');
    expect(header('Balance')).not.toHaveAttribute('aria-sort');
    expect(header('Status')).not.toHaveAttribute('aria-sort');
  });

  it('reports the request from the keyboard, never removing or reordering', async () => {
    const onSort = vi.fn();
    renderIn(<Harness onSort={onSort} />);
    const account = within(grid()).getByRole('button', { name: 'Account' });

    account.focus();
    await userEvent.keyboard('{Enter}');
    expect(onSort).toHaveBeenLastCalledWith({ field: 'name', order: 'desc' });
    expect(header('Account')).toHaveAttribute('aria-sort', 'descending');
    await userEvent.keyboard(' ');
    expect(onSort).toHaveBeenLastCalledWith({ field: 'name', order: 'asc' });
    expect(account).toHaveFocus();

    // `sortDescFirst` on the column decides its first direction.
    await userEvent.click(within(grid()).getByRole('button', { name: 'Balance' }));
    expect(onSort).toHaveBeenLastCalledWith({ field: 'balanceMinor', order: 'desc' });
    expect(header('Balance')).toHaveAttribute('aria-sort', 'descending');
    expect(header('Account')).not.toHaveAttribute('aria-sort');
    expect(firstColumn()).toEqual(['Zulu', 'Alpha']);
    expect(onSort).toHaveBeenCalledTimes(3);
  });

  it('shows only what the caller passes: no second copy of the sort', async () => {
    const onChange = vi.fn();
    renderIn(
      table({
        sorting: { fields: ['name'], value: { field: 'name', order: 'asc' }, onChange },
      }),
    );

    await userEvent.click(within(grid()).getByRole('button', { name: 'Account' }));

    expect(onChange).toHaveBeenCalledExactlyOnceWith({ field: 'name', order: 'desc' });
    expect(header('Account')).toHaveAttribute('aria-sort', 'ascending');
  });
});

describe('DataTable row link', () => {
  const linked: Overrides = {
    getRowLink: (row) => (row.id === 'r-2' ? { to: `/accounts/${row.id}` } : undefined),
  };

  it('puts a named link in the first column of both variants, for the keyboard', async () => {
    const { router } = renderIn(table(linked));
    const link = within(grid()).getByRole('link', { name: 'Zulu' });

    expect(within(records()).getByRole('link', { name: 'Zulu' })).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'Alpha' })).not.toBeInTheDocument();
    link.focus();
    await userEvent.keyboard('{Enter}');

    expect(router.state.location.pathname).toBe('/accounts/r-2');
  });

  it('follows the link on a plain click anywhere on the row', async () => {
    const { router } = renderIn(table(linked));

    await userEvent.click(within(grid()).getByRole('cell', { name: 'Active' }));

    expect(router.state.location.pathname).toBe('/accounts/r-2');
  });

  it('ignores rows without a link, modified clicks, and selected text', async () => {
    const { router } = renderIn(table(linked));
    const user = userEvent.setup();
    const cell = within(grid()).getByRole('cell', { name: 'Active' });

    await user.click(within(grid()).getByRole('cell', { name: 'Frozen' }));
    await user.keyboard('{Control>}');
    await user.click(cell);
    await user.keyboard('{/Control}{Shift>}');
    await user.click(cell);
    await user.keyboard('{/Shift}');
    await user.pointer({ keys: '[MouseRight]', target: cell });
    window.getSelection()?.selectAllChildren(cell);
    expect(window.getSelection()?.toString()).toBe('Active');
    cell.click();

    expect(router.state.location.pathname).toBe('/');
  });
});

describe('DataTable row actions', () => {
  const actions = (onFreeze = vi.fn()): Overrides => ({
    getRowLink: (row) => ({ to: `/accounts/${row.id}` }),
    rowActions: {
      label: (row) => `Actions for ${row.name}`,
      items: (row) =>
        row.status === 'Active'
          ? [
              {
                id: 'freeze',
                label: 'Freeze',
                permissions: ['accounts.freeze'],
                onSelect: onFreeze,
              },
            ]
          : [],
    },
  });

  it('has a named menu only on rows with a permitted action, and never navigates', async () => {
    const onFreeze = vi.fn();
    const { router } = renderIn(table(actions(onFreeze)), ['accounts.freeze']);
    expect(header('Actions')).toBeInTheDocument();
    expect(
      within(grid()).queryByRole('button', { name: 'Actions for Alpha' }),
    ).not.toBeInTheDocument();
    const trigger = within(grid()).getByRole('button', { name: 'Actions for Zulu' });

    await userEvent.click(trigger.closest('td') ?? trigger);
    await userEvent.click(trigger);
    await userEvent.click(await screen.findByRole('menuitem', { name: 'Freeze' }));

    expect(onFreeze).toHaveBeenCalledOnce();
    expect(router.state.location.pathname).toBe('/');
  });

  it('works from the keyboard', async () => {
    const onFreeze = vi.fn();
    renderIn(table(actions(onFreeze)), ['accounts.freeze']);

    within(grid()).getByRole('button', { name: 'Actions for Zulu' }).focus();
    await userEvent.keyboard('{Enter}');
    await screen.findByRole('menuitem', { name: 'Freeze' });
    await userEvent.keyboard('{Enter}');

    expect(onFreeze).toHaveBeenCalledOnce();
  });

  it('has no actions column and no trigger when no action is permitted', () => {
    renderIn(table(actions()), []);

    expect(within(grid()).queryByRole('columnheader', { name: 'Actions' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Actions for/ })).not.toBeInTheDocument();
  });
});

describe('DataTable states', () => {
  const page = (overrides: { page?: number; total: number; onPageChange?: () => void }) => ({
    page: 1,
    pageSize: 20 as const,
    onPageChange: vi.fn(),
    onPageSizeChange: vi.fn(),
    ...overrides,
  });

  it('shows a skeleton until the first rows arrive, without pagination', () => {
    renderIn(table({ rows: undefined, skeletonRows: 3, pagination: page({ total: 0 }) }));

    expect(screen.getByText('Loading')).toBeInTheDocument();
    expect(document.querySelectorAll('[data-skeleton-item]')).toHaveLength(3);
    expect(screen.queryByRole('table')).not.toBeInTheDocument();
    expect(screen.queryByRole('navigation', { name: 'Pagination' })).not.toBeInTheDocument();
  });

  it('keeps the previous rows while updating and marks them', () => {
    renderIn(table({ updating: true }));

    expect(firstColumn()).toEqual(['Zulu', 'Alpha']);
    expect(screen.getByRole('region', { name: 'Accounts' })).toHaveAttribute('aria-busy', 'true');
    expect(records()).toHaveAttribute('aria-busy', 'true');
  });

  it('does not claim emptiness while a result is on its way', () => {
    renderIn(table({ rows: [], updating: true }));

    expect(screen.getByText('Loading')).toBeInTheDocument();
    expect(screen.queryByText('No accounts yet')).not.toBeInTheDocument();
  });

  it('shows the empty state with its actions', () => {
    renderIn(
      table({
        rows: [],
        pagination: page({ total: 0 }),
        empty: {
          title: 'No accounts yet',
          description: 'Nothing has been opened.',
          actions: <button type="button">Open account</button>,
        },
      }),
    );

    expect(screen.getByRole('heading', { name: 'No accounts yet' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Open account' })).toBeInTheDocument();
    expect(screen.queryByRole('navigation', { name: 'Pagination' })).not.toBeInTheDocument();
  });

  it('shows and announces no matching results, with clearing', async () => {
    const onClear = vi.fn();
    renderIn(table({ rows: [], noResults: { onClear } }));

    expect(screen.getByRole('heading', { name: 'No matching results' })).toBeInTheDocument();
    expect(screen.getByRole('status')).toHaveTextContent('No matching results');
    expect(screen.queryByText('No accounts yet')).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Clear search and filters' }));

    expect(onClear).toHaveBeenCalledOnce();
  });

  it('offers the way back from a page beyond the end', async () => {
    const onPageChange = vi.fn();
    renderIn(
      table({
        rows: [],
        noResults: { onClear: vi.fn() },
        pagination: page({ page: 9, total: 35, onPageChange }),
      }),
    );

    expect(screen.queryByText('No matching results')).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Go to page 2' }));

    expect(onPageChange).toHaveBeenCalledExactlyOnceWith(2);
  });

  it('replaces the rows with an error that has the request ID and a retry', async () => {
    const onRetry = vi.fn();
    renderIn(table({ error: { requestId: 'req_test_1', onRetry } }));

    const alert = screen.getByRole('alert');
    expect(alert).toHaveTextContent('Accounts could not be loaded');
    expect(screen.getByText('req_test_1')).toBeInTheDocument();
    expect(screen.queryByRole('table')).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Try again' }));

    expect(onRetry).toHaveBeenCalledOnce();
  });

  it('shows a retry in progress', () => {
    renderIn(table({ error: { onRetry: vi.fn(), retrying: true, title: 'Custom title' } }));

    expect(screen.getByRole('heading', { name: 'Custom title' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Trying again…' })).toHaveAttribute(
      'aria-busy',
      'true',
    );
  });
});

describe('cells', () => {
  it('formats values and shows an em dash for empty ones', () => {
    const { container } = render(
      <ul>
        {[
          <TextCell value="" />,
          <TextCell value={null} />,
          <MoneyCell minor={null} />,
          <CountCell value={undefined} />,
          <DateCell iso={null} />,
          <DateTimeCell iso={undefined} />,
          <ClippedCell value={null} />,
          <MoneyCell minor={0} />,
          <CountCell value={1_234_567} />,
          <DateCell iso="2026-11-27T12:05:00Z" />,
          <DateTimeCell iso="2026-11-27T12:05:00Z" />,
          <ClippedCell value="A long synthetic value" />,
        ].map((cell, index) => (
          <li key={index}>{cell}</li>
        ))}
      </ul>,
    );

    expect([...container.querySelectorAll('li')].map((item) => item.textContent)).toEqual([
      ...Array.from({ length: 7 }, () => '—'),
      '₪0.00',
      '1,234,567',
      '27 Nov 2026',
      '27 Nov 2026, 14:05',
      'A long synthetic value',
    ]);
    expect(screen.getByTitle('A long synthetic value')).toBeInTheDocument();
  });
});
