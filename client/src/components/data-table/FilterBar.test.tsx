import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { defineSelectFilter, type SelectFilter } from './filter-bar';
import { FilterBar, type FilterBarProps } from './FilterBar';

type Status = 'active' | 'frozen';

const statusFilter = (
  value: Status | undefined,
  onChange: (value: Status | undefined) => void,
): SelectFilter =>
  defineSelectFilter({
    id: 'status',
    label: 'Status',
    allLabel: 'All statuses',
    options: [
      { value: 'active', label: 'Active' },
      { value: 'frozen', label: 'Frozen' },
    ],
    value,
    onChange,
  });

function setup(props: Partial<FilterBarProps> = {}) {
  const onClearAll = vi.fn();
  const view = render(<FilterBar onClearAll={onClearAll} {...props} />);
  return { onClearAll, ...view };
}

const choose = async (option: string) => {
  await userEvent.selectOptions(screen.getByRole('combobox', { name: 'Status' }), option);
};

describe('FilterBar', () => {
  it('has search and labelled selects, and no chips or status line text when idle', () => {
    setup({
      search: { label: 'Search accounts', value: '', onSearch: vi.fn() },
      filters: [statusFilter(undefined, vi.fn())],
    });

    expect(screen.getByRole('searchbox', { name: 'Search accounts' })).toBeInTheDocument();
    expect(screen.getByRole('combobox', { name: 'Status' })).toHaveDisplayValue('All statuses');
    expect(screen.queryByRole('group', { name: 'Active filters' })).not.toBeInTheDocument();
    expect(screen.getByRole('status')).toBeEmptyDOMElement();
  });

  it('announces updating in a region that was already there', () => {
    const { rerender } = setup();
    const status = screen.getByRole('status');

    rerender(<FilterBar onClearAll={vi.fn()} updating />);

    expect(screen.getByRole('status')).toBe(status);
    expect(status).toHaveTextContent('Updating results — showing previous rows');
  });

  it('reports a chosen value with its type, and "all" as no filter', async () => {
    const onChange = vi.fn();
    function Harness() {
      const [value, setValue] = useState<Status>();
      return (
        <FilterBar
          onClearAll={vi.fn()}
          filters={[
            statusFilter(value, (next) => {
              onChange(next);
              setValue(next);
            }),
          ]}
        />
      );
    }
    render(<Harness />);

    await choose('Frozen');
    expect(onChange).toHaveBeenLastCalledWith('frozen');
    expect(
      screen.getByRole('button', { name: 'Remove filter Status: Frozen' }),
    ).toBeInTheDocument();
    await choose('All statuses');

    expect(onChange).toHaveBeenLastCalledWith(undefined);
    expect(screen.queryByRole('group', { name: 'Active filters' })).not.toBeInTheDocument();
  });

  it('removes one chip, keeping focus among the filters', async () => {
    const onStatus = vi.fn();
    const onCustomer = vi.fn();
    setup({
      filters: [statusFilter('active', onStatus)],
      chips: [{ id: 'customer', label: 'Customer: CUS-1', onRemove: onCustomer }],
    });
    const chips = within(screen.getByRole('group', { name: 'Active filters' }));

    await userEvent.click(chips.getByRole('button', { name: 'Remove filter Status: Active' }));
    expect(onStatus).toHaveBeenCalledExactlyOnceWith(undefined);
    expect(chips.getByRole('button', { name: 'Remove filter Customer: CUS-1' })).toHaveFocus();
    await userEvent.keyboard('{Enter}');
    expect(onCustomer).toHaveBeenCalledOnce();
  });

  it('keeps focus in the bar after the only chip and after "Clear all"', async () => {
    const onRemove = vi.fn();
    const { onClearAll } = setup({ chips: [{ id: 'c', label: 'Customer: CUS-1', onRemove }] });
    const bar = screen.getByRole('group', { name: 'Search and filters' });

    await userEvent.click(screen.getByRole('button', { name: /Remove filter/ }));
    expect(bar).toHaveFocus();
    await userEvent.click(screen.getByRole('button', { name: 'Clear all' }));

    expect(onClearAll).toHaveBeenCalledOnce();
    expect(bar).toHaveFocus();
  });

  it('opens the narrow-screen panel from a button that counts active filters', async () => {
    setup({ filters: [statusFilter('active', vi.fn())] });
    const toggle = screen.getByRole('button', { name: 'Filters (1)' });
    const panel = document.getElementById(toggle.getAttribute('aria-controls') ?? '');

    expect(toggle).toHaveClass('md:hidden');
    expect(toggle).toHaveAttribute('aria-expanded', 'false');
    expect(panel).toHaveClass('max-md:hidden');
    expect(panel).toContainElement(screen.getByRole('combobox', { name: 'Status' }));
    await userEvent.click(toggle);

    expect(toggle).toHaveAttribute('aria-expanded', 'true');
    expect(panel).not.toHaveClass('max-md:hidden');
  });

  it('keeps search outside the panel and omits the button without filters', () => {
    setup({ search: { label: 'Search accounts', value: '', onSearch: vi.fn() } });

    expect(screen.queryByRole('button', { name: /Filters/ })).not.toBeInTheDocument();
  });

  it('shows date chips that clear one end', async () => {
    const onApply = vi.fn();
    setup({ dateRange: { value: { from: '2026-11-01', to: '2026-11-27' }, onApply } });

    expect(
      screen.getByRole('button', { name: 'Remove filter To: 27 Nov 2026' }),
    ).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Remove filter From: 01 Nov 2026' }));

    expect(onApply).toHaveBeenCalledExactlyOnceWith({ from: '', to: '2026-11-27' });
  });

  it('has no date chips where a complete range is required', () => {
    setup({
      dateRange: {
        value: { from: '2026-11-01', to: '2026-11-27' },
        onApply: vi.fn(),
        maxDays: 366,
      },
    });

    expect(screen.queryByRole('button', { name: /Remove filter/ })).not.toBeInTheDocument();
  });
});

describe('FilterBar clearing', () => {
  it('cancels search text that was typed but not yet applied', async () => {
    const onSearch = vi.fn();
    setup({
      search: { label: 'Search accounts', value: '', onSearch, delayMs: 1_000 },
      filters: [statusFilter('active', vi.fn())],
    });
    const box = screen.getByRole('searchbox', { name: 'Search accounts' });
    await userEvent.type(box, 'ACC');

    await userEvent.click(screen.getByRole('button', { name: 'Clear all' }));
    await new Promise((resolve) => setTimeout(resolve, 1_100));

    expect(onSearch).not.toHaveBeenCalled();
    expect(screen.getByRole('searchbox', { name: 'Search accounts' })).toHaveValue('');
  });
});
