import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import type { PermissionKey } from '@/lib/permissions';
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
  rowOf,
  SELF_ID,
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

const heading = (name: string) => screen.findByRole('heading', { level: 1, name });

const ROWS = [
  employeeDto(2, { activationPending: true }),
  employeeDto(3, { status: 'inactive', allowedActions: [] }),
  // The own record: the server may list actions, but role and status are never offered.
  employeeDto(1, { firstName: 'Rami', lastName: 'Khoury' }),
];

function listApi(permissions?: readonly PermissionKey[]) {
  return adminApi(permissions, {
    'GET /employees': () => list(ROWS),
    'GET /roles': () => list([roleDto(100, { name: 'Teller' }), roleDto(101, { name: 'Auditor' })]),
  });
}

async function openRowMenu(name: string) {
  await userEvent.click(
    within(table('Employees')).getByRole('button', { name: `Actions for ${name}` }),
  );
  return screen.findByRole('menu');
}

describe('EMP-01 employee list', () => {
  it('requests the first page, newest first, and shows status with awaiting activation', async () => {
    const admin = listApi();
    renderAdmin('/employees', admin);

    await heading('Employees');
    await screen.findByRole('table', { name: 'Employees' });
    const [request] = admin.sent('GET /employees');
    expect(request?.query.toString()).toBe('page=1&pageSize=20&sort=createdAt&order=desc');

    const pending = rowOf('Employees', 'First2 Sample2');
    expect(within(pending).getByText('Active')).toBeInTheDocument();
    expect(within(pending).getByText('Awaiting activation')).toBeInTheDocument();
    expect(within(rowOf('Employees', 'First3 Sample3')).getByText('Inactive')).toBeInTheDocument();
  });

  it('is refused without employees.view, and nothing is requested', async () => {
    const admin = listApi(['roles.view']);
    renderAdmin('/employees', admin);

    expect(
      await screen.findByRole('heading', { name: 'You do not have access to this page' }),
    ).toBeInTheDocument();
    expect(admin.sent('GET /employees')).toHaveLength(0);
  });

  it('offers Add employee and the role filter only with their permissions (T-UI-11)', async () => {
    renderAdmin('/employees', listApi(['employees.view', 'employees.create']));

    await screen.findByRole('table', { name: 'Employees' });
    expect(screen.queryByRole('button', { name: 'Add employee' })).not.toBeInTheDocument();
    expect(screen.queryByRole('combobox', { name: 'Role' })).not.toBeInTheDocument();
  });

  it('takes role filter options from the role list, not the assignable list', async () => {
    const admin = listApi();
    renderAdmin('/employees', admin);

    await screen.findByRole('table', { name: 'Employees' });
    expect(screen.getByRole('button', { name: 'Add employee' })).toBeInTheDocument();
    const roleFilter = await screen.findByRole('combobox', { name: 'Role' });
    await waitFor(() => {
      expect(within(roleFilter).getByRole('option', { name: 'Auditor' })).toBeInTheDocument();
    });
    expect(admin.sent('GET /roles')[0]?.query.get('assignable')).toBeNull();
  });

  it('shows only the actions in allowedActions, and never role or status on the own row', async () => {
    renderAdmin('/employees', listApi());
    await screen.findByRole('table', { name: 'Employees' });

    const other = await openRowMenu('First2 Sample2');
    expect(
      within(other)
        .getAllByRole('menuitem')
        .map((item) => item.textContent),
    ).toEqual(['View details', 'Edit', 'Change role', 'Deactivate']);
    await userEvent.keyboard('{Escape}');

    const readOnly = await openRowMenu('First3 Sample3');
    expect(
      within(readOnly)
        .getAllByRole('menuitem')
        .map((item) => item.textContent),
    ).toEqual(['View details']);
    await userEvent.keyboard('{Escape}');

    const own = await openRowMenu('Rami Khoury');
    expect(
      within(own)
        .getAllByRole('menuitem')
        .map((item) => item.textContent),
    ).toEqual(['View details', 'Edit']);
  });

  it('debounces the search, keeps it in the address, and returns to page 1', async () => {
    const admin = listApi();
    const router = renderAdmin('/employees?status=active&page=3', admin);
    await screen.findByRole('table', { name: 'Employees' });

    await userEvent.type(
      screen.getByRole('searchbox', { name: 'Search by employee number, name, or email' }),
      'Sample2',
    );

    await waitFor(() => {
      expect(router.state.location.search).toBe('?status=active&search=Sample2');
    });
    // One request for the typed text, not one per key.
    await waitFor(() => {
      const searches = admin.sent('GET /employees').map(({ query }) => query.get('search'));
      expect(searches.filter((value) => value !== null)).toEqual(['Sample2']);
    });
    expect(admin.sent('GET /employees').at(-1)?.query.get('page')).toBe('1');
  });

  it('shows the server totals and pages through them (P5-01)', async () => {
    const admin = adminApi(undefined, {
      'GET /employees': () => list(ROWS, { page: 2, pageSize: 20, totalItems: 45, totalPages: 3 }),
      'GET /roles': () => list([]),
    });
    const router = renderAdmin('/employees?page=2', admin);
    await heading('Employees');

    const pager = await screen.findByRole('navigation', { name: 'Pagination' });
    expect(within(pager).getByText('21–40 of 45')).toBeInTheDocument();
    expect(within(pager).getByText('Page 2 of 3')).toBeInTheDocument();

    await userEvent.click(within(pager).getByRole('button', { name: 'Next page' }));
    await waitFor(() => {
      expect(router.state.location.search).toBe('?page=3');
    });
  });

  it('offers the last page when a page lies beyond the end', async () => {
    const admin = adminApi(undefined, {
      'GET /employees': () => list([], { page: 4, pageSize: 20, totalItems: 45, totalPages: 3 }),
      'GET /roles': () => list([]),
    });
    renderAdmin('/employees?page=4', admin);

    expect(await screen.findByText('This page has no rows')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Go to page 3' })).toBeInTheDocument();
  });

  it('shows the empty state without a pager when there are no employees', async () => {
    const admin = adminApi(undefined, {
      'GET /employees': () => list([]),
      'GET /roles': () => list([]),
    });
    renderAdmin('/employees', admin);

    expect(await screen.findByText('No employees yet')).toBeInTheDocument();
    expect(screen.queryByRole('navigation', { name: 'Pagination' })).not.toBeInTheDocument();
  });

  it('shows no pager while the list loads', async () => {
    const admin = adminApi(undefined, { 'GET /employees': pending, 'GET /roles': () => list([]) });
    renderAdmin('/employees', admin);
    await heading('Employees');

    const statuses = await screen.findAllByRole('status');
    expect(statuses.some((status) => status.textContent.includes('Loading'))).toBe(true);
    expect(screen.queryByRole('navigation', { name: 'Pagination' })).not.toBeInTheDocument();
  });

  it('returns to page 1 when a filter changes', async () => {
    const admin = listApi();
    const router = renderAdmin('/employees?page=2', admin);
    await heading('Employees');

    await userEvent.selectOptions(
      await screen.findByRole('combobox', { name: 'Status' }),
      'Inactive',
    );

    await waitFor(() => {
      expect(router.state.location.search).toBe('?status=inactive');
    });
    await waitFor(() => {
      expect(admin.sent('GET /employees').at(-1)?.query.get('status')).toBe('inactive');
    });
  });

  it('shows an error with the request ID and retries', async () => {
    // A refusal is not retried automatically, so the error shows at once.
    const admin = adminApi(undefined, {
      'GET /employees': () => refusal(400, 'MALFORMED_REQUEST'),
    });
    renderAdmin('/employees', admin);

    expect(
      await screen.findByRole('heading', { name: 'Employees could not be loaded' }),
    ).toBeInTheDocument();
    expect(screen.getByText(/req_00000000/)).toBeInTheDocument();

    admin.on('GET /employees', () => list(ROWS));
    await userEvent.click(screen.getByRole('button', { name: 'Try again' }));
    expect(await screen.findByRole('table', { name: 'Employees' })).toBeInTheDocument();
  });

  it('offers to clear a search that matches nothing', async () => {
    const admin = adminApi(undefined, {
      'GET /employees': ({ query }) => list(query.has('search') ? [] : ROWS),
      'GET /roles': () => list([]),
    });
    const router = renderAdmin('/employees?search=nobody', admin);

    await userEvent.click(await screen.findByRole('button', { name: 'Clear search and filters' }));

    await waitFor(() => {
      expect(router.state.location.search).toBe('');
    });
    expect(await screen.findByRole('table', { name: 'Employees' })).toBeInTheDocument();
  });

  it('opens employee details from the row, with the actions the server allows', async () => {
    const admin = listApi();
    admin.on(`GET /employees/${id(2)}`, () => ok(ROWS[0]));
    const router = renderAdmin('/employees', admin);
    await screen.findByRole('table', { name: 'Employees' });

    await userEvent.click(within(table('Employees')).getByRole('link', { name: 'First2 Sample2' }));

    const dialog = await screen.findByRole('dialog', { name: 'Employee details' });
    expect(within(dialog).getByText('employee2@bank.example')).toBeInTheDocument();
    expect(within(dialog).getByRole('button', { name: 'Edit' })).toBeInTheDocument();
    expect(within(dialog).getByRole('button', { name: 'Deactivate' })).toBeInTheDocument();
    // The identifier is never written into the address (D-09).
    expect(router.state.location.search).toBe('');
    expect(router.state.location.state).toEqual({ view: id(2) });
  });

  it('shows the own record without role or status actions', async () => {
    const admin = listApi();
    admin.on(`GET /employees/${SELF_ID}`, () => ok(ROWS[2]));
    renderAdmin('/employees', admin);
    await screen.findByRole('table', { name: 'Employees' });

    await userEvent.click(within(table('Employees')).getByRole('link', { name: 'Rami Khoury' }));

    const dialog = await screen.findByRole('dialog', { name: 'Employee details' });
    expect(within(dialog).getByText('This is your account')).toBeInTheDocument();
    expect(within(dialog).queryByRole('button', { name: 'Change role' })).not.toBeInTheDocument();
    expect(within(dialog).queryByRole('button', { name: 'Deactivate' })).not.toBeInTheDocument();
  });
});

describe('EMP-D0 employee details states', () => {
  // A record that is not on the list page, so nothing is shown before it arrives.
  const OTHER = id(7);
  const VIEW_ONLY = 'View only';

  function detailsApi(
    answer: () => Response | Promise<Response>,
    permissions?: readonly PermissionKey[],
  ) {
    const admin = listApi(permissions);
    admin.on(`GET /employees/${OTHER}`, answer);
    renderAdmin('/employees', admin, { view: OTHER });
    return screen.findByRole('dialog', { name: 'Employee details' });
  }

  it('shows a skeleton while the record loads', async () => {
    const dialog = await detailsApi(pending);

    expect(within(dialog).getByRole('status')).toHaveTextContent('Loading');
    expect(within(dialog).queryByRole('button', { name: 'Edit' })).not.toBeInTheDocument();
  });

  it('shows EMPLOYEE_NOT_FOUND as not found, without actions', async () => {
    const dialog = await detailsApi(() => refusal(404, 'EMPLOYEE_NOT_FOUND'));

    expect(
      await within(dialog).findByRole('heading', { name: 'Employee not found' }),
    ).toBeInTheDocument();
    expect(
      within(dialog).getByText('The record does not exist. Return to the list and choose again.'),
    ).toBeInTheDocument();
    expect(within(dialog).queryByRole('button', { name: 'Edit' })).not.toBeInTheDocument();
    expect(within(dialog).getByRole('button', { name: 'Close' })).toBeInTheDocument();
  });

  it('shows an error with the request ID and retries', async () => {
    const answers = [refusal(400, 'MALFORMED_REQUEST'), ok(employeeDto(7))];
    const dialog = await detailsApi(() => answers.shift() ?? ok(employeeDto(7)));

    expect(
      await within(dialog).findByRole('heading', { name: 'The employee could not be loaded' }),
    ).toBeInTheDocument();
    expect(within(dialog).getByText(/req_00000000/)).toBeInTheDocument();

    await userEvent.click(within(dialog).getByRole('button', { name: 'Try again' }));
    expect(await within(dialog).findByText('employee7@bank.example')).toBeInTheDocument();
  });

  it('explains a target outside the authority of an employee manager', async () => {
    const dialog = await detailsApi(() => ok(employeeDto(7, { allowedActions: [] })));

    expect(await within(dialog).findByText(VIEW_ONLY)).toBeInTheDocument();
    expect(within(dialog).queryByRole('button', { name: 'Edit' })).not.toBeInTheDocument();
    expect(within(dialog).queryByRole('button', { name: 'Change role' })).not.toBeInTheDocument();
    expect(within(dialog).queryByRole('button', { name: 'Deactivate' })).not.toBeInTheDocument();
  });

  it('gives a viewer the same notice, naming no reason it cannot know', async () => {
    const dialog = await detailsApi(
      () => ok(employeeDto(7, { allowedActions: [] })),
      ['employees.view'],
    );

    expect(await within(dialog).findByText(VIEW_ONLY)).toBeInTheDocument();
    expect(within(dialog).queryByText(/your role/i)).not.toBeInTheDocument();
    expect(within(dialog).queryByRole('button', { name: 'Edit' })).not.toBeInTheDocument();
  });

  it('follows the server even for a viewer: listed actions show no notice', async () => {
    const dialog = await detailsApi(
      () => ok(employeeDto(7, { allowedActions: ['update'] })),
      ['employees.view'],
    );

    expect(await within(dialog).findByRole('button', { name: 'Edit' })).toBeInTheDocument();
    expect(within(dialog).queryByText(VIEW_ONLY)).not.toBeInTheDocument();
  });
});

describe('EMP-02 activation status states', () => {
  async function showActivation(overrides: Record<string, unknown>) {
    const admin = listApi();
    admin.on(`GET /employees/${id(9)}`, () => ok(employeeDto(9, overrides)));
    renderAdmin('/employees', admin, { activation: id(9) });
    await heading('Activation status');
  }

  it('shows an activated account as complete, with no current step', async () => {
    await showActivation({ activationPending: false });

    expect(await screen.findByText('Account activated')).toBeInTheDocument();
    expect(
      screen.getByText('The employee has set a password and can sign in.'),
    ).toBeInTheDocument();
    const steps = within(screen.getByRole('list', { name: 'Activation progress' })).getAllByRole(
      'listitem',
    );
    expect(steps.map((step) => step.textContent)).toEqual([
      'Employee added (done)',
      'Password set by employee (done)',
      'Can sign in (done)',
    ]);
    expect(steps.filter((step) => step.hasAttribute('aria-current'))).toHaveLength(0);
    expect(screen.queryByRole('button', { name: /resend/i })).not.toBeInTheDocument();
  });

  it('shows an employee deactivated before activation, with the links cleared', async () => {
    await showActivation({ status: 'inactive', activationPending: true });

    expect(await screen.findByText('Deactivated before activation')).toBeInTheDocument();
    expect(screen.getByText(/pending links no longer work/)).toBeInTheDocument();
    expect(screen.queryByText('Account activated')).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /resend/i })).not.toBeInTheDocument();
  });

  it('shows an inactive, activated employee as unable to sign in', async () => {
    await showActivation({ status: 'inactive', activationPending: false });

    expect(await screen.findByText('This employee is inactive')).toBeInTheDocument();
    expect(screen.queryByText('Account activated')).not.toBeInTheDocument();
  });
});
