import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { ok, refusal } from '@/test/session';
import {
  adminApi,
  employeeDto,
  id,
  list,
  pending,
  preloadPages,
  renderAdmin,
  roleDto,
  stubLayout,
  table,
} from './testing/admin-test-kit';

beforeAll(preloadPages);

beforeEach(() => {
  stubLayout();
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

const TARGET = employeeDto(2);
const ASSIGNABLE = [
  { id: id(100), name: 'Teller', description: 'Serves customers.' },
  { id: id(101), name: 'Auditor', description: 'Reads records.' },
];

function dialogApi() {
  return adminApi(undefined, {
    'GET /employees': () => list([TARGET]),
    'GET /roles': ({ query }) =>
      query.get('assignable') === 'true' ? ok(ASSIGNABLE) : list([roleDto(100)]),
    [`GET /employees/${id(2)}`]: () => ok(TARGET),
  });
}

async function openAction(action: string) {
  await screen.findByRole('table', { name: 'Employees' });
  await userEvent.click(
    within(table('Employees')).getByRole('button', { name: 'Actions for First2 Sample2' }),
  );
  await userEvent.click(await screen.findByRole('menuitem', { name: action }));
}

async function fillNewEmployee(dialog: HTMLElement) {
  await userEvent.type(within(dialog).getByLabelText('First name'), 'Dina');
  await userEvent.type(within(dialog).getByLabelText('Last name'), 'Sample');
  await userEvent.type(within(dialog).getByLabelText('Sign-in email'), 'dina.sample@bank.example');
  await userEvent.type(within(dialog).getByLabelText('Phone'), '+972520000999');
  const role = within(dialog).getByRole('combobox', { name: 'Role' });
  await waitFor(() => {
    expect(role).toBeEnabled();
  });
  await userEvent.selectOptions(role, 'Auditor');
}

describe('EMP-D1 add employee', () => {
  it('creates with the assignable roles and shows the activation status without resend', async () => {
    const admin = dialogApi();
    const created = employeeDto(9, {
      firstName: 'Dina',
      lastName: 'Sample',
      activationPending: true,
      role: { id: id(101), name: 'Auditor' },
    });
    admin.on('POST /employees', () => ok(created, 201));
    admin.on(`GET /employees/${id(9)}`, () => ok(created));
    renderAdmin('/employees', admin);

    await userEvent.click(await screen.findByRole('button', { name: 'Add employee' }));
    const dialog = await screen.findByRole('dialog', { name: 'Add employee' });
    expect(within(dialog).getByLabelText('First name')).toHaveFocus();
    await fillNewEmployee(dialog);
    await userEvent.click(within(dialog).getByRole('button', { name: 'Add employee' }));

    expect(
      await screen.findByRole('heading', { level: 1, name: 'Activation status' }),
    ).toBeInTheDocument();
    expect(admin.sent('POST /employees')[0]?.body).toEqual({
      firstName: 'Dina',
      lastName: 'Sample',
      email: 'dina.sample@bank.example',
      phone: '+972520000999',
      roleId: id(101),
    });
    expect(admin.sent('GET /roles').some(({ query }) => query.get('assignable') === 'true')).toBe(
      true,
    );
    expect(
      screen.getByText('Waiting for the employee to activate the account'),
    ).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /resend/i })).not.toBeInTheDocument();
    expect(screen.getByText('Employee added. Activation is pending.')).toBeInTheDocument();
  });

  it('checks the fields before sending anything', async () => {
    const admin = dialogApi();
    renderAdmin('/employees', admin);

    await userEvent.click(await screen.findByRole('button', { name: 'Add employee' }));
    const dialog = await screen.findByRole('dialog', { name: 'Add employee' });
    await userEvent.click(within(dialog).getByRole('button', { name: 'Add employee' }));

    expect(await within(dialog).findByText('5 fields need attention')).toBeInTheDocument();
    expect(admin.sent('POST /employees')).toHaveLength(0);
  });

  it('shows DUPLICATE_EMAIL on the email field and keeps the form', async () => {
    const admin = dialogApi();
    admin.on('POST /employees', () => refusal(409, 'DUPLICATE_EMAIL'));
    renderAdmin('/employees', admin);

    await userEvent.click(await screen.findByRole('button', { name: 'Add employee' }));
    const dialog = await screen.findByRole('dialog', { name: 'Add employee' });
    await fillNewEmployee(dialog);
    await userEvent.click(within(dialog).getByRole('button', { name: 'Add employee' }));

    const email = within(dialog).getByLabelText('Sign-in email');
    await waitFor(() => {
      expect(email).toHaveAccessibleDescription(/Another employee already uses this email\./);
    });
    expect(email).toHaveFocus();
    expect(within(dialog).getByRole('button', { name: 'Add employee' })).toBeInTheDocument();
  });

  it('lets another role be chosen after PRIVILEGE_ESCALATION_DENIED', async () => {
    const admin = dialogApi();
    admin.on('POST /employees', () => refusal(403, 'PRIVILEGE_ESCALATION_DENIED'));
    renderAdmin('/employees', admin);

    await userEvent.click(await screen.findByRole('button', { name: 'Add employee' }));
    const dialog = await screen.findByRole('dialog', { name: 'Add employee' });
    await fillNewEmployee(dialog);
    await userEvent.click(within(dialog).getByRole('button', { name: 'Add employee' }));

    expect(await within(dialog).findByRole('alert')).toHaveTextContent(
      'You cannot assign this role',
    );
    expect(within(dialog).getByRole('combobox', { name: 'Role' })).toBeEnabled();
    expect(within(dialog).getByRole('button', { name: 'Add employee' })).toBeInTheDocument();
  });
});

