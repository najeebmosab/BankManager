/* Roles and permissions: list, details, matrix, and dialogs (ROL-01..03, ROL-D1..D3). */
/* global window */
(function () {
  const BM = window.BM;
  const esc = BM.esc;

  const actorKeys = (ctx) =>
    ctx.state === 'limited-actor'
      ? ctx.data.sessionRoles.manager.permissions.concat(
          'roles.view',
          'roles.create',
          'roles.update',
        )
      : ctx.data.sessionRoles[ctx.roleKey].permissions;
  const within = (ctx, role) => role.permissionKeys.every((key) => actorKeys(ctx).includes(key));

  /* Mirrors Role.allowedActions (BR-RBAC-04/05). Deletion of an assigned role is shown disabled. */
  const allowedActions = (ctx, role) => ({
    update: ctx.can('roles.update') && !role.isSystemRole && within(ctx, role),
    delete: ctx.can('roles.delete') && !role.isSystemRole && within(ctx, role),
  });
  const modules = (permissions) => [...new Set(permissions.map((p) => p.module))];
  const find = (ctx, key) => ctx.data.roles.find((r) => r.key === key);
  const pick = (ctx, fallbackKey) =>
    ctx.data.roles.find((r) => r.id === ctx.params.id) || find(ctx, fallbackKey);
  const protectedBadge = (ctx, role) =>
    role.isSystemRole ? ctx.ui.badge('Protected', 'primary', 'lock') : '';
  const employeesText = (n) => `${n} ${n === 1 ? 'employee' : 'employees'}`;
  const holders = (n) => `${employeesText(n)} ${n === 1 ? 'holds' : 'hold'} this role.`;
  const tabs = (ctx, current) =>
    ctx.ui.tabs({
      label: 'Role views',
      items: [
        { label: 'Roles', go: 'ROL-01', current: current === 'ROL-01' },
        { label: 'Permission matrix', go: 'ROL-03', current: current === 'ROL-03' },
      ],
    });
  const createButton = (ctx) =>
    ctx.can('roles.create') &&
    ctx.ui.button({ label: 'Create role', icon: 'plus', variant: 'primary', go: 'ROL-D1' });

  const pageLayout = (desktop, mobile) => ({
    desktop,
    tablet: 'Same order in a narrower column; the sidebar is collapsible.',
    mobile,
    wide: 'Wide page limit with additional columns.',
  });

  /* ---------- ROL-01 ---------- */
  BM.screen({
    id: 'ROL-01',
    name: 'Role list',
    area: 'Roles',
    route: '/roles',
    nav: 'ROL-01',
    breadcrumbs: [['Roles & Permissions', 'ROL-01']],
    permissions: ['roles.view'],
    width: 'wide',
    states: ['default', 'loading', 'updating', 'no-results', 'error'],
    stateNotes: {
      default: 'All roles with assigned counts, sorted by name',
      loading: 'Skeleton rows',
      updating: 'Previous rows marked as updating',
      'no-results': 'Search matches no role',
      error:
        'Error state with retry and request ID. A no-data state cannot occur: the protected role always exists',
    },
    render(ctx) {
      const { ui, data } = ctx;
      const header = ui.pageHeader({
        title: 'Roles & Permissions',
        subtitle: 'A role is a set of permissions. Each employee has exactly one.',
        actions: [createButton(ctx)],
      });
      const searching = ['updating', 'no-results'].includes(ctx.state);
      const filters = ui.filterBar({
        search: {
          label: 'Search roles',
          value: ctx.state === 'no-results' ? 'zz-no-match' : searching ? 'bank' : '',
        },
        updating: ctx.state === 'updating',
      });
      const head = `${header}${tabs(ctx, 'ROL-01')}${filters}`;
      const listState = ui.listState(ctx.state, { noun: 'Roles' });
      if (listState) return `<div class="stack">${head}${listState}</div>`;
      const rows = data.roles.slice().sort((a, b) => a.name.localeCompare(b.name));
      const table = ui.table({
        caption: 'Roles',
        columns: [
          {
            label: 'Role',
            sort: 'name',
            sortDir: 'asc',
            render: (r) => `<span class="row">${esc(r.name)}${protectedBadge(ctx, r)}</span>`,
          },
          {
            label: 'Description',
            priority: 2,
            render: (r) =>
              `<span class="clip" title="${esc(r.description)}">${esc(r.description)}</span>`,
          },
          {
            label: 'Permissions',
            num: true,
            render: (r) => `${r.permissionKeys.length} of ${data.permissions.length}`,
          },
          { label: 'Employees', num: true, render: (r) => String(r.assignedEmployeeCount) },
          {
            label: 'Created',
            sort: 'createdAt',
            priority: 3,
            render: (r) => esc(BM.formatDate(r.createdAt)),
          },
        ],
        rows,
        rowGo: (r) => ({ go: 'ROL-02', params: { id: r.id }, label: `View role ${r.name}` }),
        actions: (r) => {
          const allowed = allowedActions(ctx, r);
          const params = { id: r.id };
          return [
            { label: 'View details', icon: 'eye', go: 'ROL-02', params },
            allowed.update && { label: 'Edit', icon: 'pencil', go: 'ROL-D2', params },
            allowed.delete &&
              (r.assignedEmployeeCount
                ? {
                    label: `Delete unavailable: ${employeesText(r.assignedEmployeeCount)} assigned`,
                    icon: 'ban',
                    attrs: {
                      'aria-disabled': 'true',
                      'data-toast':
                        'Move the assigned employees to another role before deleting this one.',
                      'data-tone': 'info',
                    },
                  }
                : { label: 'Delete', icon: 'trash-2', go: 'ROL-D3', params, danger: true }),
          ];
        },
      });
      return `<div class="stack">${head}${table}${ui.pagination({ page: 1, pageSize: 20, total: rows.length })}</div>`;
    },
    spec: {
      purpose: 'Browse roles and start role management.',
      entry: 'Sidebar item Roles & Permissions.',
      anatomy: [
        'Page header with Create role',
        'View tabs',
        'Search',
        'Role table or record list',
        'Pagination',
      ],
      hierarchy: 'Role name and protection, then permission and employee counts.',
      layout: pageLayout('Full-width table.', 'Record cards with all fields.'),
      components: ['PageHeader', 'Tabs', 'FilterBar', 'DataTable', 'Badge', 'Pagination'],
      data: [
        'Role: id, name, description, permissionKeys (count), isSystemRole, assignedEmployeeCount, createdAt, allowedActions',
      ],
      actions: [
        'Create role — roles.create — ROL-D1',
        'View details — roles.view — ROL-02',
        'Edit — allowedActions.update — ROL-D2',
        'Delete — allowedActions.delete and no assigned employee — ROL-D3',
      ],
      validation: ['Search is limited to 100 characters.'],
      interaction: [
        'Sort by name or createdAt only.',
        'An assigned role shows delete as unavailable with the reason; activating it only explains.',
      ],
      success: 'The role is found with only permitted actions.',
      a11y: [
        'The unavailable delete item states its reason in its name and uses aria-disabled.',
        'Protected status is icon plus text.',
      ],
      rules: ['BR-RBAC-05', 'BR-RBAC-09', 'BR-RBAC-10'],
      api: ['API-34'],
      acceptance: [
        'The protected role offers neither edit nor delete.',
        'An assigned role cannot be deleted from the list.',
        'Only name and createdAt are sortable.',
      ],
    },
    wire: {
      desktop: [
        ['header', 'Roles & Permissions', ['Create role']],
        ['tabs', ['Roles', 'Permission matrix']],
        ['filters', ['Search']],
        ['table', ['Role', 'Description', 'Permissions', 'Employees', 'Created'], 7],
      ],
      mobile: [
        ['header', 'Roles & Permissions', ['Create role']],
        ['tabs', ['Roles', 'Matrix']],
        ['filters', ['Search']],
        ['cards', 4],
      ],
    },
  });

  /* ---------- ROL-02 ---------- */
  const shown = (ctx) => {
    const forced = { protected: 'admin', unassigned: 'greeter' }[ctx.state];
    return forced ? find(ctx, forced) : pick(ctx, 'teller');
  };
  BM.screen({
    id: 'ROL-02',
    name: 'Role details',
    area: 'Roles',
    route: '/roles?role=:id',
    nav: 'ROL-01',
    breadcrumbs: (ctx) => [['Roles & Permissions', 'ROL-01'], [shown(ctx).name]],
    permissions: ['roles.view'],
    states: ['default', 'protected', 'unassigned', 'loading', 'not-found', 'error'],
    stateNotes: {
      default: 'Assigned custom or default role: delete disabled with the reason',
      protected: 'System Administrator: read-only',
      unassigned: 'Unassigned role: delete available',
      loading: 'Skeleton',
      'not-found': 'ROLE_NOT_FOUND',
      error: 'Error state with retry and request ID',
    },
    render(ctx) {
      const { ui, data } = ctx;
      const back = { label: 'Roles', go: 'ROL-01' };
      const shell = (title, body) =>
        `<div class="stack">${ui.pageHeader({ title, back })}${body}</div>`;
      if (ctx.state === 'loading') return shell('Role', ui.skeleton('detail', 6));
      if (ctx.state === 'error')
        return shell(
          'Role',
          ui.card({ body: ui.errorState({ title: 'The role could not be loaded' }) }),
        );
      if (ctx.state === 'not-found')
        return shell(
          'Role',
          ui.card({
            body: ui.emptyState({
              icon: 'search-x',
              title: 'Role not found',
              text: 'It may have been deleted.',
              actions: [ui.button({ label: 'Back to roles', variant: 'primary', go: 'ROL-01' })],
            }),
          }),
        );
      const role = shown(ctx);
      const allowed = allowedActions(ctx, role);
      const assigned = role.assignedEmployeeCount;
      const params = { id: role.id };
      const header = ui.pageHeader({
        title: role.name,
        back,
        metaHtml: protectedBadge(ctx, role),
        subtitle: role.description,
        actions: [
          allowed.delete &&
            ui.button({
              label: 'Delete role',
              icon: 'trash-2',
              go: 'ROL-D3',
              params,
              disabled: assigned > 0,
              attrs: assigned ? { 'aria-describedby': 'role-delete-reason' } : undefined,
            }),
          allowed.update &&
            ui.button({
              label: 'Edit role',
              icon: 'pencil',
              variant: 'primary',
              go: 'ROL-D2',
              params,
            }),
        ],
      });
      let notice = '';
      if (role.isSystemRole)
        notice = ui.alert({
          title: 'Protected role',
          text: 'It always holds every permission and cannot be renamed, changed, or deleted.',
        });
      else if (!within(ctx, role))
        notice = ui.alert({
          title: 'Read-only for your role',
          text: 'This role holds permissions that your role does not, so you cannot edit or delete it.',
        });
      else if (allowed.delete && assigned)
        notice = `<div id="role-delete-reason">${ui.alert({ title: 'Delete is unavailable', text: `${holders(assigned)} Assign another role first.` })}</div>`;
      const summary = ui.card({
        title: 'Summary',
        body:
          ui.details([
            ['Assigned employees', ui.text(assigned)],
            ['Permissions', ui.text(`${role.permissionKeys.length} of ${data.permissions.length}`)],
            ['Created', ui.text(BM.formatDateTime(role.createdAt))],
            ['Last updated', ui.text(BM.formatDateTime(role.updatedAt))],
          ]) +
          (assigned && ctx.can('employees.view')
            ? `<p>${ui.link({ label: 'View assigned employees', go: 'EMP-01', params: { roleId: role.id } })}</p>`
            : ''),
      });
      const groups = modules(data.permissions)
        .map((module) => {
          const all = data.permissions.filter((p) => p.module === module);
          const held = all.filter((p) => role.permissionKeys.includes(p.key));
          const list = held.length
            ? `<ul class="stack stack--sm">${held.map((p) => `<li><div class="cell"><span>${esc(p.name)}</span><span class="cell__meta">${esc(p.description)}</span></div></li>`).join('')}</ul>`
            : '<p class="muted">No permissions in this module.</p>';
          return `<section class="permission-group"><h3><span>${esc(module)}</span>${ui.badge(`${held.length} of ${all.length}`)}</h3>${list}</section>`;
        })
        .join('');
      return `<div class="stack">${header}${notice}${summary}${ui.card({ title: 'Permissions', caption: 'Granted permissions, grouped by module.', body: `<div class="permission-matrix">${groups}</div>` })}</div>`;
    },
    spec: {
      purpose: 'Show what one role grants and whether it can be changed or deleted.',
      entry: 'Row in the role list or a matrix column.',
      anatomy: [
        'Back link and header with actions',
        'Protection or availability notice',
        'Summary',
        'Permissions by module',
      ],
      hierarchy: 'Name and protection, then usage, then permissions.',
      layout: pageLayout('Permission groups flow in several columns.', 'One column of groups.'),
      components: ['PageHeader', 'Badge', 'Alert', 'DescriptionList', 'PermissionGroup'],
      data: [
        'Role: all DTO fields including allowedActions',
        'Permission: key, name, module, description',
      ],
      actions: [
        'Edit role — allowedActions.update — ROL-D2',
        'Delete role — allowedActions.delete — ROL-D3; disabled while employees are assigned',
        'View assigned employees — employees.view — EMP-01 filtered by roleId',
      ],
      validation: [],
      interaction: ['The disabled delete button is described by a visible reason.'],
      success: 'Not applicable: read-only.',
      a11y: ['Module groups have headings.', 'The disabled control references its reason.'],
      rules: ['BR-RBAC-04', 'BR-RBAC-05', 'BR-RBAC-09'],
      api: ['API-35', 'API-36'],
      acceptance: [
        'The protected role is read-only.',
        'Delete is disabled with the reason when assignedEmployeeCount is above zero.',
      ],
    },
    wire: {
      desktop: [
        ['header', 'Role name', ['Delete role', 'Edit role']],
        ['alert', 'Availability notice'],
        ['panel', 'Summary', ['Employees', 'Permissions', 'Created', 'Updated']],
        [
          'columns',
          [['panel', 'Customers / Accounts', ['Permission', 'Permission']]],
          [['panel', 'Transactions / System', ['Permission']]],
        ],
      ],
      mobile: [
        ['header', 'Role name', ['Edit role']],
        ['alert', 'Availability notice'],
        ['panel', 'Summary', ['Employees', 'Permissions']],
        ['panel', 'Permissions by module', ['Customers', 'Accounts']],
      ],
    },
  });

  /* ---------- ROL-03 ---------- */
  BM.screen({
    id: 'ROL-03',
    name: 'Permission matrix',
    area: 'Roles',
    route: '/roles?view=matrix',
    nav: 'ROL-01',
    breadcrumbs: [['Roles & Permissions', 'ROL-01'], ['Permission matrix']],
    permissions: ['roles.view'],
    width: 'wide',
    states: ['default', 'loading', 'error'],
    stateNotes: {
      default: 'Permissions by role, read-only',
      loading: 'Skeleton while catalog and roles load',
      error: 'Either request failed: one error state with retry',
    },
    render(ctx) {
      const { ui, data } = ctx;
      const head = `${ui.pageHeader({ title: 'Permission matrix', subtitle: 'Read-only comparison of every role. Edit a role to change it.', actions: [createButton(ctx)] })}${tabs(ctx, 'ROL-03')}`;
      if (ctx.state === 'loading')
        return `<div class="stack">${head}${ui.skeleton('table', 10)}</div>`;
      if (ctx.state === 'error')
        return `<div class="stack">${head}${ui.card({ body: ui.errorState({ title: 'The permission matrix could not be loaded' }) })}</div>`;
      const roles = data.roles;
      /* Labelled images: visually hidden text would escape the scroll region. */
      const mark = (granted) =>
        granted
          ? `<span role="img" aria-label="Granted">${ui.icon('check', 'sm')}</span>`
          : '<span class="muted" role="img" aria-label="Not granted">—</span>';
      const tables = modules(data.permissions)
        .map((module) => {
          const permissions = data.permissions.filter((p) => p.module === module);
          const rows = permissions
            .map(
              (p) =>
                `<tr><th scope="row">${esc(p.name)}</th>${roles.map((r) => `<td>${mark(r.permissionKeys.includes(p.key))}</td>`).join('')}</tr>`,
            )
            .join('');
          return ui.card({
            title: module,
            flush: true,
            body: `<div class="table"><div class="table__scroll" tabindex="0" role="region" aria-label="${esc(module)} permissions by role"><table><caption class="sr-only">${esc(module)} permissions by role</caption><thead><tr><th scope="col">Permission</th>${roles.map((r) => `<th scope="col">${ui.link({ label: r.name, go: 'ROL-02', params: { id: r.id } })}</th>`).join('')}</tr></thead><tbody>${rows}</tbody></table></div></div>`,
          });
        })
        .join('');
      return `<div class="stack">${head}${tables}</div>`;
    },
    spec: {
      purpose: 'Compare which roles hold which permissions.',
      entry: 'Permission matrix tab on Roles & Permissions.',
      anatomy: ['Header', 'View tabs', 'One table per module: permission rows, role columns'],
      hierarchy: 'Module, permission, then the granted marks.',
      layout: pageLayout(
        'Tables fill the width.',
        'Each table scrolls horizontally inside its own focusable region; the page does not.',
      ),
      components: ['PageHeader', 'Tabs', 'Card', 'MatrixTable'],
      data: ['Role: id, name, permissionKeys', 'Permission: key, name, module'],
      actions: ['Open role — roles.view — ROL-02', 'Create role — roles.create — ROL-D1'],
      validation: [],
      interaction: [
        'Nothing is editable in the matrix.',
        'Roles are loaded with pageSize 100; beyond that the matrix needs paging.',
      ],
      success: 'Not applicable: read-only.',
      a11y: [
        'Each cell has the text Granted or Not granted.',
        'Row and column headers are associated.',
        'Scroll regions are keyboard focusable.',
      ],
      rules: ['BR-RBAC-10'],
      api: ['API-34', 'API-35'],
      acceptance: [
        'All 26 permissions appear grouped by module.',
        'No page-level horizontal scroll at 320px.',
      ],
    },
    wire: {
      desktop: [
        ['header', 'Permission matrix', ['Create role']],
        ['tabs', ['Roles', 'Permission matrix']],
        ['table', ['Permission', 'Role A', 'Role B', 'Role C'], 5],
        ['table', ['Permission', 'Role A', 'Role B', 'Role C'], 4],
      ],
      mobile: [
        ['header', 'Permission matrix', []],
        ['tabs', ['Roles', 'Matrix']],
        ['table', ['Permission', 'Role A'], 5],
      ],
    },
  });

  /* ---------- create and edit ---------- */
  const permissionFields = (ctx, selected, locked) =>
    `<div class="permission-matrix">${modules(ctx.data.permissions)
      .map((module) => {
        const permissions = ctx.data.permissions.filter((p) => p.module === module);
        const count = permissions.filter((p) => selected.includes(p.key)).length;
        return `<fieldset class="permission-group" data-module><legend><span>${esc(module)}</span><span class="muted" data-count>${count} of ${permissions.length}</span></legend>${permissions
          .map((p) => {
            const held = actorKeys(ctx).includes(p.key);
            return ctx.ui.checkbox({
              name: 'permissionKeys',
              value: p.key,
              label: p.name,
              checked: selected.includes(p.key),
              disabled: locked || !held,
              hint: held
                ? p.description
                : `${p.description} Unavailable: your role does not include it.`,
            });
          })
          .join('')}</fieldset>`;
      })
      .join('')}</div>`;

  const countSelected = (control) => {
    const group = control.closest('[data-module]');
    if (!group) return;
    const boxes = group.querySelectorAll('input[type="checkbox"]');
    const checked = group.querySelectorAll('input:checked').length;
    group.querySelector('[data-count]').textContent = `${checked} of ${boxes.length}`;
  };

  const problems = {
    'privilege-escalation': [
      'danger',
      'This role is beyond your authority',
      'It includes, or would include, a permission that your role does not hold. (PRIVILEGE_ESCALATION_DENIED)',
    ],
    protected: [
      'danger',
      'This role is protected',
      'The System Administrator role cannot be changed or deleted. (PROTECTED_ROLE)',
    ],
    'role-in-use': [
      'danger',
      'This role is assigned to employees',
      'Assign those employees another role, then delete it. (ROLE_IN_USE)',
    ],
    concurrent: [
      'warning',
      'Another change happened at the same time',
      'Nothing was saved. Check the current role, then try again. (CONCURRENT_MODIFICATION)',
    ],
    'outcome-unknown': [
      'warning',
      'We could not confirm whether the change was saved',
      'Reload the roles and verify before trying again. (TRANSACTION_OUTCOME_UNKNOWN)',
    ],
  };
  const problem = (ctx, state) => {
    if (!problems[state]) return '';
    const [tone, title, text] = problems[state];
    return ctx.ui.alert({
      tone,
      title,
      text,
      live: true,
      actions: ['outcome-unknown', 'role-in-use'].includes(state)
        ? [
            ctx.ui.button({
              label: 'Reload and verify',
              size: 'sm',
              icon: 'refresh-cw',
              attrs: { 'data-retry': true },
            }),
          ]
        : undefined,
    });
  };
  const footer = (ctx, state, label, variant) => {
    const busy = state === 'submitting';
    const beyondAuthority = state === 'privilege-escalation' && label !== 'Create role';
    if (beyondAuthority || ['protected', 'role-in-use', 'outcome-unknown'].includes(state))
      return ctx.ui.cancelButton('Close');
    return (
      (busy ? ctx.ui.button({ label: 'Cancel', disabled: true }) : ctx.ui.cancelButton()) +
      ctx.ui.submit(busy ? 'Working…' : label, { variant, loading: busy, disabled: busy })
    );
  };

  const stateText = {
    default: 'Ready',
    'limited-actor': 'Actor holds fewer permissions: those checkboxes are disabled with the reason',
    validation: 'Name error and error summary',
    'duplicate-name': 'DUPLICATE_ROLE_NAME on the name field (case-insensitive)',
    'privilege-escalation': 'PRIVILEGE_ESCALATION_DENIED',
    protected: 'PROTECTED_ROLE: read-only, only Close',
    'role-in-use': 'ROLE_IN_USE: reason shown, only Close',
    concurrent: 'CONCURRENT_MODIFICATION; may resubmit',
    submitting: 'Controls disabled; the dialog cannot be dismissed',
    'outcome-unknown': 'TRANSACTION_OUTCOME_UNKNOWN; verify first',
  };
  const notes = (states) => Object.fromEntries(states.map((s) => [s, stateText[s]]));

  const roleForm = (ctx, role) => {
    const { ui } = ctx;
    let state = ctx.state;
    if (role && state === 'default') {
      if (role.isSystemRole) state = 'protected';
      else if (!within(ctx, role)) state = 'privilege-escalation';
    }
    const invalid = state === 'validation';
    const duplicate = state === 'duplicate-name';
    const locked = state === 'protected' || (Boolean(role) && state === 'privilege-escalation');
    const name = invalid ? 'A' : duplicate ? 'bank teller' : role ? role.name : '';
    const selected = role
      ? role.permissionKeys
      : state === 'default'
        ? []
        : ['customers.view', 'accounts.view'];
    const body =
      ui.errorSummary() +
      problem(ctx, state) +
      ui.formGrid(
        ui.field({
          name: 'name',
          label: 'Role name',
          wide: true,
          required: true,
          min: 2,
          max: 60,
          readonly: locked,
          value: name,
          hint: '2 to 60 characters. Names are unique, ignoring case.',
          error: duplicate
            ? 'A role with this name already exists.'
            : invalid
              ? 'Role name needs at least 2 characters.'
              : '',
        }) +
          ui.field({
            name: 'description',
            label: 'Description',
            type: 'textarea',
            optional: true,
            max: 250,
            readonly: locked,
            wide: true,
            value: role ? role.description : '',
            hint: 'At most 250 characters.',
          }),
      ) +
      (state === 'limited-actor'
        ? ui.alert({
            title: 'Some permissions are unavailable',
            text: 'You can grant only the permissions your own role holds.',
          })
        : '') +
      (role && role.assignedEmployeeCount && !locked
        ? ui.alert({
            tone: 'warning',
            text: `${holders(role.assignedEmployeeCount)} Permission changes apply from the next request.`,
          })
        : '') +
      `<h3>Permissions</h3>${permissionFields(ctx, selected, locked)}`;
    return {
      size: 'lg',
      title: role ? 'Edit role' : 'Create role',
      body,
      footer: footer(ctx, state, role ? 'Save changes' : 'Create role'),
      busy: state === 'submitting',
      form: { success: 'ROL-01', toast: role ? 'Role updated' : 'Role created' },
    };
  };

  const dialogBase = {
    area: 'Roles',
    kind: 'dialog',
    parent: 'ROL-01',
    nav: 'ROL-01',
    route: 'dialog on /roles',
  };
  const largeLayout = {
    desktop:
      '800px dialog; permission groups in two columns; body scrolls between fixed header and footer.',
    tablet: '800px or viewport width, whichever is smaller.',
    mobile: 'Full-screen dialog, one column, footer always reachable.',
    wide: 'Same 800px width, centred.',
  };
  const formSpec = (o) =>
    Object.assign(
      {
        anatomy: [
          'Title',
          'Error summary and server error',
          'Name and description',
          'Permissions grouped by module with counts',
          'Cancel and submit',
        ],
        hierarchy: 'Name, then permissions by module.',
        layout: largeLayout,
        components: ['Dialog', 'TextField', 'TextArea', 'PermissionGroup', 'Checkbox', 'Alert'],
        data: [
          'Request: name, description, permissionKeys',
          'Permission: key, name, module, description',
        ],
        validation: [
          'Name: required, 2 to 60, unique ignoring case (server).',
          'Description: optional, at most 250.',
          'permissionKeys: unique catalog keys.',
        ],
        interaction: [
          'Module counts update as boxes change.',
          'Closing a changed form asks for confirmation.',
          'Permissions the actor lacks are disabled with a reason.',
        ],
        success: 'Toast, dialog closes, role list refreshes.',
        a11y: [
          'Each module is a fieldset with a legend.',
          'Each checkbox is described by its permission description and, when disabled, the reason.',
        ],
      },
      o,
    );
  const formWire = (title, action) => ({
    desktop: [
      [
        'dialog',
        'lg',
        title,
        [
          ['form', ['Role name', 'Description'], []],
          [
            'columns',
            [['panel', 'Customers', ['Checkbox', 'Checkbox']]],
            [['panel', 'Accounts', ['Checkbox', 'Checkbox']]],
          ],
        ],
        ['Cancel', action],
      ],
    ],
    mobile: [
      [
        'dialog',
        'lg',
        title,
        [
          ['form', ['Role name', 'Description'], []],
          ['panel', 'Permissions by module', ['Checkbox', 'Checkbox']],
        ],
        ['Cancel', action],
      ],
    ],
  });

  const createStates = [
    'default',
    'limited-actor',
    'validation',
    'duplicate-name',
    'privilege-escalation',
    'concurrent',
    'submitting',
    'outcome-unknown',
  ];
  BM.screen(
    Object.assign({}, dialogBase, {
      id: 'ROL-D1',
      name: 'Create role',
      permissions: ['roles.create'],
      states: createStates,
      stateNotes: notes(createStates),
      dialog: (ctx) => roleForm(ctx, null),
      onInput: countSelected,
      spec: formSpec({
        purpose: 'Create a custom role from permissions the actor holds.',
        entry: 'Create role on the role list or matrix.',
        actions: ['Create role — roles.create — creates the role'],
        rules: ['BR-RBAC-03', 'BR-RBAC-09'],
        api: ['API-35', 'API-37'],
        acceptance: [
          'The dialog is 800px on desktop.',
          'Unheld permissions cannot be selected.',
          'DUPLICATE_ROLE_NAME is shown on the name field.',
          'isSystemRole is never sent.',
        ],
      }),
      wire: formWire('Create role', 'Create role'),
    }),
  );

  const updateStates = [
    'default',
    'limited-actor',
    'validation',
    'duplicate-name',
    'privilege-escalation',
    'protected',
    'concurrent',
    'submitting',
    'outcome-unknown',
  ];
  BM.screen(
    Object.assign({}, dialogBase, {
      id: 'ROL-D2',
      name: 'Edit role',
      permissions: ['roles.update'],
      states: updateStates,
      stateNotes: notes(updateStates),
      dialog: (ctx) =>
        roleForm(ctx, ctx.state === 'protected' ? find(ctx, 'admin') : pick(ctx, 'support')),
      onInput: countSelected,
      spec: formSpec({
        purpose: 'Change a role name, description, or permissions within the actor authority.',
        entry: 'Row menu or role details.',
        actions: ['Save changes — roles.update and allowedActions.update — updates the role'],
        rules: ['BR-RBAC-02', 'BR-RBAC-03', 'BR-RBAC-04', 'BR-RBAC-05', 'BR-RBAC-09', 'BR-CON-07'],
        api: ['API-35', 'API-36', 'API-38'],
        acceptance: [
          'The protected role cannot be saved.',
          'A role holding a permission the actor lacks cannot be edited.',
          'The number of affected employees is shown.',
        ],
      }),
      wire: formWire('Edit role', 'Save changes'),
    }),
  );

  const deleteStates = [
    'default',
    'role-in-use',
    'protected',
    'privilege-escalation',
    'concurrent',
    'submitting',
    'outcome-unknown',
  ];
  BM.screen(
    Object.assign({}, dialogBase, {
      id: 'ROL-D3',
      name: 'Delete role',
      permissions: ['roles.delete'],
      states: deleteStates,
      stateNotes: Object.assign(notes(deleteStates), {
        default: 'Unassigned role: destructive confirmation',
        'privilege-escalation': 'PRIVILEGE_ESCALATION_DENIED',
      }),
      dialog(ctx) {
        const { ui } = ctx;
        const forced = { 'role-in-use': 'teller', protected: 'admin' }[ctx.state];
        const role = forced ? find(ctx, forced) : pick(ctx, 'greeter');
        let state = ctx.state;
        if (state === 'default') {
          if (role.isSystemRole) state = 'protected';
          else if (role.assignedEmployeeCount) state = 'role-in-use';
          else if (!within(ctx, role)) state = 'privilege-escalation';
        }
        return {
          size: 'sm',
          alert: true,
          title: 'Delete role?',
          description: 'A deleted role cannot be restored.',
          body:
            ui.subject(
              role.name,
              esc(
                `${role.permissionKeys.length} ${role.permissionKeys.length === 1 ? 'permission' : 'permissions'} · ${employeesText(role.assignedEmployeeCount)}`,
              ),
              protectedBadge(ctx, role),
            ) + problem(ctx, state),
          footer: footer(ctx, state, 'Delete role', 'destructive'),
          busy: state === 'submitting',
          form: { success: 'ROL-01', toast: 'Role deleted' },
        };
      },
      spec: {
        purpose: 'Confirm deletion of an unassigned, unprotected role.',
        entry: 'Row menu or role details.',
        anatomy: ['Title and warning', 'Role summary', 'Server error', 'Cancel and Delete role'],
        hierarchy: 'Which role, then the irreversible action.',
        layout: {
          desktop: 'Small centred dialog.',
          tablet: 'Small centred dialog.',
          mobile: 'Bottom sheet.',
          wide: 'Same small dialog.',
        },
        components: ['ConfirmDialog', 'SubjectSummary', 'Alert'],
        data: ['Role: name, permissionKeys count, assignedEmployeeCount, isSystemRole'],
        actions: ['Delete role — roles.delete and allowedActions.delete — deletes the role'],
        validation: [],
        interaction: ['ROLE_IN_USE removes the destructive action and offers a reload.'],
        success: 'Toast and return to the role list.',
        a11y: ['Uses the alertdialog role.', 'Errors are announced.'],
        rules: ['BR-RBAC-04', 'BR-RBAC-05', 'BR-RBAC-09', 'BR-CON-05'],
        api: ['API-39'],
        acceptance: ['ROLE_IN_USE and PROTECTED_ROLE are explained and nothing is deleted.'],
      },
      wire: {
        desktop: [
          [
            'dialog',
            'sm',
            'Delete role?',
            [['panel', 'Role', ['Permissions', 'Employees']]],
            ['Cancel', 'Delete role'],
          ],
        ],
        mobile: [
          [
            'dialog',
            'sm',
            'Delete role?',
            [['panel', 'Role', ['Permissions', 'Employees']]],
            ['Cancel', 'Delete role'],
          ],
        ],
      },
    }),
  );
})();
