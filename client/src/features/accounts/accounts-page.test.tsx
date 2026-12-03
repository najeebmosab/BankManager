import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import type { PermissionKey } from '@/lib/permissions';
import { refusal } from '@/test/session';
import {
  accountDto,
  accountId,
  accountWithoutCustomerDto,
  adminApi,
  id,
  list,
  preloadAccountPages,
  renderApp,
  rowOf,
  stubLayout,
  table,
} from './testing/account-test-kit';

beforeAll(preloadAccountPages);

beforeEach(() => {
  stubLayout();
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

const ROWS = [
  accountDto(1),
  accountDto(2, { status: 'frozen', accountType: 'current' }),
  accountDto(3, { status: 'closed', balanceMinor: 0, closedAt: '2026-11-30T10:00:00.000Z' }),
];

function listApi(permissions?: readonly PermissionKey[], rows: readonly unknown[] = ROWS) {
  return adminApi(permissions, { 'GET /accounts': () => list(rows) });
}

async function menuItemsOf(accountNumber: string) {
  await userEvent.click(
    within(table('Accounts')).getByRole('button', {
      name: `Actions for account ${accountNumber}`,
    }),
  );
  const menu = await screen.findByRole('menu');
  const items = within(menu)
    .getAllByRole('menuitem')
    .map((item) => item.textContent);
  await userEvent.keyboard('{Escape}');
  return items;
}

const columnNames = () =>
  within(table('Accounts'))
    .getAllByRole('columnheader')
    .map((header) => header.textContent.trim())
    .filter((name) => name !== '');

describe('ACC-01 account list', () => {
  it('requests the first page, newest first, and shows holder, status, and balance', async () => {
    const admin = listApi();
    renderApp('/accounts', admin);

    expect(await screen.findByRole('heading', { level: 1, name: 'Accounts' })).toBeInTheDocument();
    await screen.findByRole('table', { name: 'Accounts' });
    expect(admin.sent('GET /accounts')[0]?.query.toString()).toBe(
      'page=1&pageSize=20&sort=createdAt&order=desc',
    );
    expect(columnNames()).toEqual(
      expect.arrayContaining(['Account', 'Customer', 'Type', 'Status', 'Opened', 'Balance']),
    );
    const row = rowOf('Accounts', 'ACC-TEST0001');
    expect(within(row).getByText('Given7 Family7')).toBeInTheDocument();
    expect(within(row).getByText('₪1,250.00')).toBeInTheDocument();
    expect(within(row).getByRole('link', { name: /ACC-TEST0001/ })).toHaveAttribute(
      'href',
      `/accounts/${accountId(1)}`,
    );
    expect(within(rowOf('Accounts', 'ACC-TEST0002')).getByText('Frozen')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Open account' })).toBeInTheDocument();
    // No date filter: API-16 has none (Q-02).
    expect(screen.queryByRole('group', { name: /Asia\/Jerusalem/ })).not.toBeInTheDocument();
  });

  it('shows no customer column, no Open account, and requests no customer data without customers.view', async () => {
    const admin = listApi(['accounts.view', 'accounts.create'], [accountWithoutCustomerDto(1)]);
    renderApp('/accounts', admin);
    await screen.findByRole('table', { name: 'Accounts' });

    expect(columnNames()).not.toContain('Customer');
    expect(screen.queryByRole('button', { name: 'Open account' })).not.toBeInTheDocument();
    expect(admin.requests.some(({ path }) => path.startsWith('/customers'))).toBe(false);
  });

  it('offers lifecycle actions by status and permission, and never a money action', async () => {
    renderApp('/accounts', listApi());
    await screen.findByRole('table', { name: 'Accounts' });

    expect(await menuItemsOf('ACC-TEST0001')).toEqual(['View details', 'Freeze', 'Close account']);
    expect(await menuItemsOf('ACC-TEST0002')).toEqual(['View details', 'Unfreeze']);
    // A closed account is permanent: only its details.
    expect(await menuItemsOf('ACC-TEST0003')).toEqual(['View details']);
    expect(screen.queryByText(/Deposit|Withdraw|Transfer/)).not.toBeInTheDocument();
  });

  it('offers only the details to a viewer', async () => {
    renderApp('/accounts', listApi(['accounts.view', 'customers.view']));
    await screen.findByRole('table', { name: 'Accounts' });

    expect(await menuItemsOf('ACC-TEST0001')).toEqual(['View details']);
  });

  it('reads search, status, type, customer, sort, order, and page from the address', async () => {
    const admin = listApi();
    const customerId = id(7);
    renderApp(
      `/accounts?search=ACC-TE&status=active&accountType=savings&customerId=${customerId}&sort=balanceMinor&order=asc&page=2`,
      admin,
    );
    await screen.findByRole('table', { name: 'Accounts' });

    const query = admin.sent('GET /accounts')[0]?.query;
    expect(query?.get('search')).toBe('ACC-TE');
    expect(query?.get('status')).toBe('active');
    expect(query?.get('accountType')).toBe('savings');
    expect(query?.get('customerId')).toBe(customerId);
    expect(query?.get('sort')).toBe('balanceMinor');
    expect(query?.get('order')).toBe('asc');
    expect(query?.get('page')).toBe('2');
    expect(screen.getByRole('searchbox', { name: 'Search by account number' })).toHaveValue(
      'ACC-TE',
    );
  });

  it('ignores values outside the allowlists', async () => {
    const admin = listApi();
    renderApp('/accounts?status=open&accountType=gold&customerId=x&sort=customer', admin);
    await screen.findByRole('table', { name: 'Accounts' });

    expect(admin.sent('GET /accounts')[0]?.query.toString()).toBe(
      'page=1&pageSize=20&sort=createdAt&order=desc',
    );
  });

  it('writes a filter change to the address and returns to page 1', async () => {
    const admin = listApi();
    const { router } = renderApp('/accounts?page=3', admin);
    await screen.findByRole('table', { name: 'Accounts' });

    await userEvent.selectOptions(screen.getByRole('combobox', { name: 'Status' }), 'frozen');

    await waitFor(() => {
      expect(router.state.location.search).toBe('?status=frozen');
    });
    await waitFor(() => {
      expect(admin.sent('GET /accounts').at(-1)?.query.get('status')).toBe('frozen');
    });
    expect(admin.sent('GET /accounts').at(-1)?.query.get('page')).toBe('1');
  });

  it('puts the account-number search in the address', async () => {
    const admin = listApi();
    const { router } = renderApp('/accounts', admin);
    await screen.findByRole('table', { name: 'Accounts' });

    await userEvent.type(
      screen.getByRole('searchbox', { name: 'Search by account number' }),
      'ACC-TEST{Enter}',
    );

    await waitFor(() => {
      expect(router.state.location.search).toBe('?search=ACC-TEST');
    });
    expect(admin.sent('GET /accounts').at(-1)?.query.get('search')).toBe('ACC-TEST');
  });

  it('shows the customer filter from a link as a removable chip with the holder', async () => {
    const admin = listApi();
    const { router } = renderApp(`/accounts?customerId=${id(7)}`, admin);
    await screen.findByRole('table', { name: 'Accounts' });

    const remove = await screen.findByRole('button', {
      name: /Customer: Given7 Family7 \(CUS-TEST0007\)/,
    });
    await userEvent.click(remove);

    await waitFor(() => {
      expect(router.state.location.search).toBe('');
    });
  });

  it('names the customer filter generically without customers.view', async () => {
    const admin = listApi(['accounts.view'], [accountWithoutCustomerDto(1)]);
    renderApp(`/accounts?customerId=${id(7)}`, admin);
    await screen.findByRole('table', { name: 'Accounts' });

    expect(screen.getByRole('button', { name: /Customer filter/ })).toBeInTheDocument();
    expect(admin.requests.some(({ path }) => path.startsWith('/customers'))).toBe(false);
  });

  it('shows the empty state with the open action only when it is permitted', async () => {
    renderApp('/accounts', listApi(undefined, []));

    expect(await screen.findByRole('heading', { name: 'No accounts yet' })).toBeInTheDocument();
    expect(screen.getByText('Open the first account for an active customer.')).toBeVisible();
    expect(screen.getAllByRole('button', { name: 'Open account' }).length).toBeGreaterThan(0);
    expect(
      screen.queryByRole('searchbox', { name: 'Search by account number' }),
    ).not.toBeInTheDocument();
  });

  it('explains the empty state to a viewer', async () => {
    renderApp('/accounts', listApi(['accounts.view'], []));

    expect(
      await screen.findByText('Accounts appear here after an employee with permission opens them.'),
    ).toBeVisible();
    expect(screen.queryByRole('button', { name: 'Open account' })).not.toBeInTheDocument();
  });

  it('shows no results with a way to clear the filters', async () => {
    const { router } = renderApp('/accounts?status=frozen', listApi(undefined, []));

    expect(await screen.findByRole('heading', { name: 'No matching results' })).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Clear search and filters' }));

    await waitFor(() => {
      expect(router.state.location.search).toBe('');
    });
  });

  it('shows an error with the request ID and a retry', async () => {
    renderApp(
      '/accounts',
      adminApi(undefined, { 'GET /accounts': () => refusal(429, 'RATE_LIMITED') }),
    );

    expect(await screen.findByText('Accounts could not be loaded')).toBeInTheDocument();
    expect(screen.getByText(/req_00000000/)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Try again' })).toBeInTheDocument();
  });

  it('formats the largest balance from integer agorot without breaking it', async () => {
    renderApp('/accounts', listApi(undefined, [accountDto(1, { balanceMinor: 1_000_000_000 })]));
    await screen.findByRole('table', { name: 'Accounts' });

    const amount = within(rowOf('Accounts', 'ACC-TEST0001')).getByText('₪10,000,000.00');
    // The 320 px layout is checked in the browser suite; here: one unbroken figure.
    expect(amount).toHaveClass('whitespace-nowrap');
  });
});
