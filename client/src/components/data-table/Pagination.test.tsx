import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { getPageCount } from './page-size';
import { Pagination, type PaginationProps } from './Pagination';

function setup(props: Partial<PaginationProps> = {}) {
  const onPageChange = vi.fn();
  const onPageSizeChange = vi.fn();
  render(
    <Pagination
      page={1}
      pageSize={20}
      total={1_234}
      onPageChange={onPageChange}
      onPageSizeChange={onPageSizeChange}
      {...props}
    />,
  );
  return {
    onPageChange,
    onPageSizeChange,
    nav: screen.getByRole('navigation', { name: 'Pagination' }),
    previous: screen.getByRole('button', { name: 'Previous page' }),
    next: screen.getByRole('button', { name: 'Next page' }),
  };
}

describe('Pagination', () => {
  it('shows the range and page, and blocks "previous" on the first page', async () => {
    const { nav, previous, next, onPageChange } = setup();

    expect(nav).toHaveTextContent('1–20 of 1,234');
    expect(nav).toHaveTextContent('Page 1 of 62');
    expect(previous).toHaveAttribute('aria-disabled', 'true');
    expect(next).not.toHaveAttribute('aria-disabled');
    await userEvent.click(previous);
    expect(onPageChange).not.toHaveBeenCalled();
    await userEvent.click(next);
    expect(onPageChange).toHaveBeenCalledExactlyOnceWith(2);
  });

  it('ends the range at the total and keeps focus on the blocked "next" button', async () => {
    const { nav, previous, next, onPageChange } = setup({ page: 62 });

    expect(nav).toHaveTextContent('1,221–1,234 of 1,234');
    next.focus();
    await userEvent.keyboard('{Enter}');
    expect(onPageChange).not.toHaveBeenCalled();
    expect(next).toHaveFocus();
    await userEvent.click(previous);
    expect(onPageChange).toHaveBeenCalledExactlyOnceWith(61);
  });

  it('handles an empty list', () => {
    const { nav, previous, next } = setup({ total: 0 });

    expect(nav).toHaveTextContent('0 of 0');
    expect(nav).toHaveTextContent('Page 1 of 1');
    expect(previous).toHaveAttribute('aria-disabled', 'true');
    expect(next).toHaveAttribute('aria-disabled', 'true');
  });

  it('goes to the last page from beyond the end', async () => {
    const { nav, previous, next, onPageChange } = setup({ page: 9, total: 35 });

    expect(nav).toHaveTextContent('0 of 35');
    expect(nav).toHaveTextContent('Past the last page');
    expect(next).toHaveAttribute('aria-disabled', 'true');
    await userEvent.click(previous);
    expect(onPageChange).toHaveBeenCalledExactlyOnceWith(2);
  });

  it.each([0, -3, 1.5, Number.NaN])('treats the page %s as the first', (page) => {
    const { nav } = setup({ page, total: 35 });

    expect(nav).toHaveTextContent('1–20 of 35');
  });

  it('offers 20, 50, and 100 rows per page', async () => {
    const { onPageSizeChange } = setup();
    const select = screen.getByRole('combobox', { name: 'Rows per page' });
    expect(select).toHaveDisplayValue('20');

    expect(
      within(select)
        .getAllByRole('option')
        .map((option) => option.textContent),
    ).toEqual(['20', '50', '100']);
    await userEvent.selectOptions(select, '100');

    expect(onPageSizeChange).toHaveBeenCalledExactlyOnceWith(100);
  });

  it('counts at least one page', () => {
    expect([0, 20, 21].map((total) => getPageCount(total, 20))).toEqual([1, 1, 2]);
    expect(getPageCount(Number.NaN, 20)).toBe(1);
    expect(getPageCount(10, 0)).toBe(1);
  });
});
