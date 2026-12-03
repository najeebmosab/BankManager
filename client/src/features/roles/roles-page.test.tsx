import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  adminApi,
  CATALOG,
  id,
  list,
  pending,
  preloadPages,
  renderAdmin,
  roleDto,
  rowOf,
  stubLayout,
  table,
} from '@/features/employees/testing/admin-test-kit';
import type { PermissionKey } from '@/lib/permissions';
import { ok, refusal } from '@/test/session';
import { roleSchema } from './role-model';

beforeAll(preloadPages);

beforeEach(() => {
  stubLayout();
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

const ADMIN_ROLE = roleDto(10, {
  name: 'System Administrator',
  isSystemRole: true,
  permissionKeys: CATALOG.map(({ key }) => key),
  assignedEmployeeCount: 1,
  allowedActions: [],
});
const ASSIGNED = roleDto(11, {
  name: 'Teller',
  assignedEmployeeCount: 2,
  allowedActions: ['update'],
});
const UNASSIGNED = roleDto(12, { name: 'Greeter' });
const ROLES = [UNASSIGNED, ADMIN_ROLE, ASSIGNED];

function rolesApi(permissions?: readonly PermissionKey[]) {
  return adminApi(permissions, {
    'GET /roles': () => list(ROLES),
    'GET /roles/permissions': () => ok(CATALOG),
    [`GET /roles/${id(11)}`]: () => ok(ASSIGNED),
    [`GET /roles/${id(12)}`]: () => ok(UNASSIGNED),
    [`GET /roles/${id(10)}`]: () => ok(ADMIN_ROLE),
  });
}

async function menuItems(roleName: string) {
  await userEvent.click(
    within(table('Roles')).getByRole('button', { name: `Actions for role ${roleName}` }),
  );
  const menu = await screen.findByRole('menu');
  return within(menu).getAllByRole('menuitem');
}

describe('ROL-01 role list', () => {
  it('sorts by name by default and shows counts and protection', async () => {
    const admin = rolesApi();
    renderAdmin('/roles', admin);

    await screen.findByRole('table', { name: 'Roles' });
    expect(admin.sent('GET /roles')[0]?.query.toString()).toBe(
      'page=1&pageSize=20&sort=name&order=asc',
    );
    const protectedRow = rowOf('Roles', 'System Administrator');
    expect(within(protectedRow).getByText('Protected')).toBeInTheDocument();
    expect(within(protectedRow).getByText('26 of 26')).toBeInTheDocument();
  });

  it('shows the server total of roles (P5-01)', async () => {
    renderAdmin('/roles', rolesApi());

    const pager = await screen.findByRole('navigation', { name: 'Pagination' });
    expect(within(pager).getByText('1–3 of 3')).toBeInTheDocument();
    expect(within(pager).getByText('Page 1 of 1')).toBeInTheDocument();
  });

  it('pages through the server total and offers the last page beyond the end', async () => {
    const admin = rolesApi();
    admin.on('GET /roles', () =>
      list(ROLES, { page: 1, pageSize: 20, totalItems: 23, totalPages: 2 }),
    );
    const router = renderAdmin('/roles', admin);

    const pager = await screen.findByRole('navigation', { name: 'Pagination' });
    expect(within(pager).getByText('1–20 of 23')).toBeInTheDocument();
    await userEvent.click(within(pager).getByRole('button', { name: 'Next page' }));
    await waitFor(() => {
      expect(router.state.location.search).toBe('?page=2');
    });

    admin.on('GET /roles', () =>
      list([], { page: 5, pageSize: 20, totalItems: 23, totalPages: 2 }),
    );
    await router.navigate('/roles?page=5');
    expect(await screen.findByText('This page has no rows')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Go to page 2' })).toBeInTheDocument();
  });

  it('shows the empty state without a pager when there are no roles', async () => {
    const admin = rolesApi();
    admin.on('GET /roles', () => list([]));
    renderAdmin('/roles', admin);

    expect(await screen.findByText('No roles yet')).toBeInTheDocument();
    expect(screen.queryByRole('navigation', { name: 'Pagination' })).not.toBeInTheDocument();
  });

  it('offers only allowed actions; an assigned role says why it cannot be deleted', async () => {
    renderAdmin('/roles', rolesApi());
    await screen.findByRole('table', { name: 'Roles' });

    expect((await menuItems('System Administrator')).map((item) => item.textContent)).toEqual([
      'View details',
    ]);
    await userEvent.keyboard('{Escape}');

    const assigned = await menuItems('Teller');
    expect(assigned.map((item) => item.textContent)).toEqual([
      'View details',
      'Edit',
      'Delete unavailable: 2 employees assigned',
    ]);
    expect(assigned[2]).toHaveAttribute('aria-disabled', 'true');
    await userEvent.keyboard('{Escape}');

    expect((await menuItems('Greeter')).map((item) => item.textContent)).toEqual([
      'View details',
      'Edit',
      'Delete',
    ]);
  });

  it('is refused without roles.view, and nothing is requested', async () => {
    const admin = rolesApi(['employees.view']);
    renderAdmin('/roles', admin);

    expect(
      await screen.findByRole('heading', { name: 'You do not have access to this page' }),
    ).toBeInTheDocument();
    expect(admin.sent('GET /roles')).toHaveLength(0);
  });

  it('shows Create role only with roles.create (T-UI-11)', async () => {
    renderAdmin('/roles', rolesApi(['roles.view']));

    await screen.findByRole('table', { name: 'Roles' });
    expect(screen.queryByRole('button', { name: 'Create role' })).not.toBeInTheDocument();
  });

  it('keeps the search in the address', async () => {
    const admin = rolesApi();
    const router = renderAdmin('/roles', admin);
    await screen.findByRole('table', { name: 'Roles' });

    await userEvent.type(screen.getByRole('searchbox', { name: 'Search roles' }), 'tell');

    await waitFor(() => {
      expect(router.state.location.search).toBe('?search=tell');
    });
    await waitFor(() => {
      expect(admin.sent('GET /roles').at(-1)?.query.get('search')).toBe('tell');
    });
  });
});

describe('ROL-02 role details', () => {
  it('groups permissions by module and links to the assigned employees', async () => {
    renderAdmin(`/roles?role=${id(11)}`, rolesApi());

    expect(await screen.findByRole('heading', { level: 1, name: 'Teller' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: /^Customers/ })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'View assigned employees' })).toHaveAttribute(
      'href',
      `/employees?roleId=${id(11)}`,
    );
    const remove = screen.getByRole('button', { name: 'Delete role' });
    expect(remove).toBeDisabled();
    expect(remove).toHaveAccessibleDescription(/2 employees hold this role/);
  });

  it('shows the protected role read-only', async () => {
    renderAdmin(`/roles?role=${id(10)}`, rolesApi());

    await screen.findByRole('heading', { level: 1, name: 'System Administrator' });
    expect(screen.getByText('Protected role')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Edit role' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Delete role' })).not.toBeInTheDocument();
  });

  it('shows ROLE_NOT_FOUND as not found', async () => {
    const admin = rolesApi();
    admin.on(`GET /roles/${id(99)}`, () => refusal(404, 'ROLE_NOT_FOUND'));
    renderAdmin(`/roles?role=${id(99)}`, admin);

    expect(await screen.findByRole('heading', { name: 'Role not found' })).toBeInTheDocument();
  });
});