describe('EMP-D1 refusals and role states', () => {
  async function submitNewEmployee() {
    await userEvent.click(await screen.findByRole('button', { name: 'Add employee' }));
    const dialog = await screen.findByRole('dialog', { name: 'Add employee' });
    await fillNewEmployee(dialog);
    await userEvent.click(within(dialog).getByRole('button', { name: 'Add employee' }));
    return dialog;
  }

  const assignableRequests = (admin: ReturnType<typeof dialogApi>) =>
    admin.sent('GET /roles').filter(({ query }) => query.get('assignable') === 'true').length;

  it.each([
    ['ROLE_NOT_FOUND', 404, 'That role no longer exists'],
    ['CONCURRENT_MODIFICATION', 409, 'Another change happened at the same time'],
    ['IDENTIFIER_GENERATION_FAILED', 500, 'The employee was not created'],
  ])('shows %s and keeps the form so it can be sent again', async (code, status, title) => {
    const admin = dialogApi();
    admin.on('POST /employees', () => refusal(status, code));
    renderAdmin('/employees', admin);

    const dialog = await submitNewEmployee();

    const alert = await within(dialog).findByRole('alert');
    expect(alert).toHaveTextContent(title);
    expect(alert).toHaveTextContent(code);
    expect(alert).not.toHaveTextContent('We could not confirm whether the change was saved');
    expect(within(dialog).getByRole('combobox', { name: 'Role' })).toBeEnabled();
    expect(within(dialog).getByLabelText('First name')).toHaveValue('Dina');
    const submit = within(dialog).getByRole('button', { name: 'Add employee' });
    expect(submit).toBeEnabled();
    expect(screen.queryByText('Employee added. Activation is pending.')).not.toBeInTheDocument();

    await userEvent.click(submit);
    await waitFor(() => {
      expect(admin.sent('POST /employees')).toHaveLength(2);
    });
  });

  it('reloads the assignable roles after ROLE_NOT_FOUND', async () => {
    const admin = dialogApi();
    admin.on('POST /employees', () => refusal(404, 'ROLE_NOT_FOUND'));
    renderAdmin('/employees', admin);

    const dialog = await submitNewEmployee();
    await within(dialog).findByRole('alert');
    const before = assignableRequests(admin);
    await userEvent.click(within(dialog).getByRole('button', { name: 'Reload and verify' }));

    await waitFor(() => {
      expect(assignableRequests(admin)).toBeGreaterThan(before);
    });
    expect(screen.getByRole('dialog', { name: 'Add employee' })).toBeInTheDocument();
  });

  it('never reports success when the outcome is unknown, and leaves only Close', async () => {
    const admin = dialogApi();
    admin.on('POST /employees', () => refusal(503, 'TRANSACTION_OUTCOME_UNKNOWN'));
    renderAdmin('/employees', admin);

    const dialog = await submitNewEmployee();

    expect(await within(dialog).findByRole('alert')).toHaveTextContent(
      'We could not confirm whether the change was saved',
    );
    expect(within(dialog).queryByRole('button', { name: 'Add employee' })).not.toBeInTheDocument();
    expect(within(dialog).queryByLabelText('First name')).not.toBeInTheDocument();
    expect(within(dialog).getByRole('button', { name: 'Reload and verify' })).toBeInTheDocument();
    expect(within(dialog).getByRole('button', { name: 'Close' })).toBeInTheDocument();
    expect(screen.queryByText('Employee added. Activation is pending.')).not.toBeInTheDocument();
    expect(admin.sent('POST /employees')).toHaveLength(1);
  });

  it('disables the role and the submit while the assignable roles load', async () => {
    const admin = adminApi(undefined, {
      'GET /employees': () => list([TARGET]),
      'GET /roles': ({ query }) =>
        query.get('assignable') === 'true' ? pending() : list([roleDto(100)]),
    });
    renderAdmin('/employees', admin);

    await userEvent.click(await screen.findByRole('button', { name: 'Add employee' }));
    const dialog = await screen.findByRole('dialog', { name: 'Add employee' });

    const role = within(dialog).getByRole('combobox', { name: 'Role' });
    expect(role).toBeDisabled();
    expect(role).toHaveDisplayValue('Loading roles…');
    expect(within(dialog).getByRole('button', { name: 'Add employee' })).toBeDisabled();
  });

  it('offers a retry when the assignable roles fail to load, with the submit disabled', async () => {
    const admin = adminApi(undefined, {
      'GET /employees': () => list([TARGET]),
      'GET /roles': ({ query }) =>
        query.get('assignable') === 'true'
          ? refusal(400, 'MALFORMED_REQUEST')
          : list([roleDto(100)]),
    });
    renderAdmin('/employees', admin);

    await userEvent.click(await screen.findByRole('button', { name: 'Add employee' }));
    const dialog = await screen.findByRole('dialog', { name: 'Add employee' });

    expect(await within(dialog).findByText('Roles could not be loaded')).toBeInTheDocument();
    expect(
      within(dialog).getByText('An employee cannot be added without a role.'),
    ).toBeInTheDocument();
    expect(within(dialog).getByRole('combobox', { name: 'Role' })).toBeDisabled();
    expect(within(dialog).getByRole('button', { name: 'Add employee' })).toBeDisabled();

    admin.on('GET /roles', ({ query }) =>
      query.get('assignable') === 'true' ? ok(ASSIGNABLE) : list([roleDto(100)]),
    );
    await userEvent.click(within(dialog).getByRole('button', { name: 'Try again' }));

    await waitFor(() => {
      expect(within(dialog).getByRole('combobox', { name: 'Role' })).toBeEnabled();
    });
    expect(within(dialog).queryByText('Roles could not be loaded')).not.toBeInTheDocument();
  });
});

