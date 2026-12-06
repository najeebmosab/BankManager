import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { PERMISSION_KEYS, type PermissionKey } from '@/lib/permissions';
import { ok, refusal } from '@/test/session';
import {
  accountDto,
  accountId,
  adminApi,
  customerDetailDto,
  id,
  list,
  preloadAccountPages,
  renderApp,
  rowOf,
  stubLayout,
} from './testing/account-test-kit';

beforeAll(preloadAccountPages);

beforeEach(() => {
  stubLayout();
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

const PROFILE = `/customers/${id(7)}`;
const SECTION = `${PROFILE}?section=accounts`;
const API_14 = `${PROFILE}/accounts`;
const CAPTION = 'Accounts of Given7 Family7';

const without = (...keys: PermissionKey[]) => PERMISSION_KEYS.filter((key) => !keys.includes(key));

function profileApi(
  customer: Record<string, unknown> = {},
  permissions?: readonly PermissionKey[],
  accounts: readonly unknown[] = [accountDto(1), accountDto(2, { status: 'frozen' })],
) {
  return adminApi(permissions, {
    [`GET ${PROFILE}`]: () => ok(customerDetailDto(7, customer)),
    [`GET ${API_14}`]: () => list(accounts),
  });
}

const sectionTabs = () =>
  within(screen.getByRole('navigation', { name: 'Customer sections' }))
    .getAllByRole('link')
    .map((tab) => tab.textContent.trim());

describe('CUS-03 customer profile: accounts', () => {
  it('lists the accounts of the customer without a search, newest first', async () => {
    const admin = profileApi();
    renderApp(SECTION, admin);
    await screen.findByRole('table', { name: CAPTION });

    expect(sectionTabs()).toEqual(['Personal information', 'Accounts', 'Transactions', 'Activity']);
    expect(
      within(screen.getByRole('navigation', { name: 'Customer sections' })).getByRole('link', {
        name: 'Accounts',
      }),
    ).toHaveAttribute('aria-current', 'page');
    expect(admin.sent(`GET ${API_14}`)[0]?.query.toString()).toBe(
      'page=1&pageSize=20&sort=createdAt&order=desc',
    );
    const row = rowOf(CAPTION, 'ACC-TEST0001');
    expect(within(row).getByText('₪1,250.00')).toBeInTheDocument();
    expect(within(row).getByRole('link', { name: /ACC-TEST0001/ })).toHaveAttribute(
      'href',
      `/accounts/${accountId(1)}`,
    );
    expect(within(rowOf(CAPTION, 'ACC-TEST0002')).getByText('Frozen')).toBeInTheDocument();
    expect(screen.queryByRole('region', { name: 'Personal information' })).not.toBeInTheDocument();
  });

  it('requests no account data on the personal information section', async () => {
    const admin = profileApi();
    renderApp(PROFILE, admin);
    await screen.findByRole('region', { name: 'Personal information' });

    expect(sectionTabs()).toEqual(['Personal information', 'Accounts', 'Transactions', 'Activity']);
    expect(admin.sent(`GET ${API_14}`)).toHaveLength(0);
  });

  it('has no Accounts tab and sends no API-14 request without accounts.view', async () => {
    const admin = profileApi({}, without('accounts.view'));
    renderApp(SECTION, admin);
    await screen.findByRole('region', { name: 'Personal information' });

    expect(sectionTabs()).toEqual(['Personal information', 'Transactions', 'Activity']);
    expect(admin.requests.some(({ path }) => path.includes('/accounts'))).toBe(false);
  });

  it('keeps the status filter in the address beside the section', async () => {
    const admin = profileApi();
    const { router } = renderApp(SECTION, admin);
    await screen.findByRole('table', { name: CAPTION });

    await userEvent.selectOptions(screen.getByRole('combobox', { name: 'Status' }), 'frozen');

    await waitFor(() => {
      expect(router.state.location.search).toBe('?section=accounts&status=frozen');
    });
    await waitFor(() => {
      expect(admin.sent(`GET ${API_14}`).at(-1)?.query.get('status')).toBe('frozen');
    });
  });

  it('opens an account for the customer, who is fixed in the dialog', async () => {
    const opened = accountDto(9, { balanceMinor: 0, accountNumber: 'ACC-NEW00009' });
    const admin = profileApi();
    admin.on('POST /accounts', () => ok(opened, 201));
    admin.on(`GET /accounts/${accountId(9)}`, () => ok(opened));
    const { router } = renderApp(SECTION, admin);
    await screen.findByRole('table', { name: CAPTION });

    await userEvent.click(screen.getByRole('button', { name: 'Open account' }));
    const dialog = await screen.findByRole('dialog', { name: 'Open account' });
    expect(within(dialog).queryByRole('searchbox')).not.toBeInTheDocument();
    expect(within(dialog).getByText('Given7 Family7')).toBeInTheDocument();
    await userEvent.selectOptions(
      within(dialog).getByRole('combobox', { name: 'Account type' }),
      'current',
    );
    await userEvent.click(within(dialog).getByRole('button', { name: 'Open account' }));

    expect(await screen.findByText('Account opened with a balance of ₪0.00')).toBeInTheDocument();
    expect(admin.sent('POST /accounts')[0]?.body).toEqual({
      customerId: id(7),
      accountType: 'current',
    });
    // No customer search was needed.
    expect(admin.sent('GET /customers')).toHaveLength(0);
    await waitFor(() => {
      expect(router.state.location.pathname).toBe(`/accounts/${accountId(9)}`);
    });
  });

  it('shows the blocked preselected view after CUSTOMER_NOT_ACTIVE', async () => {
    const admin = profileApi();
    admin.on('POST /accounts', () => refusal(409, 'CUSTOMER_NOT_ACTIVE'));
    renderApp(SECTION, admin);
    await screen.findByRole('table', { name: CAPTION });

    await userEvent.click(screen.getByRole('button', { name: 'Open account' }));
    const dialog = await screen.findByRole('dialog', { name: 'Open account' });
    await userEvent.selectOptions(
      within(dialog).getByRole('combobox', { name: 'Account type' }),
      'savings',
    );
    await userEvent.click(within(dialog).getByRole('button', { name: 'Open account' }));

    expect(await within(dialog).findByText('This customer is not active')).toBeInTheDocument();
    expect(within(dialog).queryByRole('button', { name: 'Open account' })).toBeNull();
    expect(within(dialog).getByRole('button', { name: 'Close' })).toBeInTheDocument();
  });

  it.each(['suspended', 'inactive'])(
    'never offers Open account for a %s customer and says why',
    async (status) => {
      renderApp(SECTION, profileApi({ status }));
      await screen.findByRole('table', { name: CAPTION });

      expect(screen.queryByRole('button', { name: 'Open account' })).not.toBeInTheDocument();
      expect(
        screen.getByText(
          `An account can be opened only for an active customer. This customer is ${status}.`,
        ),
      ).toBeInTheDocument();
    },
  );

  it('offers neither the action nor the reason without accounts.create', async () => {
    renderApp(SECTION, profileApi({ status: 'suspended' }, without('accounts.create')));
    await screen.findByRole('table', { name: CAPTION });

    expect(screen.queryByRole('button', { name: 'Open account' })).not.toBeInTheDocument();
    expect(screen.queryByText(/can be opened only for an active customer/)).toBeNull();
  });

  it('shows the empty state with the open action', async () => {
    renderApp(SECTION, profileApi({}, undefined, []));

    expect(await screen.findByRole('heading', { name: 'No accounts yet' })).toBeInTheDocument();
    expect(screen.getByText('No account has been opened for this customer.')).toBeVisible();
    expect(screen.getAllByRole('button', { name: 'Open account' })).toHaveLength(1);
  });

  it('keeps the header and tabs when the section fails', async () => {
    const admin = profileApi();
    admin.on(`GET ${API_14}`, () => refusal(429, 'RATE_LIMITED'));
    renderApp(SECTION, admin);

    expect(await screen.findByText('Accounts could not be loaded')).toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 1, name: 'Given7 Family7' })).toBeInTheDocument();
    expect(sectionTabs()).toEqual(['Personal information', 'Accounts', 'Transactions', 'Activity']);
  });
});