describe('ROL-03 permission matrix', () => {
  it('shows every permission by module with a granted or not granted mark', async () => {
    renderAdmin('/roles?view=matrix', rolesApi());

    const customers = await screen.findByRole('table', { name: 'Customers permissions by role' });
    expect(within(customers).getAllByRole('row')).toHaveLength(5);
    const tables = screen.getAllByRole('table');
    const permissionRows = tables.reduce(
      (count, element) => count + within(element).getAllByRole('row').length - 1,
      0,
    );
    expect(permissionRows).toBe(26);
    const viewRow = within(customers).getByRole('row', { name: /customers view/ });
    expect(within(viewRow).getAllByRole('img', { name: 'Granted' })).toHaveLength(3);
    const createRow = within(customers).getByRole('row', { name: /customers create/ });
    expect(within(createRow).getAllByRole('img', { name: 'Not granted' })).toHaveLength(2);
    expect(screen.getByRole('region', { name: 'Customers permissions by role' })).toHaveAttribute(
      'tabindex',
      '0',
    );
  });
});

describe('ROL-D1, D2, D3 role dialogs', () => {
  it('requires a permission and offers only the permissions the actor holds', async () => {
    const admin = rolesApi(['roles.view', 'roles.create', 'customers.view']);
    renderAdmin('/roles', admin);

    await userEvent.click(await screen.findByRole('button', { name: 'Create role' }));
    const dialog = await screen.findByRole('dialog', { name: 'Create role' });
    const held = await within(dialog).findByRole('checkbox', { name: 'customers view' });
    expect(held).toBeEnabled();
    expect(within(dialog).getByRole('checkbox', { name: 'accounts view' })).toBeDisabled();
    expect(
      within(dialog).getByRole('checkbox', { name: 'accounts view' }),
    ).toHaveAccessibleDescription(/Unavailable: your role does not include it\./);

    await userEvent.type(within(dialog).getByLabelText('Role name'), 'Front desk');
    await userEvent.click(within(dialog).getByRole('button', { name: 'Create role' }));

    expect(await within(dialog).findByText('Choose at least one permission.')).toBeInTheDocument();
    expect(admin.sent('POST /roles')).toHaveLength(0);
  });

  it('sends name, description, and keys, and shows DUPLICATE_ROLE_NAME on the name', async () => {
    const admin = rolesApi();
    admin.on('POST /roles', () => refusal(409, 'DUPLICATE_ROLE_NAME'));
    renderAdmin('/roles', admin);

    await userEvent.click(await screen.findByRole('button', { name: 'Create role' }));
    const dialog = await screen.findByRole('dialog', { name: 'Create role' });
    await userEvent.type(within(dialog).getByLabelText('Role name'), 'teller');
    await userEvent.click(await within(dialog).findByRole('checkbox', { name: 'customers view' }));
    expect(within(dialog).getByRole('group', { name: /Customers/ })).toHaveTextContent('1 of 4');
    await userEvent.click(within(dialog).getByRole('button', { name: 'Create role' }));

    const name = within(dialog).getByLabelText('Role name');
    await waitFor(() => {
      expect(name).toHaveAccessibleDescription(/A role with this name already exists\./);
    });
    expect(admin.sent('POST /roles')[0]?.body).toEqual({
      name: 'teller',
      description: '',
      permissionKeys: ['customers.view'],
    });
  });

  it('asks before discarding an edited role (T-UI-12)', async () => {
    renderAdmin(`/roles?role=${id(11)}`, rolesApi());
    await userEvent.click(await screen.findByRole('button', { name: 'Edit role' }));
    const dialog = await screen.findByRole('dialog', { name: 'Edit role' });

    expect(within(dialog).getByText(/2 employees hold this role/)).toBeInTheDocument();
    await userEvent.type(within(dialog).getByLabelText('Role name'), ' desk');
    await userEvent.keyboard('{Escape}');

    expect(
      await screen.findByRole('alertdialog', { name: 'Discard unsaved changes?' }),
    ).toBeInTheDocument();
  });

  it('shows ROLE_IN_USE and leaves only Close', async () => {
    const admin = rolesApi();
    admin.on(`DELETE /roles/${id(12)}`, () => refusal(409, 'ROLE_IN_USE'));
    renderAdmin('/roles', admin);
    await screen.findByRole('table', { name: 'Roles' });

    const items = await menuItems('Greeter');
    const remove = items.find((item) => item.textContent === 'Delete');
    if (!remove) throw new Error('Delete is missing.');
    await userEvent.click(remove);
    const dialog = await screen.findByRole('alertdialog', { name: 'Delete role?' });
    await userEvent.click(within(dialog).getByRole('button', { name: 'Delete role' }));

    expect(await within(dialog).findByRole('alert')).toHaveTextContent(
      'This role is assigned to employees',
    );
    expect(within(dialog).queryByRole('button', { name: 'Delete role' })).not.toBeInTheDocument();
    expect(within(dialog).getByRole('button', { name: 'Close' })).toBeInTheDocument();
  });

  it('deletes an unassigned role from its details and returns to the list', async () => {
    const admin = rolesApi();
    admin.on(`DELETE /roles/${id(12)}`, () => ok({}));
    const router = renderAdmin(`/roles?role=${id(12)}`, admin);

    await userEvent.click(await screen.findByRole('button', { name: 'Delete role' }));
    const dialog = await screen.findByRole('alertdialog', { name: 'Delete role?' });
    await userEvent.click(within(dialog).getByRole('button', { name: 'Delete role' }));

    expect(await screen.findByText('Role deleted')).toBeInTheDocument();
    await waitFor(() => {
      expect(router.state.location.search).toBe('');
    });
  });
});

