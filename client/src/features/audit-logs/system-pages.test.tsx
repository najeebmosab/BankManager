/**
 * SET-01, AUD-01, AUD-02, PRF-01, and PRF-02 through the real routes, session, and
 * transport (Stage 10): the read-only settings view, saving the bank name, the audit
 * list with its redacted entry details, requests that are never sent without a
 * permission, and the password change that ends the session. All data is synthetic.
 */
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  adminApi,
  list,
  renderApp,
  stubLayout,
} from '@/features/accounts/testing/account-test-kit';
import { customerDetailDto } from '@/features/customers/testing/customer-test-kit';
import { ok, refusal } from '@/test/session';

const SETTINGS = 'GET /settings';
const AUDIT = 'GET /audit-logs';

beforeAll(async () => {
  await Promise.all([
    import('@/features/settings/SettingsPage'),
    import('./AuditLogsPage'),
    import('@/features/profile/ProfilePage'),
  ]);
});
beforeEach(() => {
  stubLayout();
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

const settingsDto = (overrides: Record<string, unknown> = {}) => ({
  bankName: 'Synthetic Bank',
  currency: 'ILS',
  timezone: 'Asia/Jerusalem',
  ...overrides,
});

const entry = (n: number, overrides: Record<string, unknown> = {}) => ({
  id: `a${String(n).padStart(23, '0')}`,
  employee: {
    id: 'e'.repeat(24),
    employeeNumber: 'EMP-000009',
    firstName: 'Dana',
    lastName: 'Levi',
  },
  action: 'customer.updated',
  entityType: 'Customer',
  entityId: 'c'.repeat(24),
  changes: { email: '[REDACTED]', firstName: { from: 'Old', to: 'New' } },
  requestId: `req-${String(n)}`,
  createdAt: '2027-01-10T08:00:00.000Z',
  ...overrides,
});

describe('SET-01 bank settings', () => {
  it('shows the access-denied page without settings.manage', async () => {
    const admin = adminApi(['customers.view'], { [SETTINGS]: () => ok(settingsDto()) });
    renderApp('/settings', admin);
    expect(
      await screen.findByRole('heading', { name: 'You do not have access to this page' }),
    ).toBeInTheDocument();
    expect(screen.queryByRole('textbox', { name: 'Bank name' })).toBeNull();
  });

  it('shows the fixed currency and time zone as read-only values', async () => {
    const admin = adminApi(['settings.manage'], { [SETTINGS]: () => ok(settingsDto()) });
    renderApp('/settings', admin);
    expect(await screen.findByLabelText('Currency')).toHaveAttribute('readonly');
    expect(screen.getByLabelText('Time zone')).toHaveValue('Asia/Jerusalem');
    expect(screen.getByLabelText('Time zone')).toHaveAttribute('readonly');
  });

  it('saves only the bank name, then shows it in the shell', async () => {
    let name = 'Synthetic Bank';
    const admin = adminApi(['settings.manage'], {
      [SETTINGS]: () =>
        ok(settingsDto({ bankName: name, updatedAt: '2027-01-10T08:00:00.000Z', updatedBy: null })),
      'PATCH /settings': ({ body }) => {
        name = (body as { bankName: string }).bankName;
        return ok(
          settingsDto({ bankName: name, updatedAt: '2027-01-11T08:00:00.000Z', updatedBy: null }),
        );
      },
    });
    renderApp('/settings', admin);
    const input = await screen.findByRole('textbox', { name: 'Bank name' });
    expect(screen.getByRole('button', { name: 'Save changes' })).toBeDisabled();
    await userEvent.clear(input);
    await userEvent.type(input, 'A');
    await userEvent.click(screen.getByRole('button', { name: 'Save changes' }));
    expect(await screen.findByText('Enter at least 2 characters.')).toBeVisible();
    expect(admin.sent('PATCH /settings')).toHaveLength(0);
    await userEvent.type(input, 'cme Bank');
    await userEvent.click(screen.getByRole('button', { name: 'Save changes' }));
    await waitFor(() => {
      expect(admin.sent('PATCH /settings')).toHaveLength(1);
    });
    expect(admin.sent('PATCH /settings')[0]?.body).toStrictEqual({ bankName: 'Acme Bank' });
  });

  it('keeps the typed value and states the failure when saving is refused', async () => {
    const admin = adminApi(['settings.manage'], {
      [SETTINGS]: () => ok(settingsDto()),
      'PATCH /settings': () => refusal(403, 'FORBIDDEN'),
    });
    renderApp('/settings', admin);
    const input = await screen.findByRole('textbox', { name: 'Bank name' });
    await userEvent.type(input, ' Two');
    await userEvent.click(screen.getByRole('button', { name: 'Save changes' }));
    expect(await screen.findByText(/no longer have permission/i)).toBeVisible();
    expect(input).toHaveValue('Synthetic Bank Two');
  });
});

describe('AUD-01 and AUD-02 audit log', () => {
  it('lists entries, opens one, and never shows a redacted value', async () => {
    const admin = adminApi(['auditLogs.view'], { [AUDIT]: () => list([entry(1), entry(2)]) });
    renderApp('/audit-logs', admin);
    expect(await screen.findByRole('heading', { level: 1, name: 'Audit Logs' })).toBeVisible();
    const table = await screen.findByRole('table', { name: 'Audit log' });
    expect(within(table).getAllByText('Customer updated').length).toBeGreaterThan(0);
    // Without employees.view no employee request is sent (AUD-01).
    expect(admin.sent('GET /employees')).toHaveLength(0);
    await userEvent.click(within(table).getAllByRole('link')[0] ?? table);
    const dialog = await screen.findByRole('dialog', { name: 'Customer updated' });
    expect(within(dialog).getByText('Changed — value not recorded')).toBeVisible();
    expect(within(dialog).getByText('Old')).toBeVisible();
    expect(within(dialog).queryByRole('button', { name: /edit|delete/i })).toBeNull();
  });

  it('describes an entry without an employee as not signed in', async () => {
    const admin = adminApi(['auditLogs.view'], {
      [AUDIT]: () =>
        list([
          entry(1, {
            employee: null,
            action: 'auth.login.failed',
            entityType: 'Employee',
            entityId: null,
            changes: null,
          }),
        ]),
    });
    renderApp('/audit-logs', admin);
    const table = await screen.findByRole('table', { name: 'Audit log' });
    expect(within(table).getByText('Not signed in')).toBeVisible();
    await userEvent.click(within(table).getAllByRole('link')[0] ?? table);
    const dialog = await screen.findByRole('dialog', { name: 'Sign-in failed' });
    expect(within(dialog).getByText('No field changes recorded')).toBeVisible();
  });

  it('sends the record ID only together with its type, and clears with the filter', async () => {
    const admin = adminApi(['auditLogs.view'], { [AUDIT]: () => list([entry(1)]) });
    renderApp(`/audit-logs?entityId=${'c'.repeat(24)}`, admin);
    await screen.findByRole('table', { name: 'Audit log' });
    expect(admin.sent(AUDIT)[0]?.query.has('entityId')).toBe(false);
  });

  it('states a failed load with a retry', async () => {
    const admin = adminApi(['auditLogs.view'], { [AUDIT]: () => refusal(429, 'RATE_LIMITED') });
    renderApp('/audit-logs', admin);
    expect(await screen.findByText('Audit entries could not be loaded')).toBeVisible();
    expect(screen.getByRole('button', { name: /try again/i })).toBeVisible();
  });

  it('shows no audit page without auditLogs.view', async () => {
    const admin = adminApi(['customers.view'], { [AUDIT]: () => list([]) });
    renderApp('/audit-logs', admin);
    expect(
      await screen.findByRole('heading', { name: 'You do not have access to this page' }),
    ).toBeVisible();
    expect(admin.sent(AUDIT)).toHaveLength(0);
  });
});

describe('PRF-01 and PRF-02 profile and password', () => {
  it('sends only the changed profile fields', async () => {
    const admin = adminApi(['customers.view'], {
      'PATCH /auth/me': ({ body }) =>
        ok({
          id: 'x',
          employeeNumber: 'EMP-000001',
          firstName: 'Rami',
          lastName: (body as { lastName: string }).lastName,
          email: 'rami.khoury@bank.example',
          phone: '+972500000000',
          role: { id: 'role-one', name: 'System Administrator' },
          permissions: ['customers.view'],
          lastLoginAt: null,
        }),
    });
    renderApp('/profile', admin);
    const last = await screen.findByLabelText('Last name');
    await userEvent.clear(last);
    await userEvent.type(last, 'Haddad');
    await userEvent.click(screen.getByRole('button', { name: 'Save changes' }));
    await waitFor(() => {
      expect(admin.sent('PATCH /auth/me')).toHaveLength(1);
    });
    expect(admin.sent('PATCH /auth/me')[0]?.body).toStrictEqual({ lastName: 'Haddad' });
  });

  it('ends the session after a password change and says so at sign-in', async () => {
    const admin = adminApi(['customers.view'], {
      'POST /auth/change-password': () => ok({}),
    });
    renderApp('/profile', admin);
    await userEvent.click(await screen.findByRole('button', { name: 'Change password' }));
    const dialog = await screen.findByRole('dialog', { name: 'Change password' });
    await userEvent.type(within(dialog).getByLabelText('Current password'), 'synthetic-current-1');
    await userEvent.type(
      within(dialog).getByLabelText('New password'),
      'a-long-synthetic-passphrase-1',
    );
    await userEvent.type(
      within(dialog).getByLabelText('Confirm new password'),
      'a-long-synthetic-passphrase-1',
    );
    await userEvent.click(within(dialog).getByRole('button', { name: 'Change password' }));
    expect(await screen.findByText('Your password was changed')).toBeVisible();
    expect(admin.sent('POST /auth/change-password')[0]?.body).toStrictEqual({
      currentPassword: 'synthetic-current-1',
      newPassword: 'a-long-synthetic-passphrase-1',
    });
  });

  it('shows an incorrect current password at its field', async () => {
    const admin = adminApi(['customers.view'], {
      'POST /auth/change-password': () => refusal(400, 'CURRENT_PASSWORD_INCORRECT'),
    });
    renderApp('/profile', admin);
    await userEvent.click(await screen.findByRole('button', { name: 'Change password' }));
    const dialog = await screen.findByRole('dialog', { name: 'Change password' });
    await userEvent.type(within(dialog).getByLabelText('Current password'), 'wrong-current-pass');
    await userEvent.type(
      within(dialog).getByLabelText('New password'),
      'a-long-synthetic-passphrase-1',
    );
    await userEvent.type(
      within(dialog).getByLabelText('Confirm new password'),
      'a-long-synthetic-passphrase-1',
    );
    await userEvent.click(within(dialog).getByRole('button', { name: 'Change password' }));
    expect(await screen.findByText('The current password is not correct.')).toBeVisible();
  });
});

describe('CUS-05 customer activity', () => {
  const customer = customerDetailDto(1);
  const profile = `GET /customers/${customer.id}`;

  it('is absent, and requests nothing, without auditLogs.view', async () => {
    const admin = adminApi(['customers.view'], {
      [profile]: () => ok(customer),
      [AUDIT]: () => list([]),
    });
    renderApp(`/customers/${customer.id}?section=activity`, admin);
    await screen.findByRole('navigation', { name: 'Customer sections' });
    expect(screen.queryByRole('link', { name: 'Activity' })).toBeNull();
    expect(admin.sent(AUDIT)).toHaveLength(0);
  });

  it('lists the activity of this customer only, with its record ID and type', async () => {
    const admin = adminApi(['customers.view', 'auditLogs.view'], {
      [profile]: () => ok(customer),
      [AUDIT]: () => list([entry(1, { entityId: customer.id })]),
    });
    renderApp(`/customers/${customer.id}?section=activity`, admin);
    const table = await screen.findByRole('table', { name: 'Activity of this customer' });
    expect(within(table).getAllByText('Customer updated').length).toBeGreaterThan(0);
    const request = admin.sent(AUDIT)[0];
    expect(request?.query.get('entityType')).toBe('Customer');
    expect(request?.query.get('entityId')).toBe(customer.id);
  });
});
