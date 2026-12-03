import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import type { PermissionKey } from '@/lib/permissions';
import { ok, refusal } from '@/test/session';
import {
  accountAcknowledgementDto,
  accountDto,
  accountId,
  adminApi,
  customerListDto,
  id,
  list,
  preloadAccountPages,
  pending,
  queryKeysText,
  renderApp,
  renderOpenAccountDialog,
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

const OPENED = accountDto(9, { balanceMinor: 0, accountNumber: 'ACC-NEW00009' });
const CUSTOMER_ACCOUNTS = `/customers/${id(7)}/accounts`;

function openApi(permissions?: readonly PermissionKey[]) {
  return adminApi(permissions, {
    'GET /accounts': () => list([]),
    'GET /customers': () => list([customerListDto(7), customerListDto(8)]),
    'POST /accounts': () => ok(OPENED, 201),
    [`GET /accounts/${accountId(9)}`]: () => ok(OPENED),
    [`GET /customers/${id(7)}`]: () => ok({}),
  });
}

async function openDialog() {
  await screen.findByRole('heading', { level: 1, name: 'Accounts' });
  const [opener] = await screen.findAllByRole('button', { name: 'Open account' });
  if (!opener) throw new Error('No Open account button.');
  await userEvent.click(opener);
  const dialog = await screen.findByRole('dialog', { name: 'Open account' });
  // The customers are listed once the search has answered.
  await within(dialog).findByText('2 active customers match.');
  return dialog;
}

async function choose(dialog: HTMLElement, accountType = 'savings') {
  await userEvent.selectOptions(within(dialog).getByRole('combobox', { name: 'Customer' }), id(7));
  await userEvent.selectOptions(
    within(dialog).getByRole('combobox', { name: 'Account type' }),
    accountType,
  );
}

const submitButton = (dialog: HTMLElement, name = 'Open account') =>
  within(dialog).getByRole('button', { name });

describe('ACC-D1 open account', () => {
  it('lists active customers only, validates, and sends nothing invalid', async () => {
    const admin = openApi();
    renderApp('/accounts', admin);
    const dialog = await openDialog();

    const search = admin.sent('GET /customers')[0]?.query;
    expect(search?.get('status')).toBe('active');
    expect(search?.has('search')).toBe(false);
    expect(
      within(dialog).getByText(
        'The account number is generated. It starts Active with ₪0.00 in ILS.',
      ),
    ).toBeInTheDocument();

    await userEvent.click(submitButton(dialog));

    await waitFor(() => {
      expect(
        within(dialog).getByRole('combobox', { name: 'Customer' }),
      ).toHaveAccessibleDescription(/Choose a customer\./);
    });
    expect(
      within(dialog).getByRole('combobox', { name: 'Account type' }),
    ).toHaveAccessibleDescription(/Choose an account type\./);
    expect(within(dialog).getByRole('combobox', { name: 'Customer' })).toHaveFocus();
    expect(admin.sent('POST /accounts')).toHaveLength(0);
  });

  it('sends only the customer and the type, then opens the new account', async () => {
    const admin = openApi();
    const { router } = renderApp('/accounts', admin);
    const dialog = await openDialog();
    await choose(dialog);
    await userEvent.click(submitButton(dialog));

    expect(await screen.findByText('Account opened with a balance of ₪0.00')).toBeInTheDocument();
    expect(admin.sent('POST /accounts')[0]?.body).toEqual({
      customerId: id(7),
      accountType: 'savings',
    });
    await waitFor(() => {
      expect(router.state.location.pathname).toBe(`/accounts/${accountId(9)}`);
    });
    expect(
      await screen.findByRole('heading', { level: 1, name: 'ACC-NEW00009' }),
    ).toBeInTheDocument();
    expect(screen.getByRole('region', { name: 'Balance' })).toHaveTextContent('₪0.00');
  });

  it('keeps the customer search out of the address and the query keys', async () => {
    const admin = openApi();
    const { router, queryClient } = renderApp('/accounts', admin);
    const dialog = await openDialog();

    await userEvent.type(
      within(dialog).getByRole('searchbox', { name: 'Find customer' }),
      'Family7{Enter}',
    );

    await waitFor(() => {
      expect(admin.sent('GET /customers').at(-1)?.query.get('search')).toBe('Family7');
    });
    expect(admin.sent('GET /customers').at(-1)?.query.get('status')).toBe('active');
    expect(router.state.location.search).toBe('');
    expect(queryKeysText(queryClient)).not.toContain('Family7');
  });

  it('stays on the list after an acknowledgement answer (D7-04)', async () => {
    const admin = openApi();
    admin.on('POST /accounts', () => ok(accountAcknowledgementDto(9), 201));
    const { router } = renderApp('/accounts', admin);
    const dialog = await openDialog();
    await choose(dialog);
    await userEvent.click(submitButton(dialog));

    expect(await screen.findByText('Account opened with a balance of ₪0.00')).toBeInTheDocument();
    expect(router.state.location.pathname).toBe('/accounts');
    expect(admin.sent(`GET /accounts/${accountId(9)}`)).toHaveLength(0);
  });

  it('keeps the dialog open after CUSTOMER_NOT_ACTIVE and asks for another customer', async () => {
    const admin = openApi();
    admin.on('POST /accounts', () => refusal(409, 'CUSTOMER_NOT_ACTIVE'));
    renderApp('/accounts', admin);
    const dialog = await openDialog();
    await choose(dialog);
    await userEvent.click(submitButton(dialog));

    expect(await within(dialog).findByText('This customer is not active')).toBeInTheDocument();
    expect(within(dialog).getByRole('combobox', { name: 'Customer' })).toHaveValue('');
    expect(within(dialog).getByRole('combobox', { name: 'Account type' })).toHaveValue('savings');
    expect(submitButton(dialog)).toBeInTheDocument();
  });

  it('keeps the dialog open after CUSTOMER_NOT_FOUND', async () => {
    const admin = openApi();
    admin.on('POST /accounts', () => refusal(404, 'CUSTOMER_NOT_FOUND'));
    renderApp('/accounts', admin);
    const dialog = await openDialog();
    await choose(dialog);
    await userEvent.click(submitButton(dialog));

    expect(await within(dialog).findByText('Customer not found')).toBeInTheDocument();
    expect(screen.getByRole('dialog', { name: 'Open account' })).toBeInTheDocument();
  });

  it('keeps the input after IDENTIFIER_GENERATION_FAILED and allows trying again', async () => {
    const admin = openApi();
    admin.on('POST /accounts', () => refusal(500, 'IDENTIFIER_GENERATION_FAILED'));
    renderApp('/accounts', admin);
    const dialog = await openDialog();
    await choose(dialog, 'current');
    await userEvent.click(submitButton(dialog));

    expect(await within(dialog).findByText('The account was not opened')).toBeInTheDocument();
    expect(within(dialog).getByRole('combobox', { name: 'Account type' })).toHaveValue('current');
    expect(submitButton(dialog)).toBeInTheDocument();
  });

  it('after an unknown outcome, reads the accounts before offering to send again', async () => {
    const admin = openApi();
    admin.on('POST /accounts', () => refusal(503, 'TRANSACTION_OUTCOME_UNKNOWN'));
    admin.on(`GET ${CUSTOMER_ACCOUNTS}`, () => list([accountDto(1)]));
    renderApp('/accounts', admin);
    const dialog = await openDialog();
    await choose(dialog);
    await userEvent.click(submitButton(dialog));

    expect(
      await within(dialog).findByText('We could not confirm whether the account was opened'),
    ).toBeInTheDocument();
    expect(within(dialog).queryByRole('button', { name: 'Open account' })).toBeNull();
    expect(within(dialog).getByRole('combobox', { name: 'Account type' })).toBeDisabled();

    await userEvent.click(within(dialog).getByRole('button', { name: 'Check accounts' }));

    expect(
      await within(dialog).findByText('Checked: no new account is visible for this customer'),
    ).toBeInTheDocument();
    expect(admin.sent(`GET ${CUSTOMER_ACCOUNTS}`)[0]?.query.has('search')).toBe(false);
    expect(admin.sent('POST /accounts')).toHaveLength(1);

    admin.on('POST /accounts', () => ok(OPENED, 201));
    await userEvent.click(submitButton(dialog, 'Send again'));

    expect(await screen.findByText('Account opened with a balance of ₪0.00')).toBeInTheDocument();
    expect(admin.sent('POST /accounts')).toHaveLength(2);
  });

  it('never claims success from a recent account of the same type, and offers no resend', async () => {
    const admin = openApi();
    admin.on('POST /accounts', () => refusal(503, 'TRANSACTION_OUTCOME_UNKNOWN'));
    admin.on(`GET ${CUSTOMER_ACCOUNTS}`, () =>
      list([accountDto(9, { accountNumber: 'ACC-NEW00009', createdAt: new Date().toISOString() })]),
    );
    renderApp('/accounts', admin);
    const dialog = await openDialog();
    await choose(dialog);
    await userEvent.click(submitButton(dialog));
    await userEvent.click(await within(dialog).findByRole('button', { name: 'Check accounts' }));

    expect(
      await within(dialog).findByText('An account of this type was opened recently'),
    ).toBeInTheDocument();
    expect(within(dialog).getByRole('link', { name: 'ACC-NEW00009' })).toHaveAttribute(
      'href',
      `/accounts/${accountId(9)}`,
    );
    expect(screen.queryByText('Account opened with a balance of ₪0.00')).not.toBeInTheDocument();
    expect(within(dialog).queryByRole('button', { name: /Open account|Send again/ })).toBeNull();
    expect(admin.sent('POST /accounts')).toHaveLength(1);
  });

  it('after CONCURRENT_MODIFICATION, keeps the values and offers to try again', async () => {
    const admin = openApi();
    admin.on('POST /accounts', () => refusal(409, 'CONCURRENT_MODIFICATION'));
    renderApp('/accounts', admin);
    const dialog = await openDialog();
    await choose(dialog);
    await userEvent.click(submitButton(dialog));

    expect(
      await within(dialog).findByText('Another change happened at the same time'),
    ).toBeInTheDocument();
    expect(submitButton(dialog, 'Try again')).toBeInTheDocument();
  });

  it('never submits a customer that a new search no longer shows (R7-F1)', async () => {
    const admin = openApi();
    let release: (response: Response) => void = () => undefined;
    admin.on('GET /customers', ({ query }) =>
      query.get('search') === 'Family8'
        ? new Promise<Response>((resolve) => {
            release = resolve;
          })
        : list([customerListDto(7), customerListDto(8)]),
    );
    renderApp('/accounts', admin);
    const dialog = await openDialog();
    await choose(dialog);
    const customer = within(dialog).getByRole('combobox', { name: 'Customer' });

    await userEvent.type(
      within(dialog).getByRole('searchbox', { name: 'Find customer' }),
      'Family8{Enter}',
    );
    // While the search runs, the chosen customer stays listed and selected.
    await within(dialog).findByText('Searching…');
    expect(customer).toHaveValue(id(7));
    expect(within(customer).getByRole('option', { name: /Given7 Family7/ })).toBeInTheDocument();

    release(list([customerListDto(8)]));
    await within(dialog).findByText('1 active customer match.');
    expect(customer).toHaveValue('');

    await userEvent.click(submitButton(dialog));
    await waitFor(() => {
      expect(customer).toHaveAccessibleDescription(/Choose a customer\./);
    });
    expect(admin.sent('POST /accounts')).toHaveLength(0);
  });

  it('never submits a customer hidden by a failed search (R7-RR1)', async () => {
    const admin = openApi();
    admin.on('GET /customers', ({ query }) =>
      query.get('search') === 'Family8'
        ? refusal(429, 'RATE_LIMITED')
        : list([customerListDto(7), customerListDto(8)]),
    );
    renderApp('/accounts', admin);
    const dialog = await openDialog();
    await choose(dialog);
    const customer = within(dialog).getByRole('combobox', { name: 'Customer' });

    await userEvent.type(
      within(dialog).getByRole('searchbox', { name: 'Find customer' }),
      'Family8{Enter}',
    );
    await within(dialog).findByText('Customers could not be loaded.');
    expect(customer).toHaveValue('');

    await userEvent.click(submitButton(dialog));
    await waitFor(() => {
      expect(customer).toHaveAccessibleDescription(/Choose a customer\./);
    });
    expect(admin.sent('POST /accounts')).toHaveLength(0);
  });

  it('offers no resend when the outcome cannot be checked without accounts.view', async () => {
    const admin = openApi(['accounts.create', 'customers.view']);
    admin.on('POST /accounts', () => refusal(503, 'TRANSACTION_OUTCOME_UNKNOWN'));
    renderOpenAccountDialog(admin, ['accounts.create', 'customers.view']);
    const dialog = await screen.findByRole('dialog', { name: 'Open account' });
    await within(dialog).findByText('2 active customers match.');
    await choose(dialog);
    await userEvent.click(submitButton(dialog));

    expect(await within(dialog).findByText(/Your role cannot view accounts/)).toBeInTheDocument();
    expect(within(dialog).queryByRole('button', { name: /Open account|Send again/ })).toBeNull();
    expect(within(dialog).queryByRole('button', { name: 'Check accounts' })).toBeNull();
    expect(admin.sent(`GET ${CUSTOMER_ACCOUNTS}`)).toHaveLength(0);
    expect(admin.sent('POST /accounts')).toHaveLength(1);
  });

  it('keeps the outcome open when the check fails', async () => {
    const admin = openApi();
    admin.on('POST /accounts', () => refusal(503, 'TRANSACTION_OUTCOME_UNKNOWN'));
    admin.on(`GET ${CUSTOMER_ACCOUNTS}`, () => refusal(429, 'RATE_LIMITED'));
    renderApp('/accounts', admin);
    const dialog = await openDialog();
    await choose(dialog);
    await userEvent.click(submitButton(dialog));
    await userEvent.click(await within(dialog).findByRole('button', { name: 'Check accounts' }));

    expect(
      await within(dialog).findByText('The accounts could not be checked'),
    ).toBeInTheDocument();
    expect(within(dialog).getByRole('button', { name: 'Check accounts' })).toBeInTheDocument();
    expect(within(dialog).queryByRole('button', { name: /Open account|Send again/ })).toBeNull();
    expect(admin.sent('POST /accounts')).toHaveLength(1);
  });

  it('cannot be dismissed while the request runs', async () => {
    const admin = openApi();
    admin.on('POST /accounts', pending);
    renderApp('/accounts', admin);
    const dialog = await openDialog();
    await choose(dialog);
    await userEvent.click(submitButton(dialog));
    await userEvent.keyboard('{Escape}');

    expect(within(dialog).getByRole('button', { name: 'Opening account…' })).toBeInTheDocument();
    expect(within(dialog).getByRole('button', { name: 'Cancel' })).toBeDisabled();
    expect(screen.getByRole('dialog', { name: 'Open account' })).toBeInTheDocument();
  });

  it('cannot be dismissed while the accounts are checked', async () => {
    const admin = openApi();
    admin.on('POST /accounts', () => refusal(503, 'TRANSACTION_OUTCOME_UNKNOWN'));
    admin.on(`GET ${CUSTOMER_ACCOUNTS}`, pending);
    renderApp('/accounts', admin);
    const dialog = await openDialog();
    await choose(dialog);
    await userEvent.click(submitButton(dialog));
    await userEvent.click(await within(dialog).findByRole('button', { name: 'Check accounts' }));
    await userEvent.keyboard('{Escape}');

    expect(within(dialog).getByRole('button', { name: 'Checking…' })).toBeInTheDocument();
    expect(within(dialog).getByRole('button', { name: 'Close' })).toBeDisabled();
    expect(screen.getByRole('dialog', { name: 'Open account' })).toBeInTheDocument();
  });

  it('closes without a discard prompt once the outcome is unknown (R7-F7)', async () => {
    const admin = openApi();
    admin.on('POST /accounts', () => refusal(503, 'TRANSACTION_OUTCOME_UNKNOWN'));
    renderApp('/accounts', admin);
    const dialog = await openDialog();
    await choose(dialog);
    await userEvent.click(submitButton(dialog));
    await within(dialog).findByText('We could not confirm whether the account was opened');

    await userEvent.click(within(dialog).getByRole('button', { name: 'Close' }));

    await waitFor(() => {
      expect(screen.queryByRole('dialog', { name: 'Open account' })).not.toBeInTheDocument();
    });
    expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument();
  });

  it('removes the submit after a refusal that cannot change, such as FORBIDDEN (R7-F3)', async () => {
    const admin = openApi();
    admin.on('POST /accounts', () => refusal(403, 'FORBIDDEN'));
    renderApp('/accounts', admin);
    const dialog = await openDialog();
    await choose(dialog);
    await userEvent.click(submitButton(dialog));

    expect(
      await within(dialog).findByText('You no longer have permission for this action'),
    ).toBeInTheDocument();
    expect(within(dialog).queryByRole('button', { name: 'Open account' })).toBeNull();
    expect(within(dialog).getByRole('button', { name: 'Close' })).toBeInTheDocument();
  });
});