describe('a role outside the actor authority', () => {
  // Assigned, but the server allows neither action: the actor lacks some of its permissions.
  const LIMITED = roleDto(13, {
    name: 'Auditor',
    assignedEmployeeCount: 3,
    allowedActions: [],
  });

  function limitedApi() {
    const admin = rolesApi();
    admin.on('GET /roles', () => list([LIMITED, ASSIGNED]));
    admin.on(`GET /roles/${id(13)}`, () => ok(LIMITED));
    return admin;
  }

  it('is read-only in the list, without the assignment as a reason', async () => {
    renderAdmin('/roles', limitedApi());
    await screen.findByRole('table', { name: 'Roles' });

    expect((await menuItems('Auditor')).map((item) => item.textContent)).toEqual(['View details']);
    await userEvent.keyboard('{Escape}');
    // A role within the authority still gives the reason.
    expect((await menuItems('Teller')).map((item) => item.textContent)).toContain(
      'Delete unavailable: 2 employees assigned',
    );
  });

  it('is read-only in its details, without the assignment as a reason', async () => {
    renderAdmin(`/roles?role=${id(13)}`, limitedApi());

    await screen.findByRole('heading', { level: 1, name: 'Auditor' });
    expect(screen.getByText('View only')).toBeInTheDocument();
    expect(screen.queryByText(/permissions that your role does not/)).not.toBeInTheDocument();
    expect(screen.queryByText('Delete is unavailable')).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Delete role' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Edit role' })).not.toBeInTheDocument();
  });
});

