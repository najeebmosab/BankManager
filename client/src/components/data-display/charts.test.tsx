import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { formatCount, formatMoney } from '@/lib/money';
import { BarChart } from './BarChart';
import { axisMaximum, shareOf } from './chart-series';
import { Distribution } from './Distribution';

const points = (count: number) =>
  Array.from({ length: count }, (_, index) => ({
    date: `2026-11-${String(index + 1).padStart(2, '0')}`,
    values: { deposits: (index + 1) * 1_000, transfers: index % 2 ? 0 : 250 },
  }));

const SERIES = [
  { key: 'deposits', label: 'Deposits', tone: 'deposit' },
  { key: 'transfers', label: 'Transfers', tone: 'transfer' },
] as const;

describe('BarChart', () => {
  it('names the drawing with its period and highest value, and draws one bar per value', () => {
    const { container } = render(
      <BarChart title="Daily amounts" series={SERIES} points={points(7)} format={formatMoney} />,
    );
    expect(
      screen.getByRole('img', {
        name: 'Daily amounts, 01 Nov 2026 to 07 Nov 2026. Highest daily value: ₪70.00, deposits on 07 Nov 2026. Every value is listed in the table below the chart.',
      }),
    ).toBeInTheDocument();
    expect(container.querySelectorAll('[data-series="deposits"]')).toHaveLength(7);
    expect(container.querySelectorAll('[data-series="transfers"]')).toHaveLength(7);
    // The legend names every series; the marks are decorative.
    expect(screen.getByRole('list')).toHaveTextContent('DepositsTransfers');
  });

  it('uses the given summary and lists every value in its table', async () => {
    render(
      <BarChart
        title="Daily amounts"
        series={SERIES}
        points={points(30)}
        format={formatMoney}
        summary="Period total: ₪465.00."
      />,
    );
    expect(screen.getByRole('img', { name: /Period total: ₪465\.00\./ })).toBeInTheDocument();

    await userEvent.click(screen.getByText('View as table'));
    const table = screen.getByRole('table', { name: 'Daily amounts' });
    const rows = within(table).getAllByRole('row').slice(1);
    expect(rows).toHaveLength(30);
    for (const [index, row] of rows.entries()) {
      expect(within(row).getByRole('rowheader')).toHaveTextContent(
        `${String(index + 1).padStart(2, '0')} Nov 2026`,
      );
      expect(
        within(row)
          .getAllByRole('cell')
          .map((cell) => cell.textContent),
      ).toEqual([formatMoney((index + 1) * 1_000), formatMoney(index % 2 ? 0 : 250)]);
    }
    expect(screen.getByRole('region', { name: 'Daily amounts data' })).toHaveAttribute(
      'tabindex',
      '0',
    );
  });

  it('labels the axis at zero, half, and the maximum, with an even maximum for small counts', () => {
    render(
      <BarChart
        title="New customers per day"
        series={[{ key: 'count', label: 'New customers', tone: 'deposit' }]}
        points={[
          { date: '2026-11-01', values: { count: 3 } },
          { date: '2026-11-02', values: { count: 0 } },
        ]}
        format={formatCount}
      />,
    );
    const axis = screen.getByRole('img').firstElementChild;
    expect(axis?.textContent).toBe('420');
    expect(axisMaximum(0)).toBe(2);
    expect(axisMaximum(7)).toBe(8);
    expect(axisMaximum(12)).toBe(12);
  });

  it('labels about seven dates of a long series', () => {
    const { container } = render(
      <BarChart title="Daily amounts" series={SERIES} points={points(30)} format={formatMoney} />,
    );
    const labels = [...container.querySelectorAll('[data-series="deposits"]')]
      .map((bar) => bar.parentElement?.nextElementSibling?.textContent ?? '')
      .filter((text) => text !== '');
    // Every fifth date, and the last seven for narrow containers (hidden on wide ones).
    expect(labels.slice(0, 5)).toEqual(['01 Nov', '06 Nov', '11 Nov', '16 Nov', '21 Nov']);
    expect(labels).toContain('30 Nov');
  });
});

describe('Distribution', () => {
  it('lists each value and its share as text', () => {
    render(
      <Distribution
        label="Customers by status"
        items={[
          { label: 'Active', value: 23, display: '23', tone: 'success' },
          { label: 'Suspended', value: 2, display: '2', tone: 'warning' },
          { label: 'Inactive', value: 1, display: '1', tone: 'neutral' },
        ]}
      />,
    );
    expect(
      screen.getByRole('img', {
        name: 'Customers by status: Active 23, 88%; Suspended 2, 8%; Inactive 1, 4%',
      }),
    ).toBeInTheDocument();
    expect(screen.getAllByRole('listitem').map((item) => item.textContent)).toEqual([
      'Active2388%',
      'Suspended28%',
      'Inactive14%',
    ]);
  });

  it('shows zero shares and draws no part when nothing is counted', () => {
    render(
      <Distribution
        label="Balances"
        items={[
          { label: 'Current', value: 0, display: '₪0.00', tone: 'primary' },
          { label: 'Savings', value: 0, display: '₪0.00', tone: 'info' },
        ]}
      />,
    );
    expect(screen.getByRole('img').childElementCount).toBe(0);
    expect(screen.getAllByText('0%')).toHaveLength(2);
    expect(shareOf(1, 3)).toBe(33);
  });
});
