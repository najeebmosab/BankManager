import { act, fireEvent, render, screen, within } from '@testing-library/react';
import type { ReactElement } from 'react';
import { createMemoryRouter, RouterProvider } from 'react-router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import DataTableSection from '@/showcase/sections/40-data-table';
import DataTableStatesSection from '@/showcase/sections/41-data-table-states';

function renderSection(element: ReactElement, initial = '/') {
  const router = createMemoryRouter([{ path: '*', element }], { initialEntries: [initial] });
  render(<RouterProvider router={router} />);
  return router;
}

const wait = () => {
  act(() => {
    vi.advanceTimersByTime(700);
  });
};
const grid = () => screen.getByRole('table', { name: 'Accounts' });

describe('data table showcase', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it('loads, pages on the fake server, and keeps previous rows while updating', async () => {
    const router = renderSection(<DataTableSection />);
    expect(screen.getByText('Loading')).toBeInTheDocument();
    wait();
    expect(within(grid()).getAllByRole('rowheader')).toHaveLength(20);

    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Next page' }));
      await Promise.resolve();
    });
    expect(router.state.location.search).toBe('?page=2');
    expect(screen.getByRole('region', { name: 'Accounts' })).toHaveAttribute('aria-busy', 'true');
    expect(screen.getByText(/showing previous rows/)).toBeInTheDocument();
    wait();

    expect(screen.queryByText(/showing previous rows/)).not.toBeInTheDocument();
    expect(screen.getByRole('navigation', { name: 'Pagination' })).toHaveTextContent('21–40 of 63');
  });

  it('shows no results for an address that matches nothing, and the error scenario', () => {
    renderSection(<DataTableSection />, '/?search=NOTHING');
    wait();
    expect(screen.getByRole('heading', { name: 'No matching results' })).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Server fails' }));
    wait();
    expect(screen.getByText('req_sample_accounts')).toBeInTheDocument();
  });

  it('sorts from the record list control through the address and the fake server', async () => {
    const router = renderSection(<DataTableSection />, '/?page=2');
    wait();
    const field = screen.getByRole('combobox', { name: 'Sort by' });
    expect(field).toHaveDisplayValue('Opened');

    await act(async () => {
      fireEvent.change(field, { target: { value: 'balanceMinor' } });
      await Promise.resolve();
    });
    expect(router.state.location.search).toBe('?sort=balanceMinor&order=asc');
    expect(screen.getByText(/showing previous rows/)).toBeInTheDocument();
    wait();
    await act(async () => {
      fireEvent.change(screen.getByRole('combobox', { name: 'Direction' }), {
        target: { value: 'desc' },
      });
      await Promise.resolve();
    });
    wait();

    expect(router.state.location.search).toBe('?sort=balanceMinor&order=desc');
    expect(within(grid()).getAllByRole('row')[1]).toHaveTextContent('10,000,000.00');
  });

  it('sorts the narrow example of the states section', () => {
    renderSection(<DataTableStatesSection />);
    const records = () =>
      within(screen.getByRole('list', { name: 'Narrow entries' })).getAllByRole('listitem');
    const control = within(screen.getByRole('group', { name: 'Narrow entries sorting' }));

    expect(records()[0]).toHaveTextContent('Another sample action');
    fireEvent.change(control.getByRole('combobox', { name: 'Direction' }), {
      target: { value: 'desc' },
    });
    expect(records()[0]).toHaveTextContent('Sample action');
    expect(records()[0]).not.toHaveTextContent('Another');
  });

  it('renders every static state', () => {
    renderSection(<DataTableStatesSection />);

    for (const name of ['Sample entries', 'Updating entries']) {
      expect(screen.getByRole('table', { name })).toBeInTheDocument();
    }
    for (const name of [
      'No entries yet',
      'No matching results',
      'Failed entries could not be loaded',
      'This page has no rows',
    ]) {
      expect(screen.getAllByRole('heading', { name }).length).toBeGreaterThan(0);
    }
  });
});