describe('a role the actor may only delete', () => {
  it('names no reason it cannot know when an assigned role allows nothing', async () => {
    // roles.delete without roles.update: the server allows neither action on an assigned role.
    const admin = rolesApi(['roles.view', 'roles.delete']);
    admin.on(`GET /roles/${id(11)}`, () => ok({ ...ASSIGNED, allowedActions: [] }));
    renderAdmin(`/roles?role=${id(11)}`, admin);

    await screen.findByRole('heading', { level: 1, name: 'Teller' });
    expect(screen.getByText('View only')).toBeInTheDocument();
    expect(screen.queryByText(/permissions that your role does not/)).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Edit role' })).not.toBeInTheDocument();
  });
});

describe('ROL-02 and ROL-03 loading and errors', () => {
  it('shows a skeleton while the role loads', async () => {
    const admin = rolesApi();
    admin.on(`GET /roles/${id(11)}`, pending);
    renderAdmin(`/roles?role=${id(11)}`, admin);

    expect(await screen.findByRole('heading', { level: 1, name: 'Role' })).toBeInTheDocument();
    expect(screen.getByRole('status')).toHaveTextContent('Loading');
    expect(screen.queryByRole('button', { name: 'Edit role' })).not.toBeInTheDocument();
  });

  it('shows a role error with the request ID and retries', async () => {
    const admin = rolesApi();
    admin.on(`GET /roles/${id(11)}`, () => refusal(400, 'MALFORMED_REQUEST'));
    renderAdmin(`/roles?role=${id(11)}`, admin);

    expect(
      await screen.findByRole('heading', { name: 'The role could not be loaded' }),
    ).toBeInTheDocument();
    expect(screen.getByText(/req_00000000/)).toBeInTheDocument();

    admin.on(`GET /roles/${id(11)}`, () => ok(ASSIGNED));
    await userEvent.click(screen.getByRole('button', { name: 'Try again' }));
    expect(await screen.findByRole('heading', { level: 1, name: 'Teller' })).toBeInTheDocument();
  });

  it('shows a skeleton while the matrix loads', async () => {
    const admin = rolesApi();
    admin.on('GET /roles', pending);
    renderAdmin('/roles?view=matrix', admin);

    expect(
      await screen.findByRole('heading', { level: 1, name: 'Permission matrix' }),
    ).toBeInTheDocument();
    expect(screen.getByRole('status')).toHaveTextContent('Loading');
    expect(screen.queryByRole('table')).not.toBeInTheDocument();
  });

  it('shows one matrix error when the catalogue fails, and retries', async () => {
    const admin = rolesApi();
    admin.on('GET /roles/permissions', () => refusal(400, 'MALFORMED_REQUEST'));
    renderAdmin('/roles?view=matrix', admin);

    expect(
      await screen.findByRole('heading', { name: 'The permission matrix could not be loaded' }),
    ).toBeInTheDocument();
    expect(screen.getByText(/req_00000000/)).toBeInTheDocument();
    expect(screen.queryByRole('table')).not.toBeInTheDocument();

    admin.on('GET /roles/permissions', () => ok(CATALOG));
    await userEvent.click(screen.getByRole('button', { name: 'Try again' }));
    expect(
      await screen.findByRole('table', { name: 'Customers permissions by role' }),
    ).toBeInTheDocument();
  });
});

