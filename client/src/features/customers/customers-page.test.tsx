import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import type { PermissionKey } from '@/lib/permissions';
import { ok, refusal } from '@/test/session';
import {
  adminApi,
  customerDetailDto,
  customerListDto,
  id,
  list,
  pending,
  preloadCustomerPages,
  queryKeysText,
  renderCustomers,
  stubLayout,
  table,
} from './testing/customer-test-kit';

beforeAll(preloadCustomerPages);

beforeEach(() => {
  stubLayout();
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

const ROWS = [
  customerListDto(2),
  customerListDto(3, { status: 'suspended' }),
  customerListDto(4, { status: 'inactive' }),
];

function listApi(permissions?: readonly PermissionKey[], rows: readonly unknown[] = ROWS) {
  return adminApi(permissions, { 'GET /customers': () => list(rows) });
}

const rowOf = (text: string) => {
  const row = within(table())
    .getAllByRole('row')
    .find((candidate) => candidate.textContent.includes(text));
  if (!row) throw new Error(`No row contains ${text}.`);
  return row;
};

async function menuItemsOf(name: string) {
  await userEvent.click(within(table()).getByRole('button', { name: `Actions for ${name}` }));
  const menu = await screen.findByRole('menu');
  const items = within(menu)
    .getAllByRole('menuitem')
    .map((item) => item.textContent);
  await userEvent.keyboard('{Escape}');
  return items;
}

describe('CUS-01 customer list', () => {
  it('requests the first page, newest first, and shows the list form only', async () => {
    // Extra members are dropped by the list schema, even if a server sent them.
    const leaking = {
      ...customerListDto(5),
      address: '99 Hidden Street',
      dateOfBirth: '1970-01-01',
    };
    const admin = listApi(undefined, [...ROWS, leaking]);
    renderCustomers('/customers', admin);

    expect(await screen.findByRole('heading', { level: 1, name: 'Customers' })).toBeInTheDocument();
    await screen.findByRole('table', { name: 'Customers' });
    expect(admin.sent('GET /customers')[0]?.query.toString()).toBe(
      'page=1&pageSize=20&sort=createdAt&order=desc',
    );
    const row = rowOf('Given2 Family2');
    expect(within(row).getByText('*****0002')).toBeInTheDocument();
    expect(within(row).getByText('Active')).toBeInTheDocument();
    expect(within(rowOf('Given3 Family3')).getByText('Suspended')).toBeInTheDocument();

    const page = document.body.textContent;
    expect(page).not.toContain('900000002');
    expect(page).not.toContain('99 Hidden Street');
    expect(page).not.toContain('1970');
    expect(page).not.toContain('Test Avenue');
  });

  it('names each row link with the customer name and number', async () => {
    renderCustomers('/customers', listApi());

    await screen.findByRole('table', { name: 'Customers' });
    const link = within(table()).getByRole('link', { name: /Given2 Family2.*CUS-TEST0002/ });
    expect(link).toHaveAttribute('href', `/customers/${id(2)}`);
  });

  it('keeps the search text out of the address, the history, and the query keys', async () => {
    const admin = listApi();
    const { router, queryClient } = renderCustomers('/customers?status=active', admin);
    await screen.findByRole('table', { name: 'Customers' });
    const historyLength = window.history.length;

    await userEvent.type(
      screen.getByRole('searchbox', {
        name: 'Search customers by number, name, national ID, email, or phone',
      }),
      'Haddad',
    );

    await waitFor(() => {
      expect(admin.sent('GET /customers').at(-1)?.query.get('search')).toBe('Haddad');
    });
    expect(router.state.location.search).toBe('?status=active');
    expect(JSON.stringify(router.state.location)).not.toContain('Haddad');
    expect(window.location.href).not.toContain('Haddad');
    expect(window.history.length).toBe(historyLength);
    expect(queryKeysText(queryClient)).not.toContain('Haddad');
  });

  it('keeps status, dates, and sort in the address and sends them', async () => {
    const admin = listApi();
    const { router } = renderCustomers('/customers?from=2026-01-01&to=2026-06-30', admin);
    await screen.findByRole('table', { name: 'Customers' });

    await userEvent.selectOptions(screen.getByRole('combobox', { name: 'Status' }), 'suspended');

    await waitFor(() => {
      expect(router.state.location.search).toContain('status=suspended');
    });
    const last = admin.sent('GET /customers').at(-1)?.query;
    expect(last?.get('status')).toBe('suspended');
    expect(last?.get('from')).toBe('2026-01-01');
    expect(last?.get('to')).toBe('2026-06-30');
  });

  it('keeps the previous rows, marked as updating, while a filter loads (G3-QA-4)', async () => {
    const admin = listApi();
    renderCustomers('/customers', admin);
    await screen.findByRole('table', { name: 'Customers' });

    admin.on('GET /customers', pending);
    await userEvent.selectOptions(screen.getByRole('combobox', { name: 'Status' }), 'inactive');

    const notice = await screen.findByText('Updating results — showing previous rows');
    expect(notice.closest('[role="status"]')).not.toBeNull();
    expect(rowOf('Given2 Family2')).toBeInTheDocument();
    expect(rowOf('Given3 Family3')).toBeInTheDocument();
    expect(admin.sent('GET /customers').at(-1)?.query.get('status')).toBe('inactive');
  });

  it('offers no change without its permission (T-UI-11)', async () => {
    renderCustomers('/customers', listApi(['customers.view']));
    await screen.findByRole('table', { name: 'Customers' });

    expect(screen.queryByRole('button', { name: 'Add customer' })).not.toBeInTheDocument();
    expect(await menuItemsOf('Given2 Family2, CUS-TEST0002')).toEqual(['View profile']);
  });

  it('lists only the transitions allowed from each status', async () => {
    renderCustomers('/customers', listApi());
    await screen.findByRole('table', { name: 'Customers' });

    expect(screen.getByRole('button', { name: 'Add customer' })).toBeInTheDocument();
    expect(await menuItemsOf('Given2 Family2, CUS-TEST0002')).toEqual([
      'View profile',
      'Edit',
      'Suspend',
      'Deactivate',
    ]);
    expect(await menuItemsOf('Given3 Family3, CUS-TEST0003')).toEqual([
      'View profile',
      'Edit',
      'Reactivate',
    ]);
    expect(await menuItemsOf('Given4 Family4, CUS-TEST0004')).toEqual([
      'View profile',
      'Edit',
      'Reactivate',
    ]);
  });

  it('offers status changes without edit when only customers.manageStatus is held', async () => {
    renderCustomers('/customers', listApi(['customers.view', 'customers.manageStatus']));
    await screen.findByRole('table', { name: 'Customers' });

    expect(await menuItemsOf('Given2 Family2, CUS-TEST0002')).toEqual([
      'View profile',
      'Suspend',
      'Deactivate',
    ]);
  });

  it('shows the empty state with the add action only for customers.create', async () => {
    renderCustomers('/customers', listApi(undefined, []));

    expect(await screen.findByRole('heading', { name: 'No customers yet' })).toBeInTheDocument();
    expect(screen.getByText('Add the first customer to start opening accounts.')).toBeVisible();
    expect(screen.getAllByRole('button', { name: 'Add customer' }).length).toBeGreaterThan(0);
  });

  it('shows the empty state without any add action for a viewer', async () => {
    renderCustomers('/customers', listApi(['customers.view'], []));

    expect(await screen.findByRole('heading', { name: 'No customers yet' })).toBeInTheDocument();
    expect(
      screen.getByText('Customers appear here after an employee with permission adds them.'),
    ).toBeVisible();
    expect(screen.queryByRole('button', { name: 'Add customer' })).not.toBeInTheDocument();
  });

  it('offers to clear the filters when nothing matches', async () => {
    const admin = listApi(undefined, []);
    const { router } = renderCustomers('/customers?status=inactive', admin);

    expect(await screen.findByRole('heading', { name: 'No matching results' })).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Clear search and filters' }));

    await waitFor(() => {
      expect(router.state.location.search).toBe('');
    });
  });

  it('shows the error state with the request ID and a retry', async () => {
    const admin = adminApi(undefined, {
      'GET /customers': () => refusal(500, 'INTERNAL_ERROR'),
    });
    renderCustomers('/customers', admin);

    expect(
      // One automatic retry of a server failure comes first.
      await screen.findByRole(
        'heading',
        { name: 'Customers could not be loaded' },
        { timeout: 5000 },
      ),
    ).toBeInTheDocument();
    expect(screen.getByText(/req_00000000/)).toBeInTheDocument();

    admin.on('GET /customers', () => list(ROWS));
    await userEvent.click(screen.getByRole('button', { name: 'Try again' }));
    await screen.findByRole('table', { name: 'Customers' });
  });

  it('shows a loading skeleton while the first page is on its way', async () => {
    renderCustomers('/customers', adminApi(undefined, { 'GET /customers': pending }));

    await screen.findByRole('heading', { level: 1, name: 'Customers' });
    expect(screen.getAllByRole('status').some((node) => node.textContent === 'Loading')).toBe(true);
  });

  it('opens the edit dialog from a row with the full record read first', async () => {
    const admin = listApi();
    admin.on(`GET /customers/${id(2)}`, () => ok(customerDetailDto(2)));
    renderCustomers('/customers', admin);
    await screen.findByRole('table', { name: 'Customers' });

    await userEvent.click(
      within(table()).getByRole('button', { name: 'Actions for Given2 Family2, CUS-TEST0002' }),
    );
    await userEvent.click(await screen.findByRole('menuitem', { name: 'Edit' }));

    const dialog = await screen.findByRole('dialog', { name: 'Edit customer' });
    expect(await within(dialog).findByLabelText('National ID')).toHaveValue('900000002');
    expect(admin.sent(`GET /customers/${id(2)}`)).toHaveLength(1);
  });
});
