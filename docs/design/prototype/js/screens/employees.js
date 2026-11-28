/* Employees: list, activation status, and the employee dialogs (EMP-01, EMP-02, EMP-D0..D5). */
/* global window */
(function () {
  const BM = window.BM;
  const esc = BM.esc;

  const roleOf = (ctx, employee) => ctx.data.sessionRoles[employee.roleKey];
  const actorRole = (ctx) => ctx.data.sessionRoles[ctx.roleKey];
  const within = (ctx, role) => role.permissions.every((key) => ctx.can(key));
  const withinProtected = (ctx, role) => !role.isSystemRole || Boolean(actorRole(ctx).isSystemRole);

  /* Mirrors Employee.allowedActions (BR-EMP-03/04). The server is authoritative. */
  const allowedActions = (ctx, employee) => {
    const role = roleOf(ctx, employee);
    const authority = within(ctx, role) && withinProtected(ctx, role);
    const self = employee.id === ctx.user.id;
    return {
      update: authority && ctx.can('employees.update'),
      changeStatus: authority && !self && ctx.can('employees.manageStatus'),
      assignRole: authority && !self && ctx.can('employees.assignRole'),
    };
  };
  const assignableRoles = (ctx) =>
    ctx.data.roles.filter((role) => {
      const full = ctx.data.sessionRoles[role.key];
      return within(ctx, full) && withinProtected(ctx, full);
    });

  const byId = (ctx, id) => ctx.data.employees.find((e) => e.id === id);
  const pick = (ctx, predicate) =>
    byId(ctx, ctx.params.id) || ctx.data.employees.find(predicate) || ctx.data.employees[0];
  const otherAdmin = (ctx) =>
    ctx.data.employees.find((e) => e.roleKey === 'admin' && e.id !== ctx.user.id);
  const subject = (ctx, e) =>
    ctx.ui.subject(
      BM.fullName(e),
      `${ctx.ui.mono(e.employeeNumber)} · ${esc(e.role.name)}`,
      ctx.ui.employeeStatus(e),
    );

  /* Error and progress states shared by the employee dialogs. */
  const problems = {
    'privilege-escalation': [
      'danger',
      'This change is beyond your authority',
      'The employee, or the role involved, holds permissions that your role does not. Ask someone with that authority. (PRIVILEGE_ESCALATION_DENIED)',
    ],
    self: [
      'danger',
      'You cannot do this to your own account',
      'Your own role and status can only be changed by another authorized employee. (SELF_OPERATION_FORBIDDEN)',
    ],
    'last-administrator': [
      'danger',
      'At least one active administrator must remain',
      'This change would leave no activated, active System Administrator. Give another activated employee that role first. (LAST_ADMINISTRATOR)',
    ],
    'invalid-transition': [
      'danger',
      'The status has already changed',
      'This employee is no longer in the state this action starts from. Reload the record. (INVALID_STATUS_TRANSITION)',
    ],
    'role-not-found': [
      'danger',
      'That role no longer exists',
      'It may have been deleted while this dialog was open. Reload the role list and choose again. (ROLE_NOT_FOUND)',
    ],
    concurrent: [
      'warning',
      'Another change happened at the same time',
      'Nothing was saved. Check the current record, then try again. (CONCURRENT_MODIFICATION)',
    ],
    'outcome-unknown': [
      'warning',
      'We could not confirm whether the change was saved',
      'Do not repeat it yet. Reload the record and verify first. (TRANSACTION_OUTCOME_UNKNOWN)',
    ],
  };
  const blocking = [
    'privilege-escalation',
    'self',
    'last-administrator',
    'invalid-transition',
    'outcome-unknown',
  ];
  const problem = (ctx, state) => {
    if (!problems[state]) return '';
    const [tone, title, text] = problems[state];
    const reload = ['role-not-found', 'invalid-transition', 'outcome-unknown'].includes(state);
    return ctx.ui.alert({
      tone,
      title,
      text,
      live: true,
      actions: reload
        ? [
            ctx.ui.button({
              label: 'Reload and verify',
              icon: 'refresh-cw',
              size: 'sm',
              attrs: { 'data-retry': true },
            }),
          ]
        : undefined,
    });
  };
  const footer = (ctx, o) => {
    const busy = ctx.state === 'submitting';
    if (blocking.includes(ctx.state)) return ctx.ui.cancelButton('Close');
    return (
      (busy ? ctx.ui.button({ label: 'Cancel', disabled: true }) : ctx.ui.cancelButton()) +
      ctx.ui.submit(busy ? 'Working…' : o.label, {
        variant: o.variant,
        loading: busy,
        disabled: busy || o.disabled,
      })
    );
  };

  const errorNotes = {
    'privilege-escalation': 'PRIVILEGE_ESCALATION_DENIED; only Close is offered',
    self: 'SELF_OPERATION_FORBIDDEN on the own record; only Close is offered',
    'last-administrator': 'LAST_ADMINISTRATOR; only Close is offered',
    'invalid-transition': 'INVALID_STATUS_TRANSITION with a reload action',
    'role-not-found': 'ROLE_NOT_FOUND with a reload action',
    concurrent: 'CONCURRENT_MODIFICATION; the form stays and may be resubmitted',
    submitting: 'Controls disabled, Escape and overlay click ignored',
    'outcome-unknown': 'TRANSACTION_OUTCOME_UNKNOWN; verify before any resubmission',
  };
  const notes = (states, extra = {}) =>
    Object.fromEntries(states.map((s) => [s, extra[s] || errorNotes[s] || 'Form ready']));

  const dialogLayout = (size) => ({
    desktop: `Centred ${size} dialog over the employee list; footer actions at the end.`,
    tablet: 'Same dialog, limited to the viewport height with a scrolling body.',
    mobile: 'Bottom sheet with a scrolling body and a reachable footer.',
    wide: 'Same fixed dialog width, centred.',
  });
  const dialogA11y = [
    'Dialog is labelled by its title, traps focus, and returns focus to the trigger.',
    'Server errors are announced through role="alert" or role="status".',
  ];
  const dialogWire = (size, title, blocks, actions) => ({
    desktop: [['dialog', size, title, blocks, actions]],
    mobile: [['dialog', size, title, blocks, actions]],
  });
  const dialogBase = {
    area: 'Employees',
    kind: 'dialog',
    parent: 'EMP-01',
    nav: 'EMP-01',
    route: 'dialog on /employees',
  };

  /* ---------- EMP-01 ---------- */
  BM.screen({
    id: 'EMP-01',
    name: 'Employee list',
    area: 'Employees',
    route: '/employees',
    nav: 'EMP-01',
    breadcrumbs: [['Employees', 'EMP-01']],
    permissions: ['employees.view'],
    width: 'wide',
    states: ['default', 'loading', 'updating', 'no-results', 'error'],
    stateNotes: {
      default: 'First page, newest first; actions follow allowedActions per row',
      loading: 'Skeleton rows',
      updating: 'Previous rows stay visible and are marked as updating',
      'no-results': 'Search or filters match nothing; offers to clear them',
      error:
        'Error state with retry and request ID. A no-data state cannot occur: the viewer is an employee',
    },
    render(ctx) {
      const { ui, data } = ctx;
      const canAdd = ctx.can('employees.create', 'employees.assignRole');
      const filtered = ['updating', 'no-results'].includes(ctx.state);
      const roleFilter = ctx.can('roles.view');
      const header = ui.pageHeader({
        title: 'Employees',
        subtitle: 'Staff accounts, their role, and their sign-in status.',
        actions: [
          canAdd &&
            ui.button({
              label: 'Add employee',
              icon: 'user-plus',
              variant: 'primary',
              go: 'EMP-D1',
            }),
        ],
      });
      const filters = ui.filterBar({
        search: {
          label: 'Search by employee number, name, or email',
          placeholder: 'Number, name, or email',
          value: ctx.state === 'no-results' ? 'zz-no-match' : '',
        },
        filters: [
          {
            name: 'status',
            label: 'Status',
            value: filtered ? 'inactive' : '',
            options: [
              ['', 'All statuses'],
              ['active', 'Active (incl. awaiting activation)'],
              ['inactive', 'Inactive'],
            ],
          },
          roleFilter && {
            name: 'roleId',
            label: 'Role',
            value: ctx.params.roleId || '',
            options: [['', 'All roles'], ...data.roles.map((r) => [r.id, r.name])],
          },
        ].filter(Boolean),
        chips: filtered ? ['Status: Inactive'] : [],
        updating: ctx.state === 'updating',
      });
      const listState = ui.listState(ctx.state, { noun: 'Employees' });
      if (listState) return `<div class="stack">${header}${filters}${listState}</div>`;
      const rows = data.employees
        .filter((e) => !ctx.params.roleId || e.role.id === ctx.params.roleId)
        .sort((a, b) => (a.createdAt < b.createdAt ? 1 : -1));
      const table = ui.table({
        caption: 'Employees',
        columns: [
          { label: 'Name', sort: 'lastName', render: (e) => esc(BM.fullName(e)) },
          { label: 'Number', sort: 'employeeNumber', render: (e) => ui.mono(e.employeeNumber) },
          {
            label: 'Email',
            priority: 2,
            render: (e) =>
              `<span class="clip wide-value" title="${esc(e.email)}">${esc(e.email)}</span>`,
          },
          { label: 'Role', render: (e) => esc(e.role.name) },
          { label: 'Status', render: (e) => ui.employeeStatus(e) },
          {
            label: 'Created',
            sort: 'createdAt',
            sortDir: 'desc',
            render: (e) => `<span class="nowrap">${esc(BM.formatDate(e.createdAt))}</span>`,
          },
        ],
        rows,
        rowGo: (e) => ({ go: 'EMP-D0', params: { id: e.id }, label: `View ${BM.fullName(e)}` }),
        actions: (e) => {
          const allowed = allowedActions(ctx, e);
          const params = { id: e.id };
          return [
            { label: 'View details', icon: 'eye', go: 'EMP-D0', params },
            allowed.update && { label: 'Edit', icon: 'pencil', go: 'EMP-D2', params },
            allowed.assignRole && {
              label: 'Change role',
              icon: 'shield-check',
              go: 'EMP-D3',
              params,
            },
            allowed.changeStatus &&
              (e.status === 'active'
                ? { label: 'Deactivate', icon: 'user-x', go: 'EMP-D4', params, danger: true }
                : { label: 'Activate', icon: 'user-check', go: 'EMP-D5', params }),
          ];
        },
      });
      return `<div class="stack">${header}${filters}${table}${ui.pagination({ page: 1, pageSize: 20, total: rows.length })}</div>`;
    },
    spec: {
      purpose:
        'Find employees and start the administrative actions the actor is allowed to perform.',
      entry: 'Sidebar item Employees; assigned-employees link on a role.',
      anatomy: [
        'Page header with Add employee',
        'Search and filters',
        'Employee table or record list',
        'Pagination',
      ],
      hierarchy: 'Name first, then role and status, then identifiers and dates.',
      layout: {
        desktop: 'Full-width table; email hides on narrower containers.',
        tablet: 'Fewer columns with the collapsible sidebar.',
        mobile: 'Filters behind a disclosure; each employee is a record card with all fields.',
        wide: 'Wide page limit; every column has room.',
      },
      components: [
        'PageHeader',
        'FilterBar',
        'DataTable',
        'StatusBadge',
        'RowActionsMenu',
        'Pagination',
      ],
      data: [
        'Employee: id, employeeNumber, firstName, lastName, email, role.name, status, activationPending, createdAt, allowedActions',
      ],
      actions: [
        'Add employee — employees.create and employees.assignRole — opens EMP-D1',
        'View details — employees.view — opens EMP-D0',
        'Edit — allowedActions.update — opens EMP-D2',
        'Change role — allowedActions.assignRole — opens EMP-D3',
        'Deactivate or Activate — allowedActions.changeStatus — opens EMP-D4 or EMP-D5',
      ],
      validation: ['Search is limited to 100 characters.'],
      interaction: [
        'Search is debounced; search, filters, sort, and page live in the URL; a filter change returns to page 1.',
        'Default sort is createdAt descending; sortable fields are createdAt, lastName, employeeNumber.',
        'The role filter exists only with roles.view; its options come from the role list.',
        'The status filter offers active and inactive only; awaiting activation is a badge, not a filter value.',
      ],
      success: 'The employee is found and only permitted actions are offered.',
      a11y: [
        'Status is icon plus text.',
        'Row links and row menus have names that identify the action.',
        'Sort buttons expose aria-sort.',
      ],
      rules: ['BR-EMP-01', 'BR-EMP-03', 'BR-EMP-04', 'BR-RBAC-10'],
      api: ['API-28', 'API-34'],
      acceptance: [
        'Add employee is absent unless both permissions are held.',
        'The role filter is absent without roles.view.',
        'A Bank Manager sees no actions on a System Administrator.',
        'The own row never offers role or status actions.',
        'Page size defaults to 20.',
      ],
    },
    wire: {
      desktop: [
        ['header', 'Employees', ['Add employee']],
        ['filters', ['Search', 'Status', 'Role']],
        ['table', ['Name', 'Number', 'Email', 'Role', 'Status', 'Created'], 8],
        ['text', 'Pagination'],
      ],
      mobile: [
        ['header', 'Employees', ['Add employee']],
        ['filters', ['Search', 'Filters']],
        ['cards', 4],
      ],
    },
  });

  /* ---------- EMP-02 ---------- */
  BM.screen({
    id: 'EMP-02',
    name: 'Activation status',
    area: 'Employees',
    kind: 'state',
    route: '/employees (shown after adding an employee)',
    nav: 'EMP-01',
    breadcrumbs: [['Employees', 'EMP-01'], ['Activation status']],
    permissions: ['employees.view'],
    width: 'form',
    states: ['default', 'activated', 'inactive'],
    stateNotes: {
      default: 'Awaiting activation: the employee has not yet set a password',
      activated: 'Activation is complete and the employee can sign in',
      inactive: 'Deactivated before activation: pending links were cleared',
    },
    render(ctx) {
      const { ui, data } = ctx;
      const found =
        byId(ctx, ctx.params.id) ||
        data.employees.find((e) => e.activationPending) ||
        data.employees[0];
      const activated = ctx.state === 'activated';
      const e = Object.assign({}, found, {
        activationPending: !activated,
        status: ctx.state === 'inactive' ? 'inactive' : 'active',
      });
      const message = {
        default: {
          tone: 'info',
          title: 'Waiting for the employee to activate the account',
          text: 'An activation link was issued for the sign-in email. Delivery is not confirmed here. The link expires; the employee sets their own password and nobody else sees it.',
          bodyHtml:
            '<p>If the link has expired or did not arrive, the employee requests a new one with “Forgot password” on the sign-in page. A new link is not issued within 5 minutes of the previous one.</p>',
        },
        activated: {
          tone: 'success',
          title: 'Account activated',
          text: 'The employee has set a password and can sign in.',
        },
        inactive: {
          tone: 'warning',
          title: 'Deactivated before activation',
          text: 'This employee cannot sign in and pending links no longer work. After reactivation, the employee requests a new link with “Forgot password”.',
        },
      }[ctx.state] || { tone: 'info', title: 'Activation status', text: '' };
      return `<div class="stack">${ui.pageHeader({ title: 'Activation status', back: { label: 'Employees', go: 'EMP-01' } })}${ui.card(
        {
          body:
            subject(ctx, e) +
            ui.steps(
              ['Employee added', 'Password set by employee', 'Can sign in'],
              activated ? 3 : 1,
            ) +
            ui.alert(message) +
            ui.details([
              ['Sign-in email', ui.text(e.email)],
              ['Role', ui.text(e.role.name)],
              ['Added', ui.text(BM.formatDateTime(e.createdAt))],
            ]),
        },
      )}<div class="form-actions">${ui.button({ label: 'Back to employees', go: 'EMP-01' })}${ui.button({ label: 'View employee', variant: 'primary', go: 'EMP-D0', params: { id: e.id } })}</div></div>`;
    },
    spec: {
      purpose: 'Explain whether a new employee can sign in yet and what has to happen next.',
      entry: 'Successful submission of Add employee.',
      anatomy: [
        'Page header with back link',
        'Employee summary',
        'Progress steps',
        'Explanation',
        'Details',
        'Navigation actions',
      ],
      hierarchy: 'Status explanation first, then identity details.',
      layout: {
        desktop: 'Single narrow column.',
        tablet: 'Single column.',
        mobile: 'Single column; actions wrap.',
        wide: 'Same narrow column.',
      },
      components: ['PageHeader', 'Card', 'Steps', 'Alert', 'DescriptionList'],
      data: [
        'Employee: firstName, lastName, employeeNumber, email, role.name, status, activationPending, createdAt',
      ],
      actions: [
        'View employee — employees.view — opens EMP-D0',
        'Back to employees — employees.view — opens EMP-01',
      ],
      validation: [],
      interaction: [
        'No resend control exists: links are reissued only through the forgot-password flow (OI-02).',
        'The screen never claims delivery or expiry, which the Employee DTO does not report.',
      ],
      success:
        'The administrator knows the employee must set a password and how to recover an expired link.',
      a11y: ['The current step is marked with aria-current.'],
      rules: ['BR-EMP-02', 'BR-EMP-06', 'BR-AUTH-07', 'BR-AUTH-08'],
      api: ['API-29', 'API-30'],
      acceptance: [
        'No password or token is shown.',
        'The state follows status and activationPending.',
        'No resend action is present.',
      ],
    },
    wire: {
      desktop: [
        ['header', 'Activation status', []],
        ['steps', ['Added', 'Password set', 'Can sign in']],
        ['alert', 'Waiting for activation'],
        ['panel', 'Employee', ['Sign-in email', 'Role', 'Added']],
      ],
      mobile: [
        ['header', 'Activation status', []],
        ['steps', ['Added', 'Password set', 'Can sign in']],
        ['alert', 'Waiting for activation'],
        ['panel', 'Employee', ['Sign-in email', 'Role', 'Added']],
      ],
    },
  });

  /* ---------- EMP-D0 ---------- */
  BM.screen(
    Object.assign({}, dialogBase, {
      id: 'EMP-D0',
      name: 'Employee details',
      permissions: ['employees.view'],
      states: ['default', 'own-record', 'no-authority', 'loading', 'not-found', 'error'],
      stateNotes: {
        default: 'Details with the actions allowed for this target',
        'own-record': 'Own record: no role or status actions, link to My profile',
        'no-authority': 'Target outside the actor authority: read-only with the reason',
        loading: 'Skeleton rows',
        'not-found': 'EMPLOYEE_NOT_FOUND',
        error: 'Error state with retry and request ID',
      },
      dialog(ctx) {
        const { ui } = ctx;
        const title = 'Employee details';
        const close = ui.cancelButton('Close');
        if (ctx.state === 'loading')
          return { title, body: ui.skeleton('detail', 6), footer: close };
        if (ctx.state === 'error')
          return { title, body: ui.errorState({ headingLevel: 3 }), footer: close };
        if (ctx.state === 'not-found')
          return {
            title,
            body: ui.emptyState({
              icon: 'search-x',
              headingLevel: 3,
              title: 'Employee not found',
              text: 'The record does not exist. Return to the list and choose again.',
            }),
            footer: close,
          };
        let e = pick(ctx, (x) => x.id !== ctx.user.id && allowedActions(ctx, x).update);
        if (ctx.state === 'own-record') e = ctx.user;
        if (ctx.state === 'no-authority') e = otherAdmin(ctx);
        const self = e.id === ctx.user.id;
        const allowed =
          ctx.state === 'no-authority'
            ? { update: false, assignRole: false, changeStatus: false }
            : allowedActions(ctx, e);
        const params = { id: e.id };
        const buttons = [
          allowed.changeStatus &&
            (e.status === 'active'
              ? ui.button({ label: 'Deactivate', icon: 'user-x', go: 'EMP-D4', params })
              : ui.button({ label: 'Activate', icon: 'user-check', go: 'EMP-D5', params })),
          allowed.assignRole &&
            ui.button({ label: 'Change role', icon: 'shield-check', go: 'EMP-D3', params }),
          allowed.update &&
            ui.button({ label: 'Edit', icon: 'pencil', variant: 'primary', go: 'EMP-D2', params }),
        ].filter(Boolean);
        let note = '';
        if (self)
          note = ui.alert({
            title: 'This is your account',
            text: 'Your own role and status cannot be changed here. Your name and phone can also be edited in My profile.',
            actions: [ui.button({ label: 'Open My profile', size: 'sm', go: 'PRF-01' })],
          });
        else if (!allowed.update && !allowed.assignRole && !allowed.changeStatus)
          note = ui.alert({
            title: 'Read-only for your role',
            text: 'You have no administrative actions for this employee. Their role may hold permissions that yours does not.',
          });
        return {
          size: 'md',
          title,
          body:
            subject(ctx, e) +
            note +
            ui.details([
              ['First name', ui.text(e.firstName)],
              ['Last name', ui.text(e.lastName)],
              ['Sign-in email', ui.text(e.email)],
              ['Phone', ui.text(e.phone)],
              ['Role', ui.text(e.role.name)],
              ['Last sign-in', ui.text(e.lastLoginAt ? BM.formatDateTime(e.lastLoginAt) : 'Never')],
              ['Created', ui.text(BM.formatDateTime(e.createdAt))],
              ['Last updated', ui.text(BM.formatDateTime(e.updatedAt))],
            ]) +
            (e.activationPending
              ? `<p>${ui.link({ label: 'View activation status', go: 'EMP-02', params })}</p>`
              : ''),
          footer: close + buttons.join(''),
        };
      },
      spec: {
        purpose: 'Show one employee and the actions the actor may take on them.',
        entry: 'Row in the employee list.',
        anatomy: ['Title', 'Employee summary and status', 'Authority note', 'Details', 'Actions'],
        hierarchy: 'Identity and status, then details, then actions.',
        layout: dialogLayout('600px'),
        components: ['Dialog', 'SubjectSummary', 'DescriptionList', 'Alert'],
        data: ['Employee: all DTO fields including allowedActions'],
        actions: [
          'Edit — allowedActions.update — EMP-D2',
          'Change role — allowedActions.assignRole — EMP-D3',
          'Deactivate or Activate — allowedActions.changeStatus — EMP-D4 or EMP-D5',
        ],
        validation: [],
        interaction: [
          'Escape closes; no unsaved data exists.',
          'Actions replace this dialog with the chosen one.',
        ],
        success: 'Not applicable: read-only.',
        a11y: dialogA11y,
        rules: ['BR-EMP-03', 'BR-EMP-04', 'BR-EMP-05'],
        api: ['API-29'],
        acceptance: [
          'Only actions listed in allowedActions appear.',
          'The email is displayed and never editable.',
          'No password, token, or session data is shown.',
        ],
      },
      wire: dialogWire(
        'md',
        'Employee details',
        [['panel', 'Employee', ['Name', 'Email', 'Phone', 'Role', 'Status', 'Last sign-in']]],
        ['Close', 'Edit'],
      ),
    }),
  );

  /* ---------- EMP-D1 add ---------- */
  const addStates = [
    'default',
    'validation',
    'duplicate-email',
    'privilege-escalation',
    'role-not-found',
    'roles-loading',
    'roles-error',
    'concurrent',
    'submitting',
    'outcome-unknown',
  ];
  BM.screen(
    Object.assign({}, dialogBase, {
      id: 'EMP-D1',
      name: 'Add employee',
      permissions: ['employees.create', 'employees.assignRole'],
      states: addStates,
      stateNotes: notes(addStates, {
        default: 'Empty form with assignable roles only',
        validation: 'Error summary and linked field errors',
        'duplicate-email': 'DUPLICATE_EMAIL on the email field',
        'privilege-escalation': 'The chosen role exceeds the actor authority; choose another role',
        'roles-loading': 'Role field disabled while assignable roles load',
        'roles-error': 'Roles failed to load; submit disabled, retry offered',
      }),
      dialog(ctx) {
        const { ui } = ctx;
        const s = ctx.state;
        const invalid = s === 'validation';
        const duplicate = s === 'duplicate-email';
        const filled = [
          'duplicate-email',
          'privilege-escalation',
          'concurrent',
          'submitting',
          'outcome-unknown',
          'role-not-found',
        ].includes(s);
        const roles = assignableRoles(ctx);
        const noRoles = s === 'roles-loading' || s === 'roles-error';
        const sample = (value) => (filled ? value : '');
        let alert = problem(ctx, s);
        if (s === 'privilege-escalation')
          alert = ui.alert({
            tone: 'danger',
            live: true,
            title: 'You cannot assign this role',
            text: 'It holds permissions that your role does not, or it is protected. Choose another role. (PRIVILEGE_ESCALATION_DENIED)',
          });
        if (s === 'roles-error')
          alert = ui.alert({
            tone: 'danger',
            live: true,
            title: 'Roles could not be loaded',
            text: 'An employee cannot be added without a role.',
            actions: [
              ui.button({
                label: 'Try again',
                size: 'sm',
                icon: 'refresh-cw',
                attrs: { 'data-retry': true },
              }),
            ],
          });
        const body =
          ui.errorSummary() +
          alert +
          ui.formGrid(
            ui.field({
              name: 'firstName',
              label: 'First name',
              required: true,
              max: 50,
              value: sample('Dina'),
              error: invalid ? 'First name is required.' : '',
            }) +
              ui.field({
                name: 'lastName',
                label: 'Last name',
                required: true,
                max: 50,
                value: sample('Sample'),
              }) +
              ui.field({
                name: 'email',
                label: 'Sign-in email',
                type: 'email',
                validate: 'email',
                required: true,
                max: 254,
                wide: true,
                value: sample('dina.sample@bank.example'),
                hint: 'Used to sign in and recover the password. It cannot be changed later.',
                error: duplicate
                  ? 'Another employee already uses this email.'
                  : invalid
                    ? 'Enter an email address, such as name@example.com.'
                    : '',
              }) +
              ui.field({
                name: 'phone',
                label: 'Phone',
                type: 'tel',
                validate: 'phone',
                required: true,
                value: sample('+972520000999'),
                hint: '7 to 15 digits, with an optional leading +.',
              }) +
              ui.field({
                name: 'roleId',
                label: 'Role',
                type: 'select',
                required: true,
                disabled: noRoles,
                value: sample(roles[roles.length - 1]?.id),
                placeholder: s === 'roles-loading' ? 'Loading roles…' : 'Choose a role',
                options: noRoles ? [] : roles.map((r) => [r.id, r.name]),
                hint: 'Only roles you are allowed to assign are listed.',
              }),
          ) +
          ui.alert({
            text: 'An activation link is issued to the sign-in email, and the employee sets their own password. You do not create or see a password.',
          });
        return {
          size: 'md',
          title: 'Add employee',
          description: 'All fields are required.',
          body,
          footer: footer(ctx, { label: 'Add employee', disabled: noRoles }),
          busy: s === 'submitting',
          form: { success: 'EMP-02', toast: 'Employee added. Activation is pending.' },
        };
      },
      spec: {
        purpose: 'Create an employee with one assignable role and start activation.',
        entry: 'Add employee on the employee list.',
        anatomy: [
          'Title',
          'Error summary',
          'Identity fields',
          'Role',
          'Activation explanation',
          'Cancel and Add employee',
        ],
        hierarchy: 'Identity, then role, then what happens next.',
        layout: dialogLayout('600px'),
        components: ['Dialog', 'TextField', 'Select', 'ErrorSummary', 'Alert'],
        data: [
          'Request: firstName, lastName, email, phone, roleId',
          'Assignable roles: id, name, description',
        ],
        actions: [
          'Add employee — employees.create and employees.assignRole — creates and opens EMP-02',
        ],
        validation: [
          'First and last name: required, 1 to 50.',
          'Email: required, valid, at most 254, unique (server).',
          'Phone: required, optional + and 7 to 15 digits.',
          'Role: required, from the assignable list.',
        ],
        interaction: [
          'Focus starts on First name.',
          'Closing a changed form asks for confirmation.',
          'Submit is disabled while sending.',
        ],
        success: 'Activation status opens with a toast; the list is refreshed.',
        a11y: dialogA11y,
        rules: ['BR-EMP-01', 'BR-EMP-02', 'BR-EMP-05', 'BR-RBAC-03', 'BR-AUTH-07'],
        api: ['API-30', 'API-34'],
        acceptance: [
          'Not reachable without both permissions.',
          'No password or status field exists.',
          'DUPLICATE_EMAIL is shown on the email field.',
          'Role options come from the assignable mode only.',
        ],
      },
      wire: dialogWire(
        'md',
        'Add employee',
        [['form', ['First name', 'Last name', 'Sign-in email', 'Phone', 'Role'], []]],
        ['Cancel', 'Add employee'],
      ),
    }),
  );

  /* ---------- EMP-D2 edit ---------- */
  const editStates = [
    'default',
    'validation',
    'privilege-escalation',
    'concurrent',
    'submitting',
    'outcome-unknown',
  ];
  BM.screen(
    Object.assign({}, dialogBase, {
      id: 'EMP-D2',
      name: 'Edit employee',
      permissions: ['employees.update'],
      states: editStates,
      stateNotes: notes(editStates, {
        default: 'Form prefilled; email read-only',
        validation: 'Linked field errors',
      }),
      dialog(ctx) {
        const { ui } = ctx;
        const e = pick(ctx, (x) => x.id !== ctx.user.id && allowedActions(ctx, x).update);
        const denied = !allowedActions(ctx, e).update;
        const view = denied ? Object.assign({}, ctx, { state: 'privilege-escalation' }) : ctx;
        const invalid = view.state === 'validation';
        const locked = view.state === 'privilege-escalation';
        const body =
          subject(ctx, e) +
          ui.errorSummary() +
          problem(view, view.state) +
          ui.formGrid(
            ui.field({
              name: 'firstName',
              label: 'First name',
              required: true,
              max: 50,
              value: invalid ? '' : e.firstName,
              readonly: locked,
              error: invalid ? 'First name is required.' : '',
            }) +
              ui.field({
                name: 'lastName',
                label: 'Last name',
                required: true,
                max: 50,
                value: e.lastName,
                readonly: locked,
              }) +
              ui.field({
                name: 'phone',
                label: 'Phone',
                type: 'tel',
                validate: 'phone',
                required: true,
                value: invalid ? '12' : e.phone,
                readonly: locked,
                hint: '7 to 15 digits, with an optional leading +.',
                error: invalid ? 'Use 7 to 15 digits, with an optional leading +.' : '',
              }) +
              ui.field({
                name: 'email',
                label: 'Sign-in email',
                type: 'email',
                value: e.email,
                readonly: true,
                wide: true,
                hint: 'The sign-in email cannot be changed.',
              }),
          );
        return {
          size: 'md',
          title: 'Edit employee',
          body,
          footer: footer(view, { label: 'Save changes' }),
          busy: view.state === 'submitting',
          form: { toast: 'Employee updated' },
        };
      },
      spec: {
        purpose: 'Change an employee name or phone within the actor authority.',
        entry: 'Row menu or employee details.',
        anatomy: [
          'Title',
          'Employee summary',
          'Name and phone fields',
          'Read-only email',
          'Cancel and Save changes',
        ],
        hierarchy: 'Who is being edited, then the editable fields.',
        layout: dialogLayout('600px'),
        components: ['Dialog', 'SubjectSummary', 'TextField', 'Alert'],
        data: ['Employee: firstName, lastName, phone, email (read-only)'],
        actions: ['Save changes — employees.update and allowedActions.update — updates and closes'],
        validation: [
          'First and last name: required, 1 to 50.',
          'Phone: required, optional + and 7 to 15 digits.',
          'Only changed fields are sent; at least one is required; email is never sent.',
        ],
        interaction: [
          'Unsaved changes are confirmed before closing.',
          'Outcome unknown requires reload and verification.',
        ],
        success: 'Toast, dialog closes, list refreshes.',
        a11y: dialogA11y.concat('The read-only email explains why it cannot change.'),
        rules: ['BR-EMP-03', 'BR-EMP-05', 'BR-CON-06'],
        api: ['API-29', 'API-31'],
        acceptance: [
          'The request body never contains email.',
          'PRIVILEGE_ESCALATION_DENIED leaves the record unchanged and reloads permissions.',
        ],
      },
      wire: dialogWire(
        'md',
        'Edit employee',
        [['form', ['First name', 'Last name', 'Phone', 'Sign-in email (read-only)'], []]],
        ['Cancel', 'Save changes'],
      ),
    }),
  );

  /* ---------- EMP-D3 assign role ---------- */
  const roleStates = [
    'default',
    'self',
    'privilege-escalation',
    'last-administrator',
    'role-not-found',
    'roles-error',
    'concurrent',
    'submitting',
    'outcome-unknown',
  ];
  BM.screen(
    Object.assign({}, dialogBase, {
      id: 'EMP-D3',
      name: 'Assign role',
      permissions: ['employees.assignRole'],
      states: roleStates,
      stateNotes: notes(roleStates, {
        default: 'Current role and the other assignable roles',
        'roles-error': 'Roles failed to load; submit disabled',
      }),
      dialog(ctx) {
        const { ui } = ctx;
        let e = pick(ctx, (x) => x.id !== ctx.user.id && allowedActions(ctx, x).assignRole);
        if (ctx.state === 'self') e = ctx.user;
        if (ctx.state === 'last-administrator') e = otherAdmin(ctx);
        /* A direct address may name a record the actor may not change (BR-EMP-03/04). */
        const denied = ctx.state === 'default' && !allowedActions(ctx, e).assignRole;
        const state = denied ? (e.id === ctx.user.id ? 'self' : 'privilege-escalation') : ctx.state;
        const view = Object.assign({}, ctx, { state });
        const rolesFailed = state === 'roles-error';
        const options = assignableRoles(ctx).filter((r) => r.id !== e.role.id);
        const alert = rolesFailed
          ? ui.alert({
              tone: 'danger',
              live: true,
              title: 'Roles could not be loaded',
              actions: [
                ui.button({
                  label: 'Try again',
                  size: 'sm',
                  icon: 'refresh-cw',
                  attrs: { 'data-retry': true },
                }),
              ],
            })
          : problem(view, state);
        const body =
          subject(ctx, e) +
          alert +
          (blocking.includes(state)
            ? ''
            : ui.field({
                name: 'roleId',
                label: 'New role',
                type: 'select',
                required: true,
                disabled: rolesFailed,
                placeholder: 'Choose a role',
                value: state === 'default' ? '' : options[0]?.id,
                options: rolesFailed ? [] : options.map((r) => [r.id, r.name]),
                hint: 'Only roles you are allowed to assign are listed. An employee has exactly one role.',
              }) +
              ui.alert({
                text: 'The new permissions apply from the employee’s next request. They are not signed out.',
              }));
        return {
          size: 'sm',
          title: 'Assign role',
          body,
          footer: footer(view, { label: 'Assign role', disabled: rolesFailed }),
          busy: state === 'submitting',
          form: { toast: 'Role assigned' },
        };
      },
      spec: {
        purpose: 'Replace the one role of another employee.',
        entry: 'Row menu or employee details.',
        anatomy: [
          'Title',
          'Employee with current role',
          'New role select',
          'Effect explanation',
          'Cancel and Assign role',
        ],
        hierarchy: 'Current role, then new role, then effect.',
        layout: dialogLayout('small'),
        components: ['Dialog', 'SubjectSummary', 'Select', 'Alert'],
        data: ['Employee: name, employeeNumber, role', 'Assignable roles: id, name'],
        actions: [
          'Assign role — employees.assignRole and allowedActions.assignRole — updates and closes',
        ],
        validation: ['A role other than the current one must be chosen.'],
        interaction: ['Blocking errors replace the form and leave only Close.'],
        success: 'Toast, dialog closes, list refreshes.',
        a11y: dialogA11y,
        rules: [
          'BR-EMP-03',
          'BR-EMP-04',
          'BR-RBAC-02',
          'BR-RBAC-03',
          'BR-RBAC-06',
          'BR-CON-05',
          'BR-CON-07',
        ],
        api: ['API-33', 'API-34'],
        acceptance: [
          'Never offered on the own record.',
          'LAST_ADMINISTRATOR, SELF_OPERATION_FORBIDDEN, PRIVILEGE_ESCALATION_DENIED, and ROLE_NOT_FOUND have distinct messages.',
        ],
      },
      wire: dialogWire(
        'sm',
        'Assign role',
        [
          ['panel', 'Employee', ['Current role']],
          ['form', ['New role'], []],
        ],
        ['Cancel', 'Assign role'],
      ),
    }),
  );

  /* ---------- EMP-D4 / D5 status ---------- */
  const deactivateStates = [
    'default',
    'self',
    'privilege-escalation',
    'last-administrator',
    'invalid-transition',
    'concurrent',
    'submitting',
    'outcome-unknown',
  ];
  BM.screen(
    Object.assign({}, dialogBase, {
      id: 'EMP-D4',
      name: 'Deactivate employee',
      permissions: ['employees.manageStatus'],
      states: deactivateStates,
      stateNotes: notes(deactivateStates, {
        default: 'Consequences and a destructive confirmation',
      }),
      dialog(ctx) {
        let e = pick(
          ctx,
          (x) =>
            x.id !== ctx.user.id && x.status === 'active' && allowedActions(ctx, x).changeStatus,
        );
        if (ctx.state === 'self') e = ctx.user;
        if (ctx.state === 'last-administrator') e = otherAdmin(ctx);
        const denied = ctx.state === 'default' && !allowedActions(ctx, e).changeStatus;
        const view = denied
          ? Object.assign({}, ctx, {
              state: e.id === ctx.user.id ? 'self' : 'privilege-escalation',
            })
          : ctx;
        return {
          size: 'sm',
          alert: true,
          title: 'Deactivate employee?',
          description: 'The employee will no longer be able to sign in.',
          body:
            subject(ctx, e) +
            problem(view, view.state) +
            (blocking.includes(view.state)
              ? ''
              : '<ul class="stack stack--sm"><li>All of their sessions end immediately.</li><li>Pending activation or password links stop working.</li><li>The record and its history are kept. The employee can be activated again.</li></ul>'),
          footer: footer(view, { label: 'Deactivate', variant: 'destructive' }),
          busy: view.state === 'submitting',
          form: { toast: 'Employee deactivated' },
        };
      },
      spec: {
        purpose: 'Confirm removal of an employee’s ability to sign in.',
        entry: 'Row menu or employee details.',
        anatomy: [
          'Title and description',
          'Employee summary',
          'Consequences',
          'Cancel and Deactivate',
        ],
        hierarchy: 'Who, then consequences, then the destructive action.',
        layout: dialogLayout('small'),
        components: ['ConfirmDialog', 'SubjectSummary', 'Alert'],
        data: ['Employee: name, employeeNumber, role, status', 'Request: status inactive'],
        actions: [
          'Deactivate — employees.manageStatus and allowedActions.changeStatus — sets inactive',
        ],
        validation: [],
        interaction: [
          'Alert dialog; no action is triggered by opening it.',
          'Blocking errors leave only Close.',
        ],
        success: 'Toast, dialog closes, status shows Inactive.',
        a11y: dialogA11y.concat('Uses the alertdialog role.'),
        rules: [
          'BR-EMP-03',
          'BR-EMP-04',
          'BR-EMP-06',
          'BR-EMP-09',
          'BR-RBAC-06',
          'BR-CON-07',
          'BR-CON-08',
        ],
        api: ['API-32'],
        acceptance: [
          'Never offered on the own record.',
          'The last active administrator cannot be deactivated and the reason is shown.',
        ],
      },
      wire: dialogWire(
        'sm',
        'Deactivate employee?',
        [
          ['panel', 'Employee', ['Name', 'Role']],
          ['text', 'Sessions end and links stop working.'],
        ],
        ['Cancel', 'Deactivate'],
      ),
    }),
  );

  const activateStates = [
    'default',
    'never-activated',
    'privilege-escalation',
    'invalid-transition',
    'concurrent',
    'submitting',
    'outcome-unknown',
  ];
  BM.screen(
    Object.assign({}, dialogBase, {
      id: 'EMP-D5',
      name: 'Activate employee',
      permissions: ['employees.manageStatus'],
      states: activateStates,
      stateNotes: notes(activateStates, {
        default: 'Reactivation of a previously activated employee',
        'never-activated': 'Explains that a new activation link must be requested',
      }),
      dialog(ctx) {
        const { ui } = ctx;
        const found = pick(
          ctx,
          (x) => x.status === 'inactive' && allowedActions(ctx, x).changeStatus,
        );
        const never =
          ctx.state === 'never-activated' || (ctx.state === 'default' && found.activationPending);
        const e = Object.assign({}, found, { status: 'inactive', activationPending: never });
        const denied = ctx.state === 'default' && !allowedActions(ctx, found).changeStatus;
        const view = denied ? Object.assign({}, ctx, { state: 'privilege-escalation' }) : ctx;
        return {
          size: 'sm',
          title: 'Activate employee?',
          description: 'The employee status becomes active.',
          body:
            subject(ctx, e) +
            problem(view, view.state) +
            (blocking.includes(view.state)
              ? ''
              : never
                ? ui.alert({
                    tone: 'warning',
                    title: 'This employee never set a password',
                    text: 'Activating does not send a link. The employee requests one with “Forgot password” and sets a password before signing in.',
                  })
                : '<p>No earlier session is restored. The employee signs in again.</p>'),
          footer: footer(view, { label: 'Activate' }),
          busy: view.state === 'submitting',
          form: { toast: 'Employee activated' },
        };
      },
      spec: {
        purpose: 'Confirm that an inactive employee becomes active again.',
        entry: 'Row menu or employee details of an inactive employee.',
        anatomy: [
          'Title and description',
          'Employee summary',
          'What changes',
          'Cancel and Activate',
        ],
        hierarchy: 'Who, then what the employee must still do.',
        layout: dialogLayout('small'),
        components: ['ConfirmDialog', 'SubjectSummary', 'Alert'],
        data: [
          'Employee: name, employeeNumber, role, status, activationPending',
          'Request: status active',
        ],
        actions: [
          'Activate — employees.manageStatus and allowedActions.changeStatus — sets active',
        ],
        validation: [],
        interaction: ['Blocking errors leave only Close.'],
        success: 'Toast, dialog closes; status shows Active or Awaiting activation.',
        a11y: dialogA11y,
        rules: ['BR-EMP-03', 'BR-EMP-06', 'BR-EMP-09', 'BR-CON-07'],
        api: ['API-32'],
        acceptance: [
          'A never-activated employee is told to request a new link.',
          'INVALID_STATUS_TRANSITION offers a reload.',
        ],
      },
      wire: dialogWire(
        'sm',
        'Activate employee?',
        [
          ['panel', 'Employee', ['Name', 'Role']],
          ['text', 'No session is restored.'],
        ],
        ['Cancel', 'Activate'],
      ),
    }),
  );
})();