describe('ROL-D1 and ROL-D2 refusals', () => {
  async function openEdit(admin: ReturnType<typeof rolesApi>, roleId = id(12)) {
    renderAdmin(`/roles?role=${roleId}`, admin);
    await userEvent.click(await screen.findByRole('button', { name: 'Edit role' }));
    return screen.findByRole('dialog', { name: 'Edit role' });
  }

  it('keeps the create form open after PRIVILEGE_ESCALATION_DENIED', async () => {
    const admin = rolesApi();
    admin.on('POST /roles', () => refusal(403, 'PRIVILEGE_ESCALATION_DENIED'));
    renderAdmin('/roles', admin);

    await userEvent.click(await screen.findByRole('button', { name: 'Create role' }));
    const dialog = await screen.findByRole('dialog', { name: 'Create role' });
    await userEvent.type(within(dialog).getByLabelText('Role name'), 'Front desk');
    await userEvent.click(await within(dialog).findByRole('checkbox', { name: 'customers view' }));
    await userEvent.click(within(dialog).getByRole('button', { name: 'Create role' }));

    const alert = await within(dialog).findByRole('alert');
    expect(alert).toHaveTextContent('This role is beyond your authority');
    expect(alert).toHaveTextContent('PRIVILEGE_ESCALATION_DENIED');
    expect(within(dialog).getByRole('button', { name: 'Create role' })).toBeEnabled();
    expect(within(dialog).getByLabelText('Role name')).not.toHaveAttribute('readonly');
    const box = within(dialog).getByRole('checkbox', { name: 'customers view' });
    expect(box).toBeEnabled();
    // Another set of permissions can be chosen and sent.
    await userEvent.click(box);
    await userEvent.click(within(dialog).getByRole('checkbox', { name: 'accounts view' }));
    await userEvent.click(within(dialog).getByRole('button', { name: 'Create role' }));
    await waitFor(() => {
      expect(admin.sent('POST /roles')).toHaveLength(2);
    });
    expect(admin.sent('POST /roles')[1]?.body).toMatchObject({ permissionKeys: ['accounts.view'] });
  });

  it.each([
    ['PRIVILEGE_ESCALATION_DENIED', 403, 'This role is beyond your authority'],
    ['PROTECTED_ROLE', 409, 'This role is protected'],
  ])('shows %s on edit and leaves only Close', async (code, status, title) => {
    const admin = rolesApi();
    admin.on(`PATCH /roles/${id(12)}`, () => refusal(status, code));
    const dialog = await openEdit(admin);

    await userEvent.type(within(dialog).getByLabelText('Role name'), ' desk');
    await userEvent.click(within(dialog).getByRole('button', { name: 'Save changes' }));

    const alert = await within(dialog).findByRole('alert');
    expect(alert).toHaveTextContent(title);
    expect(alert).toHaveTextContent(code);
    expect(within(dialog).queryByRole('button', { name: 'Save changes' })).not.toBeInTheDocument();
    expect(within(dialog).getByLabelText('Role name')).toHaveAttribute('readonly');
    expect(within(dialog).getByRole('checkbox', { name: 'customers view' })).toBeDisabled();

    await userEvent.click(within(dialog).getByRole('button', { name: 'Close' }));
    await waitFor(() => {
      expect(screen.queryByRole('dialog', { name: 'Edit role' })).not.toBeInTheDocument();
    });
    expect(admin.sent(`PATCH /roles/${id(12)}`)).toHaveLength(1);
  });

  it('disables, with the reason, the permissions a limited actor does not hold', async () => {
    const admin = rolesApi(['roles.view', 'roles.update', 'customers.view', 'accounts.view']);
    const dialog = await openEdit(admin);

    expect(await within(dialog).findByText('Some permissions are unavailable')).toBeInTheDocument();
    const held = within(dialog).getByRole('checkbox', { name: 'customers view' });
    expect(held).toBeEnabled();
    expect(held).toBeChecked();
    const lacking = within(dialog).getByRole('checkbox', { name: 'customers create' });
    expect(lacking).toBeDisabled();
    expect(lacking).toHaveAccessibleDescription(/Unavailable: your role does not include it\./);
  });
});