describe('EMP-D2 edit employee', () => {
  it('asks before discarding changes (T-UI-12)', async () => {
    renderAdmin('/employees', dialogApi());
    await openAction('Edit');
    const dialog = await screen.findByRole('dialog', { name: 'Edit employee' });

    await userEvent.type(within(dialog).getByLabelText('First name'), 'x');
    await userEvent.click(within(dialog).getByRole('button', { name: 'Cancel' }));

    const confirm = await screen.findByRole('alertdialog', { name: 'Discard unsaved changes?' });
    await userEvent.click(within(confirm).getByRole('button', { name: 'Keep editing' }));
    expect(screen.getByRole('dialog', { name: 'Edit employee' })).toBeInTheDocument();
    expect(within(dialog).getByLabelText('First name')).toHaveValue('First2x');
  });

  it('sends only the changed fields and never the email (OI-27)', async () => {
    const admin = dialogApi();
    admin.on(`PATCH /employees/${id(2)}`, () => ok({ ...TARGET, phone: '+972520000111' }));
    renderAdmin('/employees', admin);
    await openAction('Edit');
    const dialog = await screen.findByRole('dialog', { name: 'Edit employee' });

    expect(within(dialog).getByLabelText('Sign-in email')).toHaveAttribute('readonly');
    const phone = within(dialog).getByLabelText('Phone');
    await userEvent.clear(phone);
    await userEvent.type(phone, '+972520000111');
    await userEvent.click(within(dialog).getByRole('button', { name: 'Save changes' }));

    await waitFor(() => {
      expect(screen.queryByRole('dialog', { name: 'Edit employee' })).not.toBeInTheDocument();
    });
    expect(admin.sent(`PATCH /employees/${id(2)}`)[0]?.body).toEqual({ phone: '+972520000111' });
    expect(await screen.findByText('Employee updated')).toBeInTheDocument();
  });

  it('leaves only Close after PRIVILEGE_ESCALATION_DENIED', async () => {
    const admin = dialogApi();
    admin.on(`PATCH /employees/${id(2)}`, () => refusal(403, 'PRIVILEGE_ESCALATION_DENIED'));
    renderAdmin('/employees', admin);
    await openAction('Edit');
    const dialog = await screen.findByRole('dialog', { name: 'Edit employee' });

    await userEvent.type(within(dialog).getByLabelText('Last name'), 'x');
    await userEvent.click(within(dialog).getByRole('button', { name: 'Save changes' }));

    expect(await within(dialog).findByRole('alert')).toHaveTextContent(
      'This change is beyond your authority',
    );
    expect(within(dialog).queryByRole('button', { name: 'Save changes' })).not.toBeInTheDocument();
    expect(within(dialog).getByLabelText('Last name')).toHaveAttribute('readonly');
    // Nothing can be saved any more, so closing asks nothing.
    await userEvent.click(within(dialog).getByRole('button', { name: 'Close' }));
    await waitFor(() => {
      expect(screen.queryByRole('dialog', { name: 'Edit employee' })).not.toBeInTheDocument();
    });
  });
});

