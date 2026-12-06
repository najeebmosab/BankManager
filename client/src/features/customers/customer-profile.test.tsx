import { screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import type { PermissionKey } from '@/lib/permissions';
import { ok, refusal } from '@/test/session';
import {
  adminApi,
  customerDetailDto,
  id,
  list,
  pending,
  preloadCustomerPages,
  renderCustomers,
  stubLayout,
} from './testing/customer-test-kit';

beforeAll(preloadCustomerPages);

beforeEach(() => {
  stubLayout();
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

const PATH = `/customers/${id(7)}`;

function profileApi(
  overrides: Record<string, unknown> = {},
  permissions?: readonly PermissionKey[],
) {
  return adminApi(permissions, {
    [`GET ${PATH}`]: () => ok(customerDetailDto(7, overrides)),
    'GET /accounts': () => list([]),
  });
}

const headerActions = () => {
  const heading = screen.getByRole('heading', { level: 1 });
  const header = heading.closest('header');
  if (!header) throw new Error('The page header is missing.');
  return within(header)
    .queryAllByRole('button')
    .map((button) => button.textContent);
};

describe('CUS-02 customer profile', () => {
  it('shows the full personal information of an active customer with its actions', async () => {
    const admin = profileApi();
    renderCustomers(PATH, admin);

    const heading = await screen.findByRole('heading', { level: 1, name: 'Given7 Family7' });
    await waitFor(() => {
      expect(heading).toHaveFocus();
    });
    expect(headerActions()).toEqual(['Edit', 'Suspend', 'Deactivate']);
    const header = heading.closest('header');
    if (!header) throw new Error('The page header is missing.');
    expect(within(header).getByRole('link', { name: 'Customers' })).toHaveAttribute(
      'href',
      '/customers',
    );

    const details = screen.getByRole('region', { name: 'Personal information' });
    expect(within(details).getByText('900000007')).toBeInTheDocument();
    expect(within(details).getByText('17 Feb 1964')).toBeInTheDocument();
    expect(within(details).getByText('7 Test Avenue, Sample City')).toBeInTheDocument();
    expect(within(details).getByText('customer7@example.test')).toBeInTheDocument();
    expect(within(details).getByRole('button', { name: 'Copy national ID' })).toBeInTheDocument();
    const record = screen.getByRole('region', { name: 'Record' });
    expect(
      within(record).getByRole('button', { name: 'Copy customer number' }),
    ).toBeInTheDocument();
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });

  it('renders the Personal information, Accounts, Transactions, and Activity tabs, the first as the current page', async () => {
    const admin = profileApi();
    renderCustomers(PATH, admin);
    await screen.findByRole('heading', { level: 1, name: 'Given7 Family7' });

    const nav = screen.getByRole('navigation', { name: 'Customer sections' });
    const tabs = within(nav).getAllByRole('link');
    // Transactions (Stage 08) and Activity (Stage 10, only with auditLogs.view).
    expect(tabs.map((tab) => tab.textContent.trim())).toEqual([
      'Personal information',
      'Accounts',
      'Transactions',
      'Activity',
    ]);
    expect(tabs[0]).toHaveAttribute('aria-current', 'page');
    // A section that is not shown sends no request.
    expect(admin.sent('GET /accounts')).toHaveLength(0);
    expect(admin.sent(`GET ${PATH}/accounts`)).toHaveLength(0);
  });

  it('warns about a suspended customer and offers only Reactivate', async () => {
    renderCustomers(PATH, profileApi({ status: 'suspended' }));
    await screen.findByRole('heading', { level: 1, name: 'Given7 Family7' });

    expect(screen.getByText('This customer is suspended')).toBeInTheDocument();
    expect(screen.getByText(/To deactivate, reactivate the customer first\./)).toBeInTheDocument();
    expect(headerActions()).toEqual(['Edit', 'Reactivate']);
  });

  it('informs about an inactive customer and offers only Reactivate', async () => {
    renderCustomers(PATH, profileApi({ status: 'inactive' }));
    await screen.findByRole('heading', { level: 1, name: 'Given7 Family7' });

    expect(screen.getByText('This customer is inactive')).toBeInTheDocument();
    expect(headerActions()).toEqual(['Edit', 'Reactivate']);
  });

  it('offers no action to a viewer', async () => {
    renderCustomers(PATH, profileApi({ status: 'suspended' }, ['customers.view']));
    await screen.findByRole('heading', { level: 1, name: 'Given7 Family7' });

    expect(headerActions()).toEqual([]);
    expect(screen.queryByText(/To deactivate/)).not.toBeInTheDocument();
  });

  it('wraps a very long name instead of cutting it', async () => {
    const long = { firstName: 'A'.repeat(50), lastName: 'B'.repeat(50) };
    renderCustomers(PATH, profileApi(long));

    const heading = await screen.findByRole('heading', {
      level: 1,
      name: `${'A'.repeat(50)} ${'B'.repeat(50)}`,
    });
    expect(heading.querySelector('.wrap-anywhere')).not.toBeNull();
  });

  it('shows the loading state under a generic heading', async () => {
    renderCustomers(PATH, adminApi(undefined, { [`GET ${PATH}`]: pending }));

    expect(await screen.findByRole('heading', { level: 1, name: 'Customer' })).toBeInTheDocument();
    expect(screen.getAllByRole('status').some((node) => node.textContent === 'Loading')).toBe(true);
  });

  it('shows CUSTOMER_NOT_FOUND as not found, with a way back', async () => {
    renderCustomers(
      PATH,
      adminApi(undefined, { [`GET ${PATH}`]: () => refusal(404, 'CUSTOMER_NOT_FOUND') }),
    );

    expect(
      await screen.findByRole('heading', { level: 1, name: 'Customer not found' }),
    ).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Back to customers' })).toHaveAttribute(
      'href',
      '/customers',
    );
  });

  it('treats a malformed identifier as not found without a request', async () => {
    const admin = adminApi(undefined, { 'GET /customers/not-an-id': () => ok({}) });
    renderCustomers('/customers/not-an-id', admin);

    expect(
      await screen.findByRole('heading', { level: 1, name: 'Customer not found' }),
    ).toBeInTheDocument();
    expect(admin.sent('GET /customers/not-an-id')).toHaveLength(0);
  });

  it('shows an error with the request ID and a retry', async () => {
    const admin = adminApi(undefined, { [`GET ${PATH}`]: () => refusal(429, 'RATE_LIMITED') });
    renderCustomers(PATH, admin);

    expect(
      await screen.findByRole('heading', { name: 'This customer could not be loaded' }),
    ).toBeInTheDocument();
    expect(screen.getByText(/req_00000000/)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Try again' })).toBeInTheDocument();
  });
});