describe('a role with permissions this client does not know', () => {
  const FUTURE = roleDto(14, {
    name: 'Reporter',
    permissionKeys: ['customers.view', 'reports.export'],
    allowedActions: ['update'],
  });

  it('keeps the unknown keys apart instead of dropping them', () => {
    const role = roleSchema.parse(FUTURE);

    expect(role.permissionKeys).toEqual(['customers.view']);
    expect(role.unknownPermissionKeys).toEqual(['reports.export']);
  });

  it('cannot be edited here, so a save never drops them', async () => {
    const admin = rolesApi();
    admin.on(`GET /roles/${id(14)}`, () => ok(FUTURE));
    renderAdmin(`/roles?role=${id(14)}`, admin);

    await userEvent.click(await screen.findByRole('button', { name: 'Edit role' }));
    const dialog = await screen.findByRole('dialog', { name: 'Edit role' });

    expect(within(dialog).getByText('This role cannot be edited here')).toBeInTheDocument();
    expect(within(dialog).getByText(/saving could remove them/)).toBeInTheDocument();
    expect(within(dialog).getByRole('button', { name: 'Save changes' })).toBeDisabled();
    expect(within(dialog).getByLabelText('Role name')).toHaveAttribute('readonly');
    expect(await within(dialog).findByRole('checkbox', { name: 'customers view' })).toBeDisabled();
    await userEvent.click(within(dialog).getByRole('button', { name: 'Save changes' }));
    expect(admin.sent(`PATCH /roles/${id(14)}`)).toHaveLength(0);
  });
});