describe('EMP-D3 assign role', () => {
  it('offers only other assignable roles and shows LAST_ADMINISTRATOR with only Close', async () => {
    const admin = dialogApi();
    admin.on(`PATCH /employees/${id(2)}/role`, () => refusal(409, 'LAST_ADMINISTRATOR'));
    renderAdmin('/employees', admin);
    await openAction('Change role');
    const dialog = await screen.findByRole('dialog', { name: 'Assign role' });

    const select = within(dialog).getByRole('combobox', { name: 'New role' });
    await waitFor(() => {
      expect(select).toBeEnabled();
    });
    // The current role (Teller) is not offered again.
    expect(within(select).queryByRole('option', { name: 'Teller' })).not.toBeInTheDocument();
    await userEvent.selectOptions(select, 'Auditor');
    await userEvent.click(within(dialog).getByRole('button', { name: 'Assign role' }));

    expect(await within(dialog).findByRole('alert')).toHaveTextContent(
      'At least one active administrator must remain',
    );
    expect(admin.sent(`PATCH /employees/${id(2)}/role`)[0]?.body).toEqual({ roleId: id(101) });
    expect(within(dialog).queryByRole('combobox')).not.toBeInTheDocument();
    expect(within(dialog).queryByRole('button', { name: 'Assign role' })).not.toBeInTheDocument();
    expect(within(dialog).getByRole('button', { name: 'Close' })).toBeInTheDocument();
  });

  it.each([
    ['SELF_OPERATION_FORBIDDEN', 403, 'You cannot do this to your own account'],
    ['PRIVILEGE_ESCALATION_DENIED', 403, 'This change is beyond your authority'],
  ])('shows %s with its own message', async (code, status, message) => {
    const admin = dialogApi();
    admin.on(`PATCH /employees/${id(2)}/role`, () => refusal(status, code));
    renderAdmin('/employees', admin);
    await openAction('Change role');
    const dialog = await screen.findByRole('dialog', { name: 'Assign role' });

    const select = within(dialog).getByRole('combobox', { name: 'New role' });
    await waitFor(() => {
      expect(select).toBeEnabled();
    });
    await userEvent.selectOptions(select, 'Auditor');
    await userEvent.click(within(dialog).getByRole('button', { name: 'Assign role' }));

    expect(await within(dialog).findByRole('alert')).toHaveTextContent(message);
    expect(within(dialog).getByRole('alert')).toHaveTextContent(code);
  });

  it('shows ROLE_NOT_FOUND, keeps the choice open, and reloads the roles', async () => {
    const admin = dialogApi();
    admin.on(`PATCH /employees/${id(2)}/role`, () => refusal(404, 'ROLE_NOT_FOUND'));
    renderAdmin('/employees', admin);
    await openAction('Change role');
    const dialog = await screen.findByRole('dialog', { name: 'Assign role' });
    const assignable = () =>
      admin.sent('GET /roles').filter(({ query }) => query.get('assignable') === 'true').length;

    const select = within(dialog).getByRole('combobox', { name: 'New role' });
    await waitFor(() => {
      expect(select).toBeEnabled();
    });
    await userEvent.selectOptions(select, 'Auditor');
    await userEvent.click(within(dialog).getByRole('button', { name: 'Assign role' }));

    const alert = await within(dialog).findByRole('alert');
    expect(alert).toHaveTextContent('That role no longer exists');
    expect(alert).toHaveTextContent('ROLE_NOT_FOUND');
    expect(within(dialog).getByRole('combobox', { name: 'New role' })).toBeInTheDocument();
    expect(within(dialog).getByRole('button', { name: 'Assign role' })).toBeInTheDocument();
    const before = assignable();
    await userEvent.click(within(dialog).getByRole('button', { name: 'Reload and verify' }));
    await waitFor(() => {
      expect(assignable()).toBeGreaterThan(before);
    });
    expect(screen.getByRole('dialog', { name: 'Assign role' })).toBeInTheDocument();
  });
});