describe('CUS-D5 deactivation blocked by open accounts', () => {
  async function deactivate() {
    await screen.findByRole('heading', { level: 1, name: 'Given7 Family7' });
    await userEvent.click(screen.getByRole('button', { name: 'Deactivate' }));
    const dialog = await screen.findByRole('alertdialog', { name: 'Deactivate customer' });
    await userEvent.click(within(dialog).getByRole('button', { name: 'Deactivate customer' }));
    await screen.findByRole('alertdialog', { name: 'Deactivation is blocked' });
    return dialog;
  }

  it('lists the active and frozen accounts with accounts.view', async () => {
    const admin = adminApi(undefined, {
      [`GET ${PROFILE}`]: () => ok(customerDetailDto(7)),
      [`PATCH ${PROFILE}/status`]: () => refusal(409, 'CUSTOMER_HAS_OPEN_ACCOUNTS'),
      [`GET ${API_14}`]: ({ query }) =>
        list(
          query.get('status') === 'frozen'
            ? [accountDto(2, { status: 'frozen', balanceMinor: 0 })]
            : [accountDto(1)],
        ),
    });
    const { router } = renderApp(PROFILE, admin);
    const dialog = await deactivate();

    const accounts = await within(dialog).findByRole('list', { name: 'Open accounts' });
    expect(within(accounts).getByRole('link', { name: 'ACC-TEST0001' })).toHaveAttribute(
      'href',
      `/accounts/${accountId(1)}`,
    );
    expect(within(accounts).getByText('₪1,250.00')).toBeInTheDocument();
    expect(within(accounts).getByText('Frozen')).toBeInTheDocument();
    expect(within(accounts).getByText('₪0.00')).toBeInTheDocument();
    expect(
      admin
        .sent(`GET ${API_14}`)
        .map(({ query }) => query.get('status'))
        .sort(),
    ).toEqual(['active', 'frozen']);
    expect(within(dialog).queryByRole('button', { name: 'Deactivate customer' })).toBeNull();

    await userEvent.click(within(dialog).getByRole('link', { name: 'View accounts' }));

    await waitFor(() => {
      expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument();
    });
    expect(router.state.location.search).toBe('?section=accounts');
  });

  it('shows no account data and sends no account request without accounts.view', async () => {
    const admin = adminApi(without('accounts.view'), {
      [`GET ${PROFILE}`]: () => ok(customerDetailDto(7)),
      [`PATCH ${PROFILE}/status`]: () => refusal(409, 'CUSTOMER_HAS_OPEN_ACCOUNTS'),
      [`GET ${API_14}`]: () => list([accountDto(1)]),
    });
    renderApp(PROFILE, admin);
    const dialog = await deactivate();

    expect(within(dialog).getByText('This customer has open accounts')).toBeInTheDocument();
    expect(
      within(dialog).getByText(
        'Your role cannot view accounts. Ask a colleague with access to close them.',
      ),
    ).toBeInTheDocument();
    expect(within(dialog).queryByText('ACC-TEST0001')).toBeNull();
    expect(within(dialog).queryByRole('link', { name: 'View accounts' })).toBeNull();
    expect(admin.requests.some(({ path }) => path.includes('/accounts'))).toBe(false);
  });
});
