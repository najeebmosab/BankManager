/**
 * RPT-01 to 04 through the real routes, session, and transport: the range and tab in
 * the address (D9-10), range validation without a request (BR-RPT-03, OI-15), states,
 * chart table alternatives, and the employee report's sort and pages. All data is
 * synthetic.
 */
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  adminApi,
  list,
  pending,
  renderApp,
  stubLayout,
} from '@/features/accounts/testing/account-test-kit';
import {
  accountReportDto,
  customerReportDto,
  employeeActivityDto,
  financialReportDto,
  outOfRange,
} from '@/features/dashboard/testing/dashboard-test-kit';
import { addBusinessDays, businessDateOf } from '@/lib/dates';
import { ok } from '@/test/session';

const FINANCIAL = 'GET /reports/financial';
const CUSTOMERS = 'GET /reports/customers';
const ACCOUNTS = 'GET /reports/accounts';
const EMPLOYEES = 'GET /reports/employees';

beforeAll(async () => {
  await import('./ReportsPage');
});

beforeEach(() => {
  stubLayout();
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

type Handlers = Parameters<typeof adminApi>[1];

/** `reports.view` alone is enough for every report (OI-06). */
function reportsApi(handlers: Handlers = {}) {
  const range = (query: URLSearchParams) =>
    [query.get('from') ?? '', query.get('to') ?? ''] as const;
  return adminApi(['reports.view'], {
    [FINANCIAL]: ({ query }) => ok(financialReportDto(...range(query))),
    [CUSTOMERS]: ({ query }) => ok(customerReportDto(...range(query))),
    [ACCOUNTS]: ({ query }) => ok(accountReportDto(...range(query))),
    [EMPLOYEES]: () => list([employeeActivityDto(1), employeeActivityDto(2)]),
    ...handlers,
  });
}

const reports = () => screen.findByRole('heading', { level: 1, name: 'Reports' });
const ranges = (admin: ReturnType<typeof adminApi>, route: string) =>
  admin.sent(route).map(({ query }) => `${query.get('from') ?? ''}..${query.get('to') ?? ''}`);
const field = (name: 'From' | 'To') => screen.getByLabelText(name);

describe('RPT-01 financial report', () => {
  it('defaults to the last 30 business dates ending today', async () => {
    const admin = reportsApi();
    renderApp('/reports', admin);
    await reports();
    const to = businessDateOf(new Date());
    const from = addBusinessDays(to, -29);

    const tabs = screen.getByRole('navigation', { name: 'Report type' });
    expect(within(tabs).getByRole('link', { name: 'Financial' })).toHaveAttribute(
      'aria-current',
      'page',
    );
    expect(field('From')).toHaveValue(from);
    expect(field('To')).toHaveValue(to);
    expect(await screen.findByText('₪175,193.00')).toBeVisible();
    expect(ranges(admin, FINANCIAL)).toEqual([`${from}..${to}`]);
    expect(
      screen.getByText(
        'Calculated from stored records. Dates are Asia/Jerusalem business dates; both ends are included.',
      ),
    ).toBeVisible();
  });

  it('shows period flows apart from the current balance, and transfers apart', async () => {
    renderApp('/reports?from=2026-11-01&to=2026-11-07', reportsApi());
    const period = await screen.findByRole('region', { name: 'Activity in the period' });

    expect(within(period).getByText('01 Nov 2026 to 07 Nov 2026')).toBeVisible();
    expect(within(period).getByText('44 deposits')).toBeVisible();
    expect(within(period).getByText('₪41,355.33')).toBeVisible();
    expect(
      within(period).getByText('23 transfers. Internal: not a deposit or withdrawal'),
    ).toBeVisible();
    const current = screen.getByRole('region', { name: 'Current balances' });
    expect(
      within(current).getByText(
        'As of 05 Dec 2026, 14:30 (Asia/Jerusalem). The date range does not change these figures.',
      ),
    ).toBeVisible();
    expect(within(current).getByText('₪806,355.58')).toBeVisible();
  });

  it('formats a negative net external flow with its sign', async () => {
    renderApp(
      '/reports?from=2026-11-01&to=2026-11-07',
      reportsApi({
        [FINANCIAL]: () =>
          ok(financialReportDto('2026-11-01', '2026-11-07', { netExternalFlowMinor: -125_050 })),
      }),
    );
    const period = await screen.findByRole('region', { name: 'Activity in the period' });
    expect(within(period).getByText('−₪1,250.50')).toBeVisible();
  });

  it('lists every daily value in the chart tables', async () => {
    renderApp('/reports?from=2026-11-01&to=2026-11-07', reportsApi());
    await screen.findByRole('img', {
      name: /^Daily deposits and withdrawals, 01 Nov 2026 to 07 Nov 2026\. Period totals: deposits ₪175,193\.00, withdrawals ₪133,837\.67\./,
    });

    for (const summary of screen.getAllByText('View as table')) await userEvent.click(summary);
    const flows = screen.getByRole('table', { name: 'Daily deposits and withdrawals' });
    const rows = within(flows).getAllByRole('row').slice(1);
    expect(rows).toHaveLength(7);
    expect(
      rows.map((row) =>
        within(row)
          .getAllByRole('cell')
          .map((cell) => cell.textContent),
      ),
    ).toEqual(
      [1, 2, 3, 4, 5, 6, 7].map((n) => [`₪${String(n * 100)}.00`, `₪${String(n * 10)}.00`]),
    );
    const transfers = screen.getByRole('table', { name: 'Daily transfer volume' });
    expect(
      within(transfers)
        .getAllByRole('cell')
        .map((cell) => cell.textContent),
    ).toEqual([1, 2, 3, 4, 5, 6, 7].map((n) => `₪${String(n * 5)}.00`));
  });

  it('explains an empty period and still shows the current balance', async () => {
    const zero = { count: 0, amountMinor: 0 };
    renderApp(
      '/reports?from=2026-11-01&to=2026-11-07',
      reportsApi({
        [FINANCIAL]: () =>
          ok(
            financialReportDto('2026-11-01', '2026-11-07', {
              deposits: zero,
              withdrawals: zero,
              transfers: zero,
              netExternalFlowMinor: 0,
            }),
          ),
      }),
    );
    expect(await screen.findByText('No transactions in this period')).toBeVisible();
    expect(screen.queryByText('View as table')).not.toBeInTheDocument();
    expect(
      within(screen.getByRole('region', { name: 'Current balances' })).getByText('₪806,355.58'),
    ).toBeVisible();
  });

  it('shows an error with a retry and the request ID', async () => {
    const admin = reportsApi({
      [FINANCIAL]: () =>
        new Response(
          JSON.stringify({
            success: false,
            error: { code: 'VALIDATION_ERROR', message: 'Refused.', requestId: 'req-report-1' },
          }),
          { status: 400 },
        ),
    });
    renderApp('/reports?from=2026-11-01&to=2026-11-07', admin);
    expect(
      await screen.findByRole('heading', { name: 'The report could not be loaded' }),
    ).toBeVisible();
    expect(screen.getByText('req-report-1')).toBeVisible();

    admin.on(FINANCIAL, () => ok(financialReportDto('2026-11-01', '2026-11-07')));
    await userEvent.click(screen.getByRole('button', { name: 'Try again' }));
    expect(await screen.findByText('₪175,193.00')).toBeVisible();
  });

  it('shows no figure when a total is out of range', async () => {
    renderApp(
      '/reports?from=2026-11-01&to=2026-11-07',
      reportsApi({ [FINANCIAL]: () => outOfRange('req-range-2') }),
    );
    expect(
      await screen.findByRole('heading', { name: 'Totals are too large to report exactly' }),
    ).toBeVisible();
    expect(screen.getByText('req-range-2')).toBeVisible();
    expect(screen.queryByText(/₪/)).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Try again' })).not.toBeInTheDocument();
  });

  it('keeps the previous figures, marked as updating, while a new range loads', async () => {
    const admin = reportsApi();
    renderApp('/reports?from=2026-11-01&to=2026-11-07', admin);
    await screen.findByText('₪175,193.00');
    admin.on(FINANCIAL, () => pending());

    fireEvent.change(field('From'), { target: { value: '2026-11-02' } });
    expect(await screen.findByText('Updating results — showing previous rows')).toBeVisible();
    expect(screen.getByText('₪175,193.00')).toBeVisible();
    expect(ranges(admin, FINANCIAL)).toEqual(['2026-11-01..2026-11-07', '2026-11-02..2026-11-07']);
  });
});

describe('report range validation (BR-RPT-03, OI-15)', () => {
  it('refuses a From after To in the address without a request', async () => {
    const admin = reportsApi();
    renderApp('/reports?from=2026-12-15&to=2026-11-27', admin);
    await reports();

    expect(screen.getByText('The end date must not be before the start date.')).toBeVisible();
    expect(screen.getByText('Correct the date range')).toBeVisible();
    expect(field('To')).toHaveAttribute('aria-invalid', 'true');
    expect(admin.sent(FINANCIAL)).toHaveLength(0);
    // On a phone the narrow-screen panel stays open, so the error is visible (review M1).
    const toggle = screen.getByRole('button', { name: 'Filters' });
    expect(toggle).toHaveAttribute('aria-expanded', 'true');
    const panel = document.getElementById(toggle.getAttribute('aria-controls') ?? '');
    expect(panel?.className).not.toContain('max-md:hidden');
    expect(screen.getByRole('group', { name: 'Report period' })).toBeInTheDocument();
  });

  it('keeps the narrow-screen panel closed by default for a valid range', async () => {
    const admin = reportsApi();
    renderApp('/reports?from=2026-11-01&to=2026-11-07', admin);
    await reports();
    expect(screen.getByRole('button', { name: 'Filters' })).toHaveAttribute(
      'aria-expanded',
      'false',
    );
  });

  it('refuses 367 days and accepts 366, both ends included', async () => {
    const admin = reportsApi();
    renderApp('/reports?report=customers&from=2025-11-27&to=2026-11-28', admin);
    await reports();
    expect(screen.getByText('Choose a range of at most 366 days.')).toBeVisible();
    expect(admin.sent(CUSTOMERS)).toHaveLength(0);

    fireEvent.change(field('From'), { target: { value: '2025-11-28' } });
    await screen.findByRole('region', { name: 'New customers in the period' });
    expect(ranges(admin, CUSTOMERS)).toEqual(['2025-11-28..2026-11-28']);
  });

  it('shows a typed invalid range as a field error and sends nothing', async () => {
    const admin = reportsApi();
    const { router } = renderApp('/reports?from=2026-11-01&to=2026-11-07', admin);
    await screen.findByText('₪175,193.00');

    fireEvent.change(field('To'), { target: { value: '2026-10-01' } });
    expect(await screen.findByText('Correct the date range')).toBeVisible();
    expect(screen.getByText('The end date must not be before the start date.')).toBeVisible();
    expect(screen.queryByText('₪175,193.00')).not.toBeInTheDocument();

    fireEvent.change(field('To'), { target: { value: '' } });
    expect(screen.getByText('Choose both dates.')).toBeVisible();
    expect(admin.sent(FINANCIAL)).toHaveLength(1);
    expect(router.state.location.search).toBe('?from=2026-11-01&to=2026-11-07');

    fireEvent.change(field('To'), { target: { value: '2026-11-10' } });
    await screen.findByText('₪175,193.00');
    expect(router.state.location.search).toBe('?from=2026-11-01&to=2026-11-10');
    expect(ranges(admin, FINANCIAL)).toEqual(['2026-11-01..2026-11-07', '2026-11-01..2026-11-10']);
  });
});

describe('report tabs (D9-10)', () => {
  it('keeps the range when changing tabs', async () => {
    const admin = reportsApi();
    const { router } = renderApp('/reports?from=2026-11-01&to=2026-11-07', admin);
    await screen.findByText('₪175,193.00');

    const tabs = screen.getByRole('navigation', { name: 'Report type' });
    await userEvent.click(within(tabs).getByRole('link', { name: 'Customers' }));
    await screen.findByRole('region', { name: 'Customers by current status' });
    expect(router.state.location.search).toBe('?report=customers&from=2026-11-01&to=2026-11-07');
    expect(ranges(admin, CUSTOMERS)).toEqual(['2026-11-01..2026-11-07']);
    expect(within(tabs).getByRole('link', { name: 'Customers' })).toHaveAttribute(
      'aria-current',
      'page',
    );
  });

  it('RPT-02 shows new customers and the current status with its time', async () => {
    renderApp('/reports?report=customers&from=2026-11-01&to=2026-11-07', reportsApi());
    const added = await screen.findByRole('region', { name: 'New customers in the period' });
    expect(within(added).getByText('3')).toBeVisible();
    const current = screen.getByRole('region', { name: 'Customers by current status' });
    expect(within(current).getByText(/^As of 05 Dec 2026, 14:30/)).toBeVisible();
    expect(within(current).getByText('26 customers in total')).toBeVisible();
    expect(
      within(current).getByRole('img', {
        name: 'Customers by status: Active 23, 88%; Suspended 2, 8%; Inactive 1, 4%',
      }),
    ).toBeInTheDocument();
  });

  it('RPT-03 shows counts by type and status, and balances by type', async () => {
    renderApp('/reports?report=accounts&from=2026-11-01&to=2026-11-07', reportsApi());
    const table = await screen.findByRole('table', { name: 'Accounts by type and status' });
    const rows = within(table).getAllByRole('row').slice(1);
    expect(rows.map((row) => row.textContent)).toEqual(['Current232126', 'Savings9009']);
    expect(screen.getByText('₪609,687.16')).toBeVisible();
    expect(screen.getByText('₪196,668.42')).toBeVisible();
    expect(screen.getByText('76%')).toBeVisible();
  });

  it('shows the out-of-range state on another tab', async () => {
    renderApp(
      '/reports?report=accounts&from=2026-11-01&to=2026-11-07',
      reportsApi({ [ACCOUNTS]: () => outOfRange() }),
    );
    expect(
      await screen.findByRole('heading', { name: 'Totals are too large to report exactly' }),
    ).toBeVisible();
    expect(screen.queryByText(/₪/)).not.toBeInTheDocument();
  });
});

describe('RPT-04 employee activity', () => {
  it('sorts by last name ascending by default and shows amounts with counts', async () => {
    const admin = reportsApi();
    renderApp('/reports?report=employees&from=2026-11-01&to=2026-11-07', admin);
    const table = await screen.findByRole('table', { name: 'Employee activity' });

    expect(within(table).getByText('First2 Sample2')).toBeVisible();
    expect(within(table).getByText('EMP-000002')).toBeVisible();
    expect(within(table).getByText('₪2,001.00')).toBeVisible();
    expect(within(table).getAllByText('2 transactions').length).toBeGreaterThan(0);
    expect(within(table).getAllByText('0 transactions').length).toBe(2);
    const [request] = admin.sent(EMPLOYEES);
    expect(request?.query.toString()).toBe(
      'from=2026-11-01&to=2026-11-07&page=1&pageSize=20&sort=lastName&order=asc',
    );
    // Only the two allowed columns are sortable.
    expect(
      within(table)
        .getAllByRole('button')
        .map((button) => button.textContent),
    ).toEqual(['Employee', 'Number']);
  });

  it('keeps the sort and the page in the address', async () => {
    const admin = reportsApi({
      [EMPLOYEES]: ({ query }) =>
        list([employeeActivityDto(Number(query.get('page') ?? '1'))], {
          page: Number(query.get('page') ?? '1'),
          pageSize: 20,
          totalItems: 45,
          totalPages: 3,
        }),
    });
    const { router } = renderApp('/reports?report=employees&from=2026-11-01&to=2026-11-07', admin);
    const table = await screen.findByRole('table', { name: 'Employee activity' });

    await userEvent.click(within(table).getByRole('button', { name: 'Number' }));
    await waitFor(() => {
      expect(router.state.location.search).toBe(
        '?report=employees&from=2026-11-01&to=2026-11-07&sort=employeeNumber&order=asc',
      );
    });
    await userEvent.click(screen.getByRole('button', { name: /next page/i }));
    await waitFor(() => {
      expect(new URLSearchParams(router.state.location.search).get('page')).toBe('2');
    });
    expect(await screen.findAllByText('First2 Sample2')).not.toHaveLength(0);
    expect(
      admin
        .sent(EMPLOYEES)
        .map(({ query }) => `${query.get('sort') ?? ''}:${query.get('page') ?? ''}`),
    ).toEqual(['lastName:1', 'employeeNumber:1', 'employeeNumber:2']);

    // A new range starts again on page 1 and keeps the sort.
    fireEvent.change(field('From'), { target: { value: '2026-11-02' } });
    await waitFor(() => {
      expect(router.state.location.search).toBe(
        '?report=employees&from=2026-11-02&to=2026-11-07&sort=employeeNumber&order=asc',
      );
    });
  });

  it('explains a period without employee activity', async () => {
    renderApp(
      '/reports?report=employees&from=2026-11-01&to=2026-11-07',
      reportsApi({ [EMPLOYEES]: () => list([]) }),
    );
    expect(await screen.findByText('No employee activity in this period')).toBeVisible();
  });
});