describe('EMP-D4 and EMP-D5 status', () => {
  it.each([
    ['LAST_ADMINISTRATOR', 409, 'At least one active administrator must remain'],
    ['SELF_OPERATION_FORBIDDEN', 403, 'You cannot do this to your own account'],
  ])('shows %s and leaves only Close', async (code, status, title) => {
    const admin = dialogApi();
    admin.on(`PATCH /employees/${id(2)}/status`, () => refusal(status, code));
    renderAdmin('/employees', admin);
    await openAction('Deactivate');
    const dialog = await screen.findByRole('alertdialog', { name: 'Deactivate employee?' });
    expect(within(dialog).getByText('All of their sessions end immediately.')).toBeInTheDocument();

    await userEvent.click(within(dialog).getByRole('button', { name: 'Deactivate' }));

    const alert = await within(dialog).findByRole('alert');
    expect(alert).toHaveTextContent(title);
    expect(alert).toHaveTextContent(code);
    expect(within(dialog).queryByRole('button', { name: 'Deactivate' })).not.toBeInTheDocument();
    expect(
      within(dialog).queryByRole('button', { name: 'Reload and verify' }),
    ).not.toBeInTheDocument();
    expect(
      within(dialog).queryByText('All of their sessions end immediately.'),
    ).not.toBeInTheDocument();
    expect(screen.queryByText('Employee deactivated')).not.toBeInTheDocument();

    await userEvent.click(within(dialog).getByRole('button', { name: 'Close' }));
    await waitFor(() => {
      expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument();
    });
    expect(admin.sent(`PATCH /employees/${id(2)}/status`)).toHaveLength(1);
  });

  it('deactivates after confirmation', async () => {
    const admin = dialogApi();
    admin.on(`PATCH /employees/${id(2)}/status`, () => ok({ ...TARGET, status: 'inactive' }));
    renderAdmin('/employees', admin);
    await openAction('Deactivate');
    const dialog = await screen.findByRole('alertdialog', { name: 'Deactivate employee?' });
    expect(admin.sent(`PATCH /employees/${id(2)}/status`)).toHaveLength(0);

    await userEvent.click(within(dialog).getByRole('button', { name: 'Deactivate' }));

    expect(await screen.findByText('Employee deactivated')).toBeInTheDocument();
    expect(admin.sent(`PATCH /employees/${id(2)}/status`)[0]?.body).toEqual({ status: 'inactive' });
  });

  it('shows INVALID_STATUS_TRANSITION with a reload and only Close', async () => {
    const admin = dialogApi();
    admin.on(`PATCH /employees/${id(2)}/status`, () => refusal(409, 'INVALID_STATUS_TRANSITION'));
    renderAdmin('/employees', admin);
    await openAction('Deactivate');
    const dialog = await screen.findByRole('alertdialog', { name: 'Deactivate employee?' });

    await userEvent.click(within(dialog).getByRole('button', { name: 'Deactivate' }));

    expect(await within(dialog).findByRole('alert')).toHaveTextContent(
      'The status has already changed',
    );
    expect(within(dialog).queryByRole('button', { name: 'Deactivate' })).not.toBeInTheDocument();
    const before = admin.sent('GET /employees').length;
    await userEvent.click(within(dialog).getByRole('button', { name: 'Reload and verify' }));
    await waitFor(() => {
      expect(admin.sent('GET /employees').length).toBeGreaterThan(before);
    });
    expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument();
  });

  it('never reports success when the outcome is unknown (R3-9)', async () => {
    const admin = dialogApi();
    admin.on(`PATCH /employees/${id(2)}/status`, () => refusal(503, 'TRANSACTION_OUTCOME_UNKNOWN'));
    renderAdmin('/employees', admin);
    await openAction('Deactivate');
    const dialog = await screen.findByRole('alertdialog', { name: 'Deactivate employee?' });

    await userEvent.click(within(dialog).getByRole('button', { name: 'Deactivate' }));

    expect(await within(dialog).findByRole('alert')).toHaveTextContent(
      'We could not confirm whether the change was saved',
    );
    expect(screen.queryByText('Employee deactivated')).not.toBeInTheDocument();
    expect(within(dialog).queryByRole('button', { name: 'Deactivate' })).not.toBeInTheDocument();
  });

  it('explains that a never-activated employee must request a link', async () => {
    const admin = adminApi(undefined, {
      'GET /employees': () =>
        list([employeeDto(2, { status: 'inactive', activationPending: true })]),
      'GET /roles': () => list([]),
    });
    renderAdmin('/employees', admin);
    await openAction('Activate');

    const dialog = await screen.findByRole('alertdialog', { name: 'Activate employee?' });
    expect(within(dialog).getByText('This employee never set a password')).toBeInTheDocument();
  });
});
