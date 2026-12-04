import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { PERMISSION_KEYS, type PermissionKey } from '@/lib/permissions';
import { ok, refusal } from '@/test/session';
import {
  accountAcknowledgementDto,
  accountDto,
  accountId,
  adminApi,
  customerDetailDto,
  id,
  list,
  pending,
  preloadAccountPages,
  renderApp,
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

const PATH = `/accounts/${accountId(1)}`;

function lifecycleApi(
  account: Record<string, unknown> = {},
  permissions?: readonly PermissionKey[],
) {
  return adminApi(permissions, {
    [`GET ${PATH}`]: () => ok(accountDto(1, account)),
    [`GET /customers/${id(7)}`]: () => ok(customerDetailDto(7)),
  });
}

async function open(action: string, title: string) {
  await screen.findByRole('heading', { level: 1, name: 'ACC-TEST0001' });
  const opener = screen.getByRole('button', { name: action });
  await userEvent.click(opener);
  const dialog = await screen.findByRole('alertdialog', { name: title });
  return { dialog, opener };
}

describe('ACC-D2 freeze account', () => {
  it('sends no body, then announces the change and shows the new status', async () => {
    const admin = lifecycleApi();
    admin.on(`POST ${PATH}/freeze`, () => {
      admin.on(`GET ${PATH}`, () => ok(accountDto(1, { status: 'frozen' })));
      return ok(accountDto(1, { status: 'frozen' }));
    });
    renderApp(PATH, admin);
    const { dialog } = await open('Freeze', 'Freeze account');

    expect(within(dialog).getByText('ACC-TEST0001')).toBeInTheDocument();
    expect(
      within(dialog).getByText('Savings account · Given7 Family7 · Balance ₪1,250.00'),
    ).toBeInTheDocument();
    expect(within(dialog).getByText(/The balance does not change\./)).toBeVisible();
    await userEvent.click(within(dialog).getByRole('button', { name: 'Freeze account' }));

    expect(await screen.findByText('Account frozen')).toBeInTheDocument();
    expect(admin.sent(`POST ${PATH}/freeze`)).toHaveLength(1);
    expect(admin.sent(`POST ${PATH}/freeze`)[0]?.body).toBeUndefined();
    expect(await screen.findByText('This account is frozen')).toBeInTheDocument();
  });

  it('closes on Escape and returns focus to the opener', async () => {
    renderApp(PATH, lifecycleApi());
    const { opener } = await open('Freeze', 'Freeze account');

    await userEvent.keyboard('{Escape}');

    await waitFor(() => {
      expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument();
    });
    expect(opener).toHaveFocus();
  });

  it('cannot be dismissed while the request runs', async () => {
    const admin = lifecycleApi();
    admin.on(`POST ${PATH}/freeze`, pending);
    renderApp(PATH, admin);
    const { dialog } = await open('Freeze', 'Freeze account');

    await userEvent.click(within(dialog).getByRole('button', { name: 'Freeze account' }));
    await userEvent.keyboard('{Escape}');

    expect(within(dialog).getByRole('button', { name: 'Freezing…' })).toHaveAttribute(
      'aria-busy',
      'true',
    );
    expect(within(dialog).getByRole('button', { name: 'Cancel' })).toBeDisabled();
    expect(screen.getByRole('alertdialog')).toBeInTheDocument();
  });

  it('accepts an acknowledgement answer (D7-04)', async () => {
    const admin = lifecycleApi();
    admin.on(`POST ${PATH}/freeze`, () => ok(accountAcknowledgementDto(1, { status: 'frozen' })));
    const { queryClient } = renderApp(PATH, admin);
    const { dialog } = await open('Freeze', 'Freeze account');
    await userEvent.click(within(dialog).getByRole('button', { name: 'Freeze account' }));

    expect(await screen.findByText('Account frozen')).toBeInTheDocument();
    // The acknowledgement never stands in for the record (D7-04).
    const cached: unknown = queryClient.getQueryData(['accounts', 'detail', accountId(1)]);
    expect(cached).toHaveProperty('balanceMinor', 125_000);
    expect(cached).toHaveProperty('customerId', id(7));
  });

  it('explains INVALID_STATUS_TRANSITION from the current status without a submit', async () => {
    const admin = lifecycleApi();
    renderApp(PATH, admin);
    const { dialog } = await open('Freeze', 'Freeze account');

    // Someone froze the account meanwhile.
    admin.on(`POST ${PATH}/freeze`, () => refusal(409, 'INVALID_STATUS_TRANSITION'));
    admin.on(`GET ${PATH}`, () => ok(accountDto(1, { status: 'frozen' })));
    await userEvent.click(within(dialog).getByRole('button', { name: 'Freeze account' }));

    expect(
      await screen.findByRole('alertdialog', { name: 'This change is not available' }),
    ).toBeInTheDocument();
    expect(within(dialog).getByText('Current status: Frozen')).toBeInTheDocument();
    expect(within(dialog).getByText('Only an active account can be frozen.')).toBeInTheDocument();
    expect(within(dialog).queryByRole('button', { name: /Freeze/ })).not.toBeInTheDocument();
    expect(admin.sent(`POST ${PATH}/freeze`)).toHaveLength(1);
  });

  it('after an unknown outcome, checks the account and closes when it already changed', async () => {
    const admin = lifecycleApi();
    admin.on(`POST ${PATH}/freeze`, () => refusal(503, 'TRANSACTION_OUTCOME_UNKNOWN'));
    renderApp(PATH, admin);
    const { dialog } = await open('Freeze', 'Freeze account');
    await userEvent.click(within(dialog).getByRole('button', { name: 'Freeze account' }));

    expect(
      await within(dialog).findByText('We could not confirm whether the change was saved'),
    ).toBeInTheDocument();
    expect(within(dialog).queryByRole('button', { name: 'Freeze account' })).toBeNull();

    admin.on(`GET ${PATH}`, () => ok(accountDto(1, { status: 'frozen' })));
    await userEvent.click(within(dialog).getByRole('button', { name: 'Check status' }));

    // The record shows the change; this request is not claimed to have made it.
    expect(await screen.findByText('The account is already frozen.')).toBeInTheDocument();
    expect(screen.queryByText('Account frozen')).not.toBeInTheDocument();
    expect(admin.sent(`POST ${PATH}/freeze`)).toHaveLength(1);
  });

  it('after an unknown outcome and no visible change, offers to send again', async () => {
    const admin = lifecycleApi();
    admin.on(`POST ${PATH}/freeze`, () => refusal(503, 'TRANSACTION_OUTCOME_UNKNOWN'));
    renderApp(PATH, admin);
    const { dialog } = await open('Freeze', 'Freeze account');
    await userEvent.click(within(dialog).getByRole('button', { name: 'Freeze account' }));
    await userEvent.click(await within(dialog).findByRole('button', { name: 'Check status' }));

    expect(
      await within(dialog).findByText('Checked: no change is visible on the record'),
    ).toBeInTheDocument();
    expect(admin.sent(`POST ${PATH}/freeze`)).toHaveLength(1);
    expect(within(dialog).getByRole('button', { name: 'Send again' })).toBeInTheDocument();
  });

  it('treats a lost answer as an unknown outcome, never as a failure', async () => {
    const admin = lifecycleApi();
    admin.on(`POST ${PATH}/freeze`, () => refusal(500, 'INTERNAL_ERROR'));
    renderApp(PATH, admin);
    const { dialog } = await open('Freeze', 'Freeze account');
    await userEvent.click(within(dialog).getByRole('button', { name: 'Freeze account' }));

    expect(
      await within(dialog).findByText('We could not confirm whether the change was saved'),
    ).toBeInTheDocument();
    expect(within(dialog).getByRole('button', { name: 'Check status' })).toBeInTheDocument();
  });

  it('after CONCURRENT_MODIFICATION, reads the account and offers to try again', async () => {
    const admin = lifecycleApi();
    admin.on(`POST ${PATH}/freeze`, () => refusal(409, 'CONCURRENT_MODIFICATION'));
    renderApp(PATH, admin);
    const { dialog } = await open('Freeze', 'Freeze account');
    const reads = admin.sent(`GET ${PATH}`).length;
    await userEvent.click(within(dialog).getByRole('button', { name: 'Freeze account' }));

    expect(
      await within(dialog).findByText('Another change happened at the same time'),
    ).toBeInTheDocument();
    expect(admin.sent(`GET ${PATH}`).length).toBe(reads + 1);
    expect(within(dialog).getByRole('button', { name: 'Try again' })).toBeInTheDocument();
  });

  it('is not offered without accounts.freeze', async () => {
    renderApp(
      PATH,
      lifecycleApi(
        {},
        PERMISSION_KEYS.filter((key) => key !== 'accounts.freeze'),
      ),
    );
    await screen.findByRole('heading', { level: 1, name: 'ACC-TEST0001' });

    expect(screen.queryByRole('button', { name: 'Freeze' })).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Close account' })).toBeInTheDocument();
  });
});

describe('ACC-D3 unfreeze account', () => {
  it('returns a frozen account to active without a body', async () => {
    const admin = lifecycleApi({ status: 'frozen' });
    admin.on(`POST ${PATH}/unfreeze`, () => ok(accountDto(1, { status: 'active' })));
    renderApp(PATH, admin);
    const { dialog } = await open('Unfreeze', 'Unfreeze account');

    expect(within(dialog).getByText('The status returns to Active.')).toBeInTheDocument();
    await userEvent.click(within(dialog).getByRole('button', { name: 'Unfreeze account' }));

    expect(await screen.findByText('Account unfrozen')).toBeInTheDocument();
    expect(admin.sent(`POST ${PATH}/unfreeze`)[0]?.body).toBeUndefined();
  });

  it('explains an account that is already active', async () => {
    const admin = lifecycleApi({ status: 'frozen' });
    renderApp(PATH, admin);
    const { dialog } = await open('Unfreeze', 'Unfreeze account');

    admin.on(`POST ${PATH}/unfreeze`, () => refusal(409, 'INVALID_STATUS_TRANSITION'));
    admin.on(`GET ${PATH}`, () => ok(accountDto(1, { status: 'active' })));
    await userEvent.click(within(dialog).getByRole('button', { name: 'Unfreeze account' }));

    expect(await within(dialog).findByText('Current status: Active')).toBeInTheDocument();
    expect(within(dialog).getByText('Only a frozen account can be unfrozen.')).toBeInTheDocument();
    expect(within(dialog).queryByRole('button', { name: 'Unfreeze account' })).toBeNull();
  });
});

describe('ACC-D4 close account', () => {
  it('warns that closing is permanent, then closes a zero-balance account', async () => {
    const admin = lifecycleApi({ balanceMinor: 0 });
    admin.on(`POST ${PATH}/close`, () =>
      ok(
        accountDto(1, { balanceMinor: 0, status: 'closed', closedAt: '2026-12-03T09:00:00.000Z' }),
      ),
    );
    renderApp(PATH, admin);
    const { dialog } = await open('Close account', 'Close account');

    expect(within(dialog).getByText('This cannot be undone')).toBeVisible();
    expect(
      within(dialog).getByText('A closed account can never be reopened, frozen, or used.'),
    ).toBeVisible();
    await userEvent.click(
      within(dialog).getByRole('button', { name: 'Close account permanently' }),
    );

    expect(await screen.findByText('Account closed')).toBeInTheDocument();
    expect(admin.sent(`POST ${PATH}/close`)[0]?.body).toBeUndefined();
  });

  it('shows the blocked view for a known non-zero balance and sends nothing', async () => {
    const admin = lifecycleApi();
    renderApp(PATH, admin);
    const { dialog } = await open('Close account', 'The account cannot be closed yet');

    expect(within(dialog).getByText('The balance must be exactly ₪0.00')).toBeInTheDocument();
    // An actor who may empty the account is told to (Stage 08); the dialog itself
    // starts no money movement.
    expect(
      within(dialog).getByText('Withdraw or transfer the whole balance, then close the account.'),
    ).toBeInTheDocument();
    expect(within(dialog).queryByRole('button', { name: /permanently/ })).toBeNull();
    expect(within(dialog).queryByRole('button', { name: /Withdraw|Transfer/ })).toBeNull();
    expect(within(dialog).getByRole('button', { name: 'Close' })).toBeInTheDocument();
    expect(admin.sent(`POST ${PATH}/close`)).toHaveLength(0);
  });

  it('shows the blocked view when a balance arrived after the dialog opened', async () => {
    const admin = lifecycleApi({ balanceMinor: 0 });
    renderApp(PATH, admin);
    const { dialog } = await open('Close account', 'Close account');

    admin.on(`POST ${PATH}/close`, () => refusal(409, 'ACCOUNT_BALANCE_NOT_ZERO'));
    admin.on(`GET ${PATH}`, () => ok(accountDto(1, { balanceMinor: 500 })));
    await userEvent.click(
      within(dialog).getByRole('button', { name: 'Close account permanently' }),
    );

    expect(
      await screen.findByRole('alertdialog', { name: 'The account cannot be closed yet' }),
    ).toBeInTheDocument();
    expect(within(dialog).getByText(/Balance ₪5\.00/)).toBeInTheDocument();
    expect(within(dialog).queryByRole('button', { name: /permanently/ })).toBeNull();
  });

  it('explains a frozen account and offers Unfreeze with permission', async () => {
    const admin = lifecycleApi({ balanceMinor: 0 });
    renderApp(PATH, admin);
    const { dialog } = await open('Close account', 'Close account');

    // Someone froze the account meanwhile.
    admin.on(`POST ${PATH}/close`, () => refusal(409, 'INVALID_STATUS_TRANSITION'));
    admin.on(`GET ${PATH}`, () => ok(accountDto(1, { balanceMinor: 0, status: 'frozen' })));
    await userEvent.click(
      within(dialog).getByRole('button', { name: 'Close account permanently' }),
    );

    expect(
      await screen.findByRole('alertdialog', { name: 'A frozen account cannot be closed' }),
    ).toBeInTheDocument();
    expect(within(dialog).getByText('Unfreeze the account first')).toBeInTheDocument();
    await userEvent.click(within(dialog).getByRole('button', { name: 'Unfreeze' }));

    expect(
      await screen.findByRole('alertdialog', { name: 'Unfreeze account' }),
    ).toBeInTheDocument();
  });

  it('offers no Unfreeze in the frozen blocked view without accounts.unfreeze', async () => {
    const admin = lifecycleApi(
      { balanceMinor: 0 },
      PERMISSION_KEYS.filter((key) => key !== 'accounts.unfreeze'),
    );
    renderApp(PATH, admin);
    const { dialog } = await open('Close account', 'Close account');

    admin.on(`POST ${PATH}/close`, () => refusal(409, 'INVALID_STATUS_TRANSITION'));
    admin.on(`GET ${PATH}`, () => ok(accountDto(1, { balanceMinor: 0, status: 'frozen' })));
    await userEvent.click(
      within(dialog).getByRole('button', { name: 'Close account permanently' }),
    );

    expect(await within(dialog).findByText('Unfreeze the account first')).toBeInTheDocument();
    expect(within(dialog).queryByRole('button', { name: 'Unfreeze' })).toBeNull();
  });

  it('explains an account that is already closed', async () => {
    const admin = lifecycleApi({ balanceMinor: 0 });
    renderApp(PATH, admin);
    const { dialog } = await open('Close account', 'Close account');

    admin.on(`POST ${PATH}/close`, () => refusal(409, 'INVALID_STATUS_TRANSITION'));
    admin.on(`GET ${PATH}`, () =>
      ok(
        accountDto(1, { balanceMinor: 0, status: 'closed', closedAt: '2026-12-03T09:00:00.000Z' }),
      ),
    );
    await userEvent.click(
      within(dialog).getByRole('button', { name: 'Close account permanently' }),
    );

    expect(await within(dialog).findByText('Current status: Closed')).toBeInTheDocument();
    expect(within(dialog).getByText('The account is already closed.')).toBeInTheDocument();
  });

  it('closes from a list row menu as well', async () => {
    const admin = adminApi(undefined, {
      'GET /accounts': () => list([accountDto(1, { balanceMinor: 0 })]),
      [`POST ${PATH}/close`]: () =>
        ok(
          accountDto(1, {
            balanceMinor: 0,
            status: 'closed',
            closedAt: '2026-12-03T09:00:00.000Z',
          }),
        ),
    });
    renderApp('/accounts', admin);
    await screen.findByRole('table', { name: 'Accounts' });

    await userEvent.click(
      within(screen.getByRole('table', { name: 'Accounts' })).getByRole('button', {
        name: 'Actions for account ACC-TEST0001',
      }),
    );
    await userEvent.click(await screen.findByRole('menuitem', { name: 'Close account' }));
    const dialog = await screen.findByRole('alertdialog', { name: 'Close account' });
    await userEvent.click(
      within(dialog).getByRole('button', { name: 'Close account permanently' }),
    );

    expect(await screen.findByText('Account closed')).toBeInTheDocument();
  });

  it('after an unknown outcome, closes when the account is already closed', async () => {
    const admin = lifecycleApi({ balanceMinor: 0 });
    admin.on(`POST ${PATH}/close`, () => refusal(503, 'TRANSACTION_OUTCOME_UNKNOWN'));
    renderApp(PATH, admin);
    const { dialog } = await open('Close account', 'Close account');
    await userEvent.click(
      within(dialog).getByRole('button', { name: 'Close account permanently' }),
    );
    expect(
      await within(dialog).findByText('We could not confirm whether the change was saved'),
    ).toBeInTheDocument();
    expect(within(dialog).queryByRole('button', { name: /permanently/ })).toBeNull();

    admin.on(`GET ${PATH}`, () =>
      ok(
        accountDto(1, { balanceMinor: 0, status: 'closed', closedAt: '2026-12-03T09:00:00.000Z' }),
      ),
    );
    await userEvent.click(within(dialog).getByRole('button', { name: 'Check status' }));

    expect(await screen.findByText('The account is already closed.')).toBeInTheDocument();
    expect(screen.queryByText('Account closed')).not.toBeInTheDocument();
    expect(admin.sent(`POST ${PATH}/close`)).toHaveLength(1);
  });

  it('offers to try again when the account was emptied after ACCOUNT_BALANCE_NOT_ZERO (R7-F2)', async () => {
    const admin = lifecycleApi({ balanceMinor: 0 });
    renderApp(PATH, admin);
    const { dialog } = await open('Close account', 'Close account');

    admin.on(`POST ${PATH}/close`, () => refusal(409, 'ACCOUNT_BALANCE_NOT_ZERO'));
    await userEvent.click(
      within(dialog).getByRole('button', { name: 'Close account permanently' }),
    );

    expect(
      await within(dialog).findByText('Another change happened at the same time'),
    ).toBeInTheDocument();
    expect(within(dialog).getByRole('button', { name: 'Try again' })).toBeInTheDocument();
  });

  it('describes a blocked view by its explanation (R7-F5)', async () => {
    renderApp(PATH, lifecycleApi());
    const { dialog } = await open('Close account', 'The account cannot be closed yet');

    expect(dialog).toHaveAccessibleDescription(/The account still holds money\./);
  });
});

describe('ACC-D2 to ACC-D4 refusals and failed checks', () => {
  it('keeps the request ID and offers another check when the check fails (R7-F6)', async () => {
    const admin = lifecycleApi();
    admin.on(`POST ${PATH}/freeze`, () => refusal(503, 'TRANSACTION_OUTCOME_UNKNOWN'));
    renderApp(PATH, admin);
    const { dialog } = await open('Freeze', 'Freeze account');
    await userEvent.click(within(dialog).getByRole('button', { name: 'Freeze account' }));
    await within(dialog).findByText('We could not confirm whether the change was saved');

    admin.on(`GET ${PATH}`, () => refusal(429, 'RATE_LIMITED'));
    await userEvent.click(within(dialog).getByRole('button', { name: 'Check status' }));
    expect(await within(dialog).findByText('The account could not be checked')).toBeInTheDocument();
    expect(within(dialog).getByText(/Request ID req_00000000/)).toBeInTheDocument();

    const reads = admin.sent(`GET ${PATH}`).length;
    await userEvent.click(within(dialog).getByRole('button', { name: 'Check status' }));
    await waitFor(() => {
      expect(admin.sent(`GET ${PATH}`)).toHaveLength(reads + 1);
    });
    expect(await within(dialog).findByRole('button', { name: 'Check status' })).toBeEnabled();
    expect(within(dialog).getByText('The account could not be checked')).toBeInTheDocument();
    expect(within(dialog).getByText(/Request ID req_00000000/)).toBeInTheDocument();
    expect(within(dialog).queryByRole('button', { name: /Freeze account|Send again/ })).toBeNull();
    expect(admin.sent(`POST ${PATH}/freeze`)).toHaveLength(1);
  });

  it('removes the submit after FORBIDDEN', async () => {
    const admin = lifecycleApi();
    admin.on(`POST ${PATH}/freeze`, () => refusal(403, 'FORBIDDEN'));
    renderApp(PATH, admin);
    const { dialog } = await open('Freeze', 'Freeze account');
    await userEvent.click(within(dialog).getByRole('button', { name: 'Freeze account' }));

    expect(
      await within(dialog).findByText('You no longer have permission for this action'),
    ).toBeInTheDocument();
    expect(within(dialog).queryByRole('button', { name: 'Freeze account' })).toBeNull();
    expect(within(dialog).getByRole('button', { name: 'Close' })).toBeInTheDocument();
  });

  it('explains ACCOUNT_NOT_FOUND without a submit', async () => {
    const admin = lifecycleApi({ status: 'frozen' });
    admin.on(`POST ${PATH}/unfreeze`, () => refusal(404, 'ACCOUNT_NOT_FOUND'));
    renderApp(PATH, admin);
    const { dialog } = await open('Unfreeze', 'Unfreeze account');
    await userEvent.click(within(dialog).getByRole('button', { name: 'Unfreeze account' }));

    expect(await within(dialog).findByText('Account not found')).toBeInTheDocument();
    expect(within(dialog).queryByRole('button', { name: 'Unfreeze account' })).toBeNull();
  });
});
