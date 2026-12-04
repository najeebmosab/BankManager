/**
 * TXN-D1 to D3 under ADR-014 B+ (design delta 0.2.0 + B+), through the real routes,
 * session, and transport: review before sending (T-UI-09), one request per confirmation
 * (T-UI-10), no automatic execution after an uncertain registration (T-OPS-11), the
 * blocked state (FD-02), and amber unknown outcomes. All data is synthetic.
 */
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { ok } from '@/test/session';
import {
  accountId,
  failure,
  id,
  moneyApi,
  moneyTransactionDto,
  operationDto,
  pending,
  preloadTransactionPages,
  renderApp,
  reviewWithdrawal,
  startOperation,
  stubLayout,
} from './testing/transaction-test-kit';

beforeAll(preloadTransactionPages);

beforeEach(() => {
  stubLayout();
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

const REGISTER = 'POST /transactions/operations';
const WITHDRAW = 'POST /transactions/withdraw';
const CANCEL_BY_KEY = 'POST /transactions/operations/cancel';

describe('TXN-D2 review and confirmation (T-UI-09, T-UI-10)', () => {
  it('sends nothing before Confirm, then registers and executes once with one key', async () => {
    const admin = moneyApi(undefined, {
      [REGISTER]: () => ok(operationDto('pending'), 201),
      [WITHDRAW]: () => ok(moneyTransactionDto(), 201),
    });
    renderApp('/transactions', admin);
    const dialog = await startOperation('Withdraw');
    const review = await reviewWithdrawal(dialog);

    expect(admin.sent(REGISTER)).toHaveLength(0);
    expect(within(review).getByText('Nothing has been sent yet. Check every value.')).toBeVisible();
    // The confirm button names the verb and the amount; it never has initial focus.
    const confirm = within(review).getByRole('button', { name: 'Withdraw ₪1,250.00' });
    expect(confirm).not.toHaveFocus();
    expect(within(review).queryByText(/balance after/i)).not.toBeInTheDocument();

    // A double activation sends one request.
    await userEvent.dblClick(confirm);
    const receipt = await screen.findByRole('dialog', { name: 'Withdrawal completed' });
    expect(within(receipt).getByText('Withdrawal of ₪1,250.00 was recorded.')).toBeVisible();
    expect(within(receipt).getByText('TXN-TEST0001')).toBeVisible();

    expect(admin.sent(REGISTER)).toHaveLength(1);
    expect(admin.sent(WITHDRAW)).toHaveLength(1);
    const key = admin.sent(REGISTER)[0]?.headers.get('Idempotency-Key');
    expect(key).toMatch(/^[0-9a-f-]{36}$/);
    expect(admin.sent(WITHDRAW)[0]?.headers.get('Idempotency-Key')).toBe(key);
    expect(admin.sent(REGISTER)[0]?.body).toStrictEqual({
      operation: 'withdrawal',
      sourceAccountId: accountId(1),
      amountMinor: 125_000,
      description: 'Cash withdrawal at counter',
    });
    // Nothing financial is kept in browser storage (B+).
    expect(window.localStorage.length).toBe(0);
    expect(window.sessionStorage.length).toBe(0);
  });

  it('parses the typed amount exactly and refuses a third decimal (T-FIN-23)', async () => {
    const admin = moneyApi();
    renderApp('/transactions', admin);
    const dialog = await startOperation('Withdraw');
    await userEvent.click(await within(dialog).findByRole('radio', { name: /ACC-TEST0001/ }));
    await userEvent.type(within(dialog).getByRole('textbox', { name: 'Amount' }), '12.505');
    await userEvent.type(within(dialog).getByRole('textbox', { name: 'Description' }), 'x');
    await userEvent.click(within(dialog).getByRole('button', { name: 'Review' }));
    await waitFor(() => {
      expect(within(dialog).getByRole('textbox', { name: 'Amount' })).toHaveAccessibleDescription(
        /Use at most two decimal places\./,
      );
    });
    expect(admin.sent(REGISTER)).toHaveLength(0);
  });

  it('keeps the entry on Back and creates a new key for each confirmation', async () => {
    const admin = moneyApi(undefined, {
      [REGISTER]: () => failure(429, 'RATE_LIMITED'),
    });
    renderApp('/transactions', admin);
    const dialog = await startOperation('Withdraw');
    let review = await reviewWithdrawal(dialog);
    await userEvent.click(within(review).getByRole('button', { name: 'Back' }));
    const details = await screen.findByRole('dialog', { name: 'New withdrawal' });
    expect(within(details).getByRole('textbox', { name: 'Amount' })).toHaveValue('1250');

    await userEvent.click(within(details).getByRole('button', { name: 'Review' }));
    review = await screen.findByRole('dialog', { name: 'Review withdrawal' });
    await userEvent.click(within(review).getByRole('button', { name: 'Withdraw ₪1,250.00' }));
    // Refused at registration: nothing stored, so no money moved; back to details.
    const refused = await screen.findByRole('dialog', { name: 'New withdrawal' });
    expect(await within(refused).findByText('Too many requests')).toBeVisible();
    expect(within(refused).getByText(/no money moved/)).toBeVisible();

    await userEvent.click(within(refused).getByRole('button', { name: 'Review' }));
    review = await screen.findByRole('dialog', { name: 'Review withdrawal' });
    await userEvent.click(within(review).getByRole('button', { name: 'Withdraw ₪1,250.00' }));
    await within(await screen.findByRole('dialog', { name: 'New withdrawal' })).findByText(
      'Too many requests',
    );
    const keys = admin.sent(REGISTER).map((request) => request.headers.get('Idempotency-Key'));
    expect(keys).toHaveLength(2);
    expect(new Set(keys).size).toBe(2);
    expect(admin.sent(WITHDRAW)).toHaveLength(0);
  });

  it('locks the dialog while sending: no close control, Escape ignored', async () => {
    const admin = moneyApi(undefined, { [REGISTER]: () => pending() });
    renderApp('/transactions', admin);
    const review = await reviewWithdrawal(await startOperation('Withdraw'));
    await userEvent.click(within(review).getByRole('button', { name: 'Withdraw ₪1,250.00' }));
    const sending = await screen.findByRole('dialog', { name: 'Sending withdrawal…' });
    expect(within(sending).queryByRole('button', { name: 'Close dialog' })).not.toBeInTheDocument();
    await userEvent.keyboard('{Escape}');
    expect(screen.getByRole('dialog', { name: 'Sending withdrawal…' })).toBeVisible();
    expect(sending).toHaveAttribute('aria-busy', 'true');
  });
});

describe('definitive and unknown outcomes', () => {
  it('shows a stored rejection as closed, with no money moved', async () => {
    const admin = moneyApi(undefined, {
      [REGISTER]: () => ok(operationDto('pending'), 201),
      [WITHDRAW]: () => failure(422, 'INSUFFICIENT_BALANCE'),
    });
    renderApp('/transactions', admin);
    const review = await reviewWithdrawal(await startOperation('Withdraw'));
    await userEvent.click(within(review).getByRole('button', { name: 'Withdraw ₪1,250.00' }));
    const result = await screen.findByRole('dialog', { name: 'Withdrawal not performed' });
    expect(within(result).getByRole('alert')).toHaveTextContent(
      /Not enough balance.*No money moved\. This operation is closed/,
    );
    // No figure or ownership detail in the message.
    expect(within(result).getByRole('alert')).not.toHaveTextContent(/₪/);
  });

  it('shows a lost execution answer as an amber alertdialog and retries with the same key', async () => {
    let attempts = 0;
    const admin = moneyApi(undefined, {
      [REGISTER]: () => ok(operationDto('pending'), 201),
      [WITHDRAW]: () => {
        attempts += 1;
        return attempts === 1
          ? failure(503, 'TRANSACTION_OUTCOME_UNKNOWN')
          : new Response(JSON.stringify({ success: true, data: moneyTransactionDto() }), {
              status: 201,
              headers: { 'Idempotent-Replayed': 'true' },
            });
      },
    });
    renderApp('/transactions', admin);
    const review = await reviewWithdrawal(await startOperation('Withdraw'));
    await userEvent.click(within(review).getByRole('button', { name: 'Withdraw ₪1,250.00' }));

    const unknown = await screen.findByRole('alertdialog', { name: 'Outcome not confirmed' });
    expect(unknown).toHaveAccessibleDescription(/It may or may not have been completed\./);
    expect(unknown).not.toHaveTextContent(/failed/i);
    expect(within(unknown).getByText('Do not enter this operation again')).toBeVisible();

    await userEvent.click(
      within(unknown).getByRole('button', { name: 'Retry withdrawal ₪1,250.00' }),
    );
    const receipt = await screen.findByRole('dialog', { name: 'Withdrawal completed' });
    expect(within(receipt).getByText('This is the original result')).toBeVisible();
    const keys = admin.sent(WITHDRAW).map((request) => request.headers.get('Idempotency-Key'));
    expect(keys).toHaveLength(2);
    expect(keys[1]).toBe(keys[0]);
    expect(admin.sent(REGISTER)).toHaveLength(1);
  });

  it('never executes after a lost registration; cancelling by key settles it (R8, T-OPS-11)', async () => {
    const admin = moneyApi(undefined, {
      [REGISTER]: () => {
        throw new TypeError('Failed to fetch');
      },
      [CANCEL_BY_KEY]: () => ok(operationDto('cancelled', { operation: null }), 200),
    });
    renderApp('/transactions', admin);
    const review = await reviewWithdrawal(await startOperation('Withdraw'));
    await userEvent.click(within(review).getByRole('button', { name: 'Withdraw ₪1,250.00' }));

    const lost = await screen.findByRole('alertdialog', { name: 'Registration not confirmed' });
    expect(lost).toHaveAccessibleDescription(/has not been performed/);
    expect(admin.sent(WITHDRAW)).toHaveLength(0);
    // Escape does not drop the in-memory key; only the explicit button closes.
    expect(within(lost).queryByRole('button', { name: 'Close dialog' })).not.toBeInTheDocument();
    await userEvent.keyboard('{Escape}');
    expect(screen.getByRole('alertdialog', { name: 'Registration not confirmed' })).toBeVisible();

    await userEvent.click(within(lost).getByRole('button', { name: 'Cancel this request' }));
    const cancelled = await screen.findByRole('dialog', { name: 'Withdrawal cancelled' });
    expect(
      within(cancelled).getByText(/It will never be performed\. No money moved\./),
    ).toBeVisible();
    expect(admin.sent(CANCEL_BY_KEY)[0]?.headers.get('Idempotency-Key')).toBe(
      admin.sent(REGISTER)[0]?.headers.get('Idempotency-Key'),
    );
    expect(admin.sent(WITHDRAW)).toHaveLength(0);
  });

  it('a retried registration performs nothing until the employee confirms (T-OPS-11)', async () => {
    let registrations = 0;
    const admin = moneyApi(undefined, {
      [REGISTER]: () => {
        registrations += 1;
        return registrations === 1
          ? failure(503, 'TRANSACTION_OUTCOME_UNKNOWN')
          : ok(operationDto('pending'), 201);
      },
      [WITHDRAW]: () => ok(moneyTransactionDto(), 201),
    });
    renderApp('/transactions', admin);
    const review = await reviewWithdrawal(await startOperation('Withdraw'));
    await userEvent.click(within(review).getByRole('button', { name: 'Withdraw ₪1,250.00' }));
    const lost = await screen.findByRole('alertdialog', { name: 'Registration not confirmed' });

    await userEvent.click(within(lost).getByRole('button', { name: 'Retry registration' }));
    const registered = await screen.findByRole('dialog', { name: 'Confirm the withdrawal' });
    expect(admin.sent(REGISTER)).toHaveLength(2);
    expect(admin.sent(WITHDRAW)).toHaveLength(0);

    await userEvent.click(within(registered).getByRole('button', { name: 'Withdraw ₪1,250.00' }));
    await screen.findByRole('dialog', { name: 'Withdrawal completed' });
    expect(admin.sent(WITHDRAW)).toHaveLength(1);
    const keys = [...admin.sent(REGISTER), ...admin.sent(WITHDRAW)].map((request) =>
      request.headers.get('Idempotency-Key'),
    );
    expect(new Set(keys).size).toBe(1);
  });
});

describe('review findings G2 (unconfirmed answers, replay after a registration retry)', () => {
  async function toUnknown(admin: ReturnType<typeof moneyApi>) {
    renderApp('/transactions', admin);
    const review = await reviewWithdrawal(await startOperation('Withdraw'));
    await userEvent.click(within(review).getByRole('button', { name: 'Withdraw ₪1,250.00' }));
  }

  it('keeps the unknown state with a notice after an unconfirmed cancel; the confirmation stays closed', async () => {
    const admin = moneyApi(undefined, {
      [REGISTER]: () => ok(operationDto('pending'), 201),
      [WITHDRAW]: () => failure(503, 'TRANSACTION_OUTCOME_UNKNOWN'),
      [CANCEL_BY_KEY]: () => failure(503, 'TRANSACTION_OUTCOME_UNKNOWN'),
    });
    await toUnknown(admin);
    const unknown = await screen.findByRole('alertdialog', { name: 'Outcome not confirmed' });
    await userEvent.click(within(unknown).getByRole('button', { name: 'Cancel operation' }));
    const confirm = await screen.findByRole('alertdialog', {
      name: 'Cancel the withdrawal of ₪1,250.00?',
    });
    await userEvent.click(
      within(confirm).getByRole('button', { name: 'Cancel withdrawal ₪1,250.00' }),
    );
    const again = await screen.findByRole('alertdialog', { name: 'Outcome not confirmed' });
    expect(await within(again).findByText('Cancellation not confirmed')).toBeVisible();
    expect(
      screen.queryByRole('alertdialog', { name: 'Cancel the withdrawal of ₪1,250.00?' }),
    ).toBeNull();
    expect(admin.sent(CANCEL_BY_KEY)).toHaveLength(1);
  });

  it('names a refused first execution as the request, not a retry', async () => {
    const admin = moneyApi(undefined, {
      [REGISTER]: () => ok(operationDto('pending'), 201),
      [WITHDRAW]: () => failure(429, 'RATE_LIMITED'),
    });
    await toUnknown(admin);
    const unknown = await screen.findByRole('alertdialog', { name: 'Outcome not confirmed' });
    expect(within(unknown).getByText('The request was not answered with a result')).toBeVisible();
    expect(within(unknown).queryByText('The retry was not answered with a result')).toBeNull();
  });

  it('never says a lost registration is kept on the server after a refused retry', async () => {
    let registrations = 0;
    const admin = moneyApi(undefined, {
      [REGISTER]: () => {
        registrations += 1;
        return registrations === 1
          ? failure(503, 'TRANSACTION_OUTCOME_UNKNOWN')
          : failure(429, 'RATE_LIMITED');
      },
    });
    await toUnknown(admin);
    const lost = await screen.findByRole('alertdialog', { name: 'Registration not confirmed' });
    await userEvent.click(within(lost).getByRole('button', { name: 'Retry registration' }));
    const again = await screen.findByRole('alertdialog', { name: 'Registration not confirmed' });
    expect(
      await within(again).findByText(/is still not known; it was not performed/),
    ).toBeVisible();
    expect(again).not.toHaveTextContent(/kept on the server/);
    expect(admin.sent(WITHDRAW)).toHaveLength(0);
  });

  it('shows the original result when a retried registration finds it executed', async () => {
    let registrations = 0;
    const admin = moneyApi(undefined, {
      [REGISTER]: () => {
        registrations += 1;
        return registrations === 1
          ? failure(503, 'TRANSACTION_OUTCOME_UNKNOWN')
          : ok(
              operationDto('executed', {
                transaction: { id: id(0x200), transactionNumber: 'TXN-TEST0001' },
              }),
              201,
            );
      },
      [WITHDRAW]: () =>
        new Response(JSON.stringify({ success: true, data: moneyTransactionDto() }), {
          status: 201,
          headers: { 'Idempotent-Replayed': 'true' },
        }),
    });
    await toUnknown(admin);
    const lost = await screen.findByRole('alertdialog', { name: 'Registration not confirmed' });
    await userEvent.click(within(lost).getByRole('button', { name: 'Retry registration' }));
    const receipt = await screen.findByRole('dialog', { name: 'Withdrawal completed' });
    expect(within(receipt).getByText('This is the original result')).toBeVisible();
    expect(screen.queryByRole('dialog', { name: 'Confirm the withdrawal' })).toBeNull();
  });

  it('shows a notice when cancelling a registered request is not confirmed', async () => {
    let registrations = 0;
    const admin = moneyApi(undefined, {
      [REGISTER]: () => {
        registrations += 1;
        return registrations === 1
          ? failure(503, 'TRANSACTION_OUTCOME_UNKNOWN')
          : ok(operationDto('pending'), 201);
      },
      [CANCEL_BY_KEY]: () => failure(409, 'CONCURRENT_MODIFICATION'),
    });
    await toUnknown(admin);
    const lost = await screen.findByRole('alertdialog', { name: 'Registration not confirmed' });
    await userEvent.click(within(lost).getByRole('button', { name: 'Retry registration' }));
    const registered = await screen.findByRole('dialog', { name: 'Confirm the withdrawal' });
    await userEvent.click(within(registered).getByRole('button', { name: 'Cancel this request' }));
    const again = await screen.findByRole('dialog', { name: 'Confirm the withdrawal' });
    expect(await within(again).findByText('Cancellation not confirmed')).toBeVisible();
    expect(admin.sent(WITHDRAW)).toHaveLength(0);
  });
});

describe('one pending operation per employee (FD-02)', () => {
  it('blocks a new operation while one is pending, without sending anything', async () => {
    const admin = moneyApi(undefined, {
      'GET /transactions/operations/pending': () => ok({ operation: operationDto('pending') }),
    });
    renderApp('/transactions', admin);
    await screen.findByRole('heading', { level: 1, name: 'Transactions' });
    const [opener] = await screen.findAllByRole('button', { name: 'Deposit' });
    if (!opener) throw new Error('No Deposit button.');
    await userEvent.click(opener);
    const blocked = await screen.findByRole('dialog', {
      name: 'Resolve the earlier operation first',
    });
    expect(within(blocked).getByText(/Withdrawal of ₪1,250\.00\./)).toBeVisible();
    expect(within(blocked).getByRole('button', { name: 'Resolve it' })).toBeVisible();
    expect(within(blocked).queryByRole('textbox')).not.toBeInTheDocument();
    expect(admin.sent(REGISTER)).toHaveLength(0);
  });

  it('pauses financial actions when the check cannot be made', async () => {
    const admin = moneyApi(undefined, {
      'GET /transactions/operations/pending': () => failure(500, 'INTERNAL_ERROR'),
    });
    renderApp('/transactions', admin);
    await screen.findByRole('heading', { level: 1, name: 'Transactions' });
    const [opener] = await screen.findAllByRole('button', { name: 'Transfer' });
    if (!opener) throw new Error('No Transfer button.');
    await userEvent.click(opener);
    const dialog = await screen.findByRole('dialog', { name: 'New transfer' });
    expect(
      await within(dialog).findByText(
        'Could not check for unresolved operations',
        {},
        { timeout: 4000 },
      ),
    ).toBeVisible();
    expect(within(dialog).queryByRole('textbox')).not.toBeInTheDocument();
  });
});
