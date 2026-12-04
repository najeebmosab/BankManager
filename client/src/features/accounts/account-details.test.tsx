import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { PERMISSION_KEYS, type PermissionKey } from '@/lib/permissions';
import { ok, refusal } from '@/test/session';
import {
  accountDto,
  accountId,
  accountWithoutCustomerDto,
  adminApi,
  customerDetailDto,
  headerButtons,
  id,
  list,
  pending,
  preloadAccountPages,
  renderApp,
  rowOf,
  stubLayout,
  transactionDto,
} from './testing/account-test-kit';

beforeAll(preloadAccountPages);

beforeEach(() => {
  stubLayout();
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

const PATH = `/accounts/${accountId(1)}`;
const CUSTOMER = `/customers/${id(7)}`;
const HISTORY = `${PATH}/transactions`;

const without = (...keys: PermissionKey[]) => PERMISSION_KEYS.filter((key) => !keys.includes(key));

function detailsApi(
  account: Record<string, unknown> = {},
  customer: Record<string, unknown> = {},
  permissions?: readonly PermissionKey[],
) {
  return adminApi(permissions, {
    [`GET ${PATH}`]: () => ok(accountDto(1, account)),
    [`GET ${CUSTOMER}`]: () => ok(customerDetailDto(7, customer)),
    [`GET ${HISTORY}`]: () => list([]),
  });
}

const heading = () => screen.findByRole('heading', { level: 1, name: 'ACC-TEST0001' });

describe('ACC-02 account details', () => {
  it('shows the balance, information, holder, and lifecycle actions of an active account', async () => {
    const admin = detailsApi();
    renderApp(PATH, admin);

    const title = await heading();
    await waitFor(() => {
      expect(title).toHaveFocus();
    });
    const header = title.closest('header');
    if (!header) throw new Error('The page header is missing.');
    expect(within(header).getByText('Active')).toBeInTheDocument();
    expect(within(header).getByText('Savings account')).toBeInTheDocument();
    expect(within(header).getByRole('link', { name: 'Accounts' })).toHaveAttribute(
      'href',
      '/accounts',
    );
    expect(headerButtons()).toEqual(['Freeze', 'Close account']);

    const balance = screen.getByRole('region', { name: 'Balance' });
    expect(within(balance).getByText('₪1,250.00')).toBeInTheDocument();
    expect(within(balance).getByText('Israeli new shekel (ILS)')).toBeInTheDocument();
    const information = screen.getByRole('region', { name: 'Account information' });
    expect(
      within(information).getByRole('button', { name: 'Copy account number' }),
    ).toBeInTheDocument();
    expect(within(information).getByText('ILS')).toBeInTheDocument();

    const holder = screen.getByRole('region', { name: 'Account holder' });
    expect(within(holder).getByRole('link', { name: 'Given7 Family7' })).toHaveAttribute(
      'href',
      CUSTOMER,
    );
    expect(within(holder).getByText('CUS-TEST0007')).toBeInTheDocument();
    expect(await within(holder).findByText('Active')).toBeInTheDocument();

    const tabs = screen.getByRole('navigation', { name: 'Account sections' });
    expect(
      within(tabs)
        .getAllByRole('link')
        .map((tab) => tab.textContent.trim()),
    ).toEqual(['Details', 'Transaction history']);
    // The money actions of an active account (Stage 08, D7-10); no reason banner, no
    // history request.
    for (const action of ['Deposit', 'Withdraw', 'Transfer']) {
      expect(screen.getAllByRole('button', { name: action }).length).toBeGreaterThan(0);
    }
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    expect(admin.sent(`GET ${HISTORY}`)).toHaveLength(0);
  });

  it('says the holder status is unknown when the customer cannot be read (R7-F8)', async () => {
    const admin = detailsApi();
    admin.on(`GET ${CUSTOMER}`, () => refusal(429, 'RATE_LIMITED'));
    renderApp(PATH, admin);
    await heading();

    const holder = screen.getByRole('region', { name: 'Account holder' });
    expect(await within(holder).findByText('Unknown: it could not be loaded')).toBeInTheDocument();
  });

  it('has no control that edits a balance', async () => {
    renderApp(PATH, detailsApi());
    await heading();

    expect(screen.queryByRole('textbox')).not.toBeInTheDocument();
    expect(screen.queryByRole('spinbutton')).not.toBeInTheDocument();
  });

  it('shows and requests no customer data without customers.view', async () => {
    const admin = adminApi(without('customers.view'), {
      [`GET ${PATH}`]: () => ok(accountWithoutCustomerDto(1)),
    });
    renderApp(PATH, admin);
    await heading();

    expect(screen.queryByRole('region', { name: 'Account holder' })).not.toBeInTheDocument();
    expect(admin.requests.some(({ path }) => path.startsWith('/customers'))).toBe(false);
    expect(headerButtons()).toEqual(['Freeze', 'Close account']);
  });

  it('has no history tab and sends no history request without transactions.view', async () => {
    const admin = detailsApi({}, {}, without('transactions.view'));
    renderApp(`${PATH}?section=transactions`, admin);
    await heading();

    const tabs = screen.getByRole('navigation', { name: 'Account sections' });
    expect(
      within(tabs)
        .getAllByRole('link')
        .map((tab) => tab.textContent.trim()),
    ).toEqual(['Details']);
    expect(screen.getByRole('region', { name: 'Balance' })).toBeInTheDocument();
    expect(admin.sent(`GET ${HISTORY}`)).toHaveLength(0);
  });

  it('explains a frozen account, offers Unfreeze, and says closing needs unfreezing first', async () => {
    renderApp(PATH, detailsApi({ status: 'frozen' }));
    await heading();

    expect(screen.getByText('This account is frozen')).toBeInTheDocument();
    expect(headerButtons()).toEqual(['Unfreeze']);
    expect(
      screen.getByText('Closing is not available while the account is frozen. Unfreeze it first.'),
    ).toBeInTheDocument();
  });

  it('offers no action at all on a closed account and shows the closing date', async () => {
    renderApp(
      PATH,
      detailsApi({ status: 'closed', balanceMinor: 0, closedAt: '2026-11-30T10:00:00.000Z' }),
    );
    await heading();

    expect(screen.getByText('This account is closed')).toBeInTheDocument();
    expect(headerButtons()).toEqual([]);
    const information = screen.getByRole('region', { name: 'Account information' });
    expect(within(information).getByText('Closed', { selector: 'dt' })).toBeInTheDocument();
  });

  it.each([
    ['suspended', 'The account holder is suspended'],
    ['inactive', 'The account holder is inactive'],
  ])('explains a %s holder and keeps the lifecycle actions (BR-ACC-07)', async (status, reason) => {
    renderApp(PATH, detailsApi({}, { status }));
    await heading();

    expect(await screen.findByText(reason)).toBeInTheDocument();
    expect(headerButtons()).toEqual(['Freeze', 'Close account']);
  });

  it('shows the loading state under a generic heading', async () => {
    renderApp(PATH, adminApi(undefined, { [`GET ${PATH}`]: pending }));

    expect(await screen.findByRole('heading', { level: 1, name: 'Account' })).toBeInTheDocument();
  });

  it('shows ACCOUNT_NOT_FOUND as not found, with a way back', async () => {
    renderApp(
      PATH,
      adminApi(undefined, { [`GET ${PATH}`]: () => refusal(404, 'ACCOUNT_NOT_FOUND') }),
    );

    expect(
      await screen.findByRole('heading', { level: 1, name: 'Account not found' }),
    ).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Back to accounts' })).toHaveAttribute(
      'href',
      '/accounts',
    );
  });

  it('treats a malformed identifier as not found without a request', async () => {
    const admin = adminApi(undefined, { 'GET /accounts/not-an-id': () => ok({}) });
    renderApp('/accounts/not-an-id', admin);

    expect(
      await screen.findByRole('heading', { level: 1, name: 'Account not found' }),
    ).toBeInTheDocument();
    expect(admin.sent('GET /accounts/not-an-id')).toHaveLength(0);
  });

  it('shows an error with the request ID and a retry', async () => {
    renderApp(PATH, adminApi(undefined, { [`GET ${PATH}`]: () => refusal(429, 'RATE_LIMITED') }));

    expect(
      await screen.findByRole('heading', { name: 'This account could not be loaded' }),
    ).toBeInTheDocument();
    expect(screen.getByText(/req_00000000/)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Try again' })).toBeInTheDocument();
  });

  it('shows the largest balance as one figure', async () => {
    renderApp(PATH, detailsApi({ balanceMinor: 1_000_000_000 }));
    await heading();

    const balance = screen.getByRole('region', { name: 'Balance' });
    expect(within(balance).getByText('₪10,000,000.00')).toHaveClass('wrap-anywhere');
  });
});

describe('ACC-03 account transaction history', () => {
  it('requests the newest transactions without a search, and shows the empty state', async () => {
    const admin = detailsApi();
    renderApp(`${PATH}?section=transactions`, admin);
    await heading();

    expect(await screen.findByRole('heading', { name: 'No transactions yet' })).toBeInTheDocument();
    expect(screen.getByText('No money has moved on this account.')).toBeInTheDocument();
    expect(admin.sent(`GET ${HISTORY}`)[0]?.query.toString()).toBe(
      'page=1&pageSize=20&sort=createdAt&order=desc',
    );
    const tabs = screen.getByRole('navigation', { name: 'Account sections' });
    expect(within(tabs).getByRole('link', { name: 'Transaction history' })).toHaveAttribute(
      'aria-current',
      'page',
    );
    expect(screen.getByText('Current balance')).toBeInTheDocument();
  });

  it('signs amounts from this account, links the other account, and opens no transaction', async () => {
    const admin = detailsApi();
    admin.on(`GET ${HISTORY}`, () =>
      list([
        transactionDto(1),
        transactionDto(2, {
          type: 'deposit',
          source: undefined,
          destination: { id: accountId(1), accountNumber: 'ACC-TEST0001' },
          amountMinor: 20_000,
        }),
      ]),
    );
    renderApp(`${PATH}?section=transactions`, admin);
    await screen.findByRole('table', { name: 'Transactions of account ACC-TEST0001' });

    const outgoing = rowOf('Transactions of account ACC-TEST0001', 'TXN-TEST0001');
    expect(within(outgoing).getByText('−₪50.00')).toBeInTheDocument();
    expect(within(outgoing).getByRole('link', { name: 'ACC-TEST0002' })).toHaveAttribute(
      'href',
      `/accounts/${accountId(2)}`,
    );
    const incoming = rowOf('Transactions of account ACC-TEST0001', 'TXN-TEST0002');
    expect(within(incoming).getByText('+₪200.00')).toBeInTheDocument();
    expect(within(incoming).getByText('Cash')).toBeInTheDocument();
    // Each row opens TXN-02 (Stage 08, D7-09).
    expect(within(incoming).getByRole('link', { name: /TXN-TEST0002/ })).toHaveAttribute(
      'href',
      `/transactions/${id(0x202)}`,
    );
    expect(screen.queryByRole('button', { name: /Edit|Delete/ })).toBeNull();
  });

  it('keeps the type filter in the address beside the section', async () => {
    const admin = detailsApi();
    admin.on(`GET ${HISTORY}`, () => list([transactionDto(1)]));
    const { router } = renderApp(`${PATH}?section=transactions`, admin);
    await screen.findByRole('table', { name: 'Transactions of account ACC-TEST0001' });

    await userEvent.selectOptions(screen.getByRole('combobox', { name: 'Type' }), 'transfer');

    await waitFor(() => {
      expect(router.state.location.search).toBe('?section=transactions&type=transfer');
    });
    await waitFor(() => {
      expect(admin.sent(`GET ${HISTORY}`).at(-1)?.query.get('type')).toBe('transfer');
    });
  });

  it('keeps the header and tabs when the history fails', async () => {
    const admin = detailsApi();
    admin.on(`GET ${HISTORY}`, () => refusal(429, 'RATE_LIMITED'));
    renderApp(`${PATH}?section=transactions`, admin);
    await heading();

    expect(await screen.findByText('Transactions could not be loaded')).toBeInTheDocument();
    expect(screen.getByRole('navigation', { name: 'Account sections' })).toBeInTheDocument();
  });
});
