import { act, fireEvent, render, screen } from '@testing-library/react';
import { useState } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { checkDateRange, type DateRangeValue } from './date-range';
import { DateRange } from './DateRange';
import { SearchInput } from './SearchInput';

describe('SearchInput', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  const box = () => screen.getByRole('searchbox', { name: 'Search customers' });
  const type = (value: string) => fireEvent.change(box(), { target: { value } });
  const wait = (ms: number) => {
    act(() => {
      vi.advanceTimersByTime(ms);
    });
  };

  it('is labelled, limited to 100 characters, and sends once after typing pauses', () => {
    const onSearch = vi.fn();
    render(<SearchInput label="Search customers" value="" onSearch={onSearch} />);

    type('la');
    wait(200);
    type('lay');
    wait(299);
    expect(onSearch).not.toHaveBeenCalled();
    wait(1);

    expect(onSearch).toHaveBeenCalledExactlyOnceWith('lay');
    expect(box()).toHaveAttribute('maxlength', '100');
  });

  it('sends at once on Enter, without sending again later', () => {
    const onSearch = vi.fn();
    render(<SearchInput label="Search customers" value="" onSearch={onSearch} />);

    type('abc');
    fireEvent.keyDown(box(), { key: 'Enter' });
    wait(1000);

    expect(onSearch).toHaveBeenCalledExactlyOnceWith('abc');
  });

  it('keeps newer typing when its own query comes back, and follows an outside change', () => {
    function Harness() {
      const [query, setQuery] = useState('start');
      return (
        <>
          <SearchInput label="Search customers" value={query} onSearch={setQuery} />
          <button
            type="button"
            onClick={() => {
              setQuery('');
            }}
          >
            Clear all
          </button>
        </>
      );
    }
    render(<Harness />);

    type('abc');
    wait(300);
    type('abcd');
    expect(box()).toHaveValue('abcd');

    fireEvent.click(screen.getByRole('button', { name: 'Clear all' }));
    wait(1000);
    expect(box()).toHaveValue('');
  });

  it('never writes to the address', () => {
    const before = window.location.href;
    render(<SearchInput label="Search customers" value="" onSearch={() => {}} />);

    type('private name');
    wait(300);

    expect(window.location.href).toBe(before);
  });
});

describe('checkDateRange', () => {
  it.each<[string, DateRangeValue, number | undefined, string]>([
    ['equal dates', { from: '2026-03-01', to: '2026-03-01' }, 366, 'valid'],
    ['an open end', { from: '2026-03-01', to: '' }, undefined, 'valid'],
    ['an open end with a limit', { from: '2026-03-01', to: '' }, 366, 'incomplete'],
    ['a half typed year', { from: '0002-03-01', to: '' }, undefined, 'incomplete'],
    ['a reversed range', { from: '2026-03-02', to: '2026-03-01' }, undefined, 'invalid'],
    ['366 inclusive days', { from: '2024-01-01', to: '2024-12-31' }, 366, 'valid'],
    ['367 inclusive days', { from: '2024-01-01', to: '2025-01-01' }, 366, 'invalid'],
  ])('treats %s as expected', (_name, value, maxDays, status) => {
    expect(checkDateRange(value, { maxDays }).status).toBe(status);
  });

  it('requires both dates when the range is required (reports)', () => {
    const rules = { maxDays: 366, required: true };
    expect(checkDateRange({ from: '2026-03-01', to: '' }, rules)).toEqual({
      status: 'invalid',
      error: 'Choose both dates.',
    });
    expect(checkDateRange({ from: '0002-03-01', to: '' }, rules).status).toBe('incomplete');
    expect(checkDateRange({ from: '2026-03-01', to: '2026-03-31' }, rules).status).toBe('valid');
  });
});

describe('DateRange', () => {
  it('applies a valid range at once and holds back an invalid one', () => {
    const onApply = vi.fn();
    render(<DateRange value={{ from: '', to: '' }} onApply={onApply} maxDays={31} />);
    const from = screen.getByLabelText('From');
    const to = screen.getByLabelText('To');

    fireEvent.change(from, { target: { value: '2026-03-10' } });
    expect(onApply).not.toHaveBeenCalled();

    fireEvent.change(to, { target: { value: '2026-03-01' } });
    expect(to).toHaveAccessibleDescription('The end date must not be before the start date.');
    expect(to).toHaveAttribute('aria-invalid', 'true');
    expect(to).toHaveValue('2026-03-01');
    expect(onApply).not.toHaveBeenCalled();

    fireEvent.change(to, { target: { value: '2026-05-01' } });
    expect(to).toHaveAccessibleDescription('Choose a range of at most 31 days.');

    fireEvent.change(to, { target: { value: '2026-03-20' } });
    expect(onApply).toHaveBeenCalledExactlyOnceWith({ from: '2026-03-10', to: '2026-03-20' });
    expect(to).not.toHaveAttribute('aria-invalid');
    expect(screen.getByRole('group', { name: 'Date range (Asia/Jerusalem)' })).toBeInTheDocument();
  });

  it('follows a range changed from outside', () => {
    const { rerender } = render(
      <DateRange value={{ from: '2026-03-01', to: '2026-03-02' }} onApply={() => {}} />,
    );

    rerender(<DateRange value={{ from: '', to: '' }} onApply={() => {}} />);

    expect(screen.getByLabelText('From')).toHaveValue('');
    expect(screen.getByLabelText('To')).toHaveValue('');
  });
});
