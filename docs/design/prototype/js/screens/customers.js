/* global window */
(function () {
  const BM = window.BM;
  const ui = BM.ui;
  const e = BM.esc;

  /* ---------- helpers shared with accounts.js (loaded after this file) ---------- */
  const records = (BM.records = {});
  records.label = (value) => value.charAt(0).toUpperCase() + value.slice(1);
  records.date = (iso) => `<span class="nowrap">${e(BM.formatDate(iso))}</span>`;
  records.dateTime = (iso) => e(BM.formatDateTime(iso));
  /** Dialog fallbacks need the dialog id and state, which the page underneath does not get. */
  records.route = () => {
    const { id, params } = BM.parseHash(window.location.hash);
    return { id, state: params.state };
  };

  const serverMessages = {
    concurrent: {
      tone: 'warning',
      title: 'Another change happened at the same time',
      text: 'Nothing was saved. Review the current record, then try again. Request ID req_4c81mz2d.',
    },
    'outcome-unknown': {
      tone: 'warning',
      title: 'We could not confirm whether the change was saved',
      text: 'The server could not confirm the result. Check the current record before sending it again. Request ID req_9d27hk5t.',
    },
    'outcome-checked': {
      tone: 'info',
      title: 'Checked: no change is visible on the record',
      text: 'The record was loaded again and shows no change. Review it before sending again.',
    },
    'server-error': {
      tone: 'danger',
      title: 'The request could not be completed',
      text: 'The server returned an error. Check the current record before trying again. Request ID req_2b64wq8n.',
    },
  };
  records.serverStates = ['submitting', 'concurrent', 'outcome-unknown', 'outcome-checked'];
  records.serverNotes = {
    submitting: 'Request in progress: controls disabled, the dialog cannot be dismissed',
    concurrent: 'CONCURRENT_MODIFICATION: nothing saved; the user reviews and tries again',
    'outcome-unknown':
      'TRANSACTION_OUTCOME_UNKNOWN: no resubmit control until the record is refetched',
    'outcome-checked':
      'Refetch shows no change, so resubmitting is offered (if it was saved, the dialog closes with a success toast)',
  };
  /** Alert and footer for the common server states of a non-financial dialog. */
  records.feedback = (ctx, o) => {
    const message = serverMessages[ctx.state];
    const alertHtml = message ? ui.alert(Object.assign({ live: true }, message)) : '';
    const busy = ctx.state === 'submitting';
    if (ctx.state === 'outcome-unknown') {
      return {
        alertHtml,
        footer:
          ui.cancelButton('Close') +
          ui.button({
            label: o.checkLabel || 'Check status',
            icon: 'refresh-cw',
            variant: 'primary',
            attrs: { 'data-action': 'verify' },
          }),
        form: undefined,
      };
    }
    const retry = { concurrent: 'Try again', 'outcome-checked': 'Send again' }[ctx.state];
    return {
      alertHtml,
      busy,
      footer:
        ui.button({ label: 'Cancel', disabled: busy, attrs: { 'data-close': true } }) +
        ui.submit(busy ? 'Working…' : retry || o.submitLabel, {
          variant: o.variant,
          loading: busy,
          disabled: busy,
        }),
      form: { toast: o.toast, success: o.success },
    };
  };
  records.verify = (element, current) =>
    BM.navigate(current.screen.id, Object.assign({}, current.params, { state: 'outcome-checked' }));

  /** A dialog that explains why a change is not available. No submit control. */
  records.blocked = (o) => ({
    size: 'sm',
    title: o.title,
    description: o.description,
    body: o.body,
    footer: ui.cancelButton('Close') + (o.actionHtml || ''),
  });

  /* ---------- customer data ---------- */
  const customerFor = (ctx) => {
    const { data } = ctx;
    const route = records.route();
    const found = data.customerById(ctx.params.customer) || data.customerById(ctx.params.id);
    if (found) return found;
    if (ctx.state === 'long-content') return data.customers[24];
    if (ctx.state === 'suspended') return data.example.suspendedCustomer;
    if (ctx.state === 'inactive') return data.example.inactiveCustomer;
    if (route.id === 'CUS-D4') return data.example.suspendedCustomer;
    return data.example.customer;
  };
  const accountsOf = (ctx, customer) =>
    ctx.data.accounts.filter((a) => a.customerId === customer.id);
  const subjectOf = (customer, status = customer.status) =>
    ui.subject(
      BM.fullName(customer),
      ui.mono(customer.customerNumber),
      ui.status('customer', status),
    );

  /* ---------- CUS-01 list ---------- */
  const rowActions = (ctx, c) => {
    const params = { id: c.id };
    const status = ctx.can('customers.manageStatus');
    return [
      { label: 'View profile', icon: 'user-round', go: 'CUS-02', params },
      ctx.can('customers.update') && { label: 'Edit', icon: 'pencil', go: 'CUS-D2', params },
      status &&
        c.status === 'active' && {
          label: 'Suspend',
          icon: 'circle-pause',
          go: 'CUS-D3',
          params,
        },
      status &&
        c.status !== 'active' && {
          label: 'Reactivate',
          icon: 'circle-play',
          go: 'CUS-D4',
          params,
        },
      status &&
        c.status === 'active' && {
          label: 'Deactivate',
          icon: 'circle-minus',
          go: 'CUS-D5',
          params,
          danger: true,
        },
    ];
  };

  const nameCell = (c) =>
    `<span class="cell"><span class="ca-name">${e(BM.fullName(c))}</span><span class="cell__meta">${e(c.customerNumber)}</span></span>`;

  BM.screen({
    id: 'CUS-01',
    name: 'Customer list',
    area: 'Customers',
    route: '/customers',
    nav: 'CUS-01',
    breadcrumbs: [['Customers', 'CUS-01']],
    permissions: ['customers.view'],
    states: ['default', 'loading', 'empty', 'no-results', 'error', 'updating'],
    stateNotes: {
      default: 'First page, newest customers first',
      loading: 'Table skeleton below the filter bar',
      empty: 'No customers exist; the add action appears only with customers.create',
      'no-results': 'Search or filters match nothing; offers to clear them',
      error: 'List request failed; retry and request ID',
      updating: 'A filter changed: previous rows stay visible and are marked as updating',
    },
    width: 'wide',
    render(ctx) {
      const { state } = ctx;
      const create =
        ctx.can('customers.create') &&
        ui.button({ label: 'Add customer', icon: 'user-plus', variant: 'primary', go: 'CUS-D1' });
      const header = ui.pageHeader({
        title: 'Customers',
        subtitle: 'Find a customer and open the profile.',
        actions: [create],
      });
      const filtered = state === 'no-results' || state === 'updating';
      const filters = ui.filterBar({
        search: {
          label: 'Search customers by number, name, national ID, email, or phone',
          placeholder: 'Search customers',
          value: state === 'no-results' ? 'zz-no-match' : '',
        },
        filters: [
          {
            name: 'status',
            label: 'Status',
            value: filtered ? 'suspended' : '',
            options: [
              ['', 'All statuses'],
              ['active', 'Active'],
              ['suspended', 'Suspended'],
              ['inactive', 'Inactive'],
            ],
          },
        ],
        dateRange: {},
        chips: filtered ? ['Status: Suspended'] : [],
        updating: state === 'updating',
      });
      const other = ui.listState(state, {
        noun: 'Customers',
        icon: 'users',
        createHtml: create || undefined,
        emptyText: create
          ? 'Add the first customer to start opening accounts.'
          : 'Customers appear here after an employee with permission adds them.',
      });
      if (other) {
        return `<div class="stack">${header}${state === 'empty' ? '' : filters}${other}</div>`;
      }
      const sorted = [...ctx.data.customers].sort((a, b) => (a.createdAt < b.createdAt ? 1 : -1));
      const rows = sorted.slice(0, 20);
      const table = ui.table({
        caption: 'Customers',
        columns: [
          { label: 'Name', sort: 'lastName', render: nameCell },
          {
            label: 'Number',
            sort: 'customerNumber',
            priority: 3,
            render: (c) => ui.mono(c.customerNumber),
          },
          { label: 'National ID', render: (c) => ui.mono(BM.maskNationalId(c.nationalId)) },
          { label: 'Phone', priority: 2, render: (c) => ui.text(c.phone) },
          { label: 'Status', render: (c) => ui.status('customer', c.status) },
          {
            label: 'Created',
            sort: 'createdAt',
            sortDir: 'desc',
            priority: 2,
            render: (c) => records.date(c.createdAt),
          },
        ],
        rows,
        rowGo: (c) => ({
          go: 'CUS-02',
          params: { id: c.id },
          label: `Open profile of ${BM.fullName(c)}, ${c.customerNumber}`,
        }),
        actions: (c) => rowActions(ctx, c),
        card: (c) => ({
          title: e(BM.fullName(c)),
          badgeHtml: ui.status('customer', c.status),
          fields: [
            ['Number', ui.mono(c.customerNumber)],
            ['National ID', ui.mono(BM.maskNationalId(c.nationalId))],
            ['Phone', ui.text(c.phone)],
            ['Created', records.date(c.createdAt)],
          ],
        }),
      });
      return `<div class="stack">${header}${filters}${table}${ui.pagination({ page: 1, pageSize: 20, total: sorted.length })}</div>`;
    },
    spec: {
      purpose: 'Find customers and start customer work.',
      entry: 'Sidebar item Customers, or the breadcrumb of a customer profile.',
      anatomy: [
        'Page header with Add customer',
        'Filter bar: search, status, created from and to',
        'Customer table (record list on narrow screens)',
        'Pagination',
      ],
      hierarchy: 'Search first, then customer name and status, then secondary identifiers.',
      layout: {
        desktop: 'Filters in one row; table with number and name in the first columns.',
        tablet:
          'Number, phone, and created columns drop by priority; name keeps the number under it.',
        mobile: 'Filters behind a Filters button; each customer is a record with every field.',
        wide: 'All columns shown within the wide page width.',
      },
      components: ['PageHeader', 'FilterBar', 'DataTable', 'StatusBadge', 'Menu', 'Pagination'],
      data: [
        'Customer (list form): id, customerNumber, firstName, lastName, masked nationalId, phone, status, createdAt',
      ],
      actions: [
        'Add customer — customers.create — opens CUS-D1',
        'Open row — customers.view — opens CUS-02',
        'Edit — customers.update — opens CUS-D2',
        'Suspend, Reactivate, Deactivate — customers.manageStatus — opens CUS-D3, D4, or D5; only allowed transitions are listed',
      ],
      validation: [
        'search is at most 100 characters',
        'from and to are Asia/Jerusalem business dates with from not after to',
      ],
      interaction: [
        'Search is debounced about 300 ms and is kept in component state, never in the URL',
        'Status, dates, sort (createdAt, lastName, customerNumber), order, page, and page size live in the URL',
        'A filter change returns to page 1 and keeps previous rows marked as updating',
      ],
      success:
        'Not applicable: read-only list. Dialog successes show a toast and refresh the rows.',
      a11y: [
        'Sortable headers are buttons with aria-sort',
        'Row link name includes customer name and number',
        'The updating notice is announced as status text',
      ],
      rules: ['BR-CUS-01', 'BR-CUS-04'],
      api: ['API-09'],
      acceptance: [
        'The list never shows a full national ID, an address, or a date of birth',
        'The search text never appears in the URL or browser history',
        'Add customer and row actions are absent without their permissions',
        'No suspend or deactivate action appears for a customer that is not active',
      ],
    },
    wire: {
      desktop: [
        ['header', 'Customers', ['Add customer']],
        ['filters', ['Search', 'Status', 'From', 'To']],
        ['table', ['Name', 'Number', 'National ID', 'Phone', 'Status', 'Created'], 8],
        ['text', 'Pagination'],
      ],
      mobile: [
        ['header', 'Customers', ['Add customer']],
        ['filters', ['Search', 'Filters']],
        ['cards', 4],
        ['text', 'Pagination'],
      ],
    },
  });

  /* ---------- profile ---------- */
  const profileTabs = [
    { id: 'CUS-02', label: 'Personal information', permissions: [] },
    { id: 'CUS-03', label: 'Accounts', permissions: ['accounts.view'] },
    { id: 'CUS-04', label: 'Transactions', permissions: ['transactions.view'] },
    { id: 'CUS-05', label: 'Activity', permissions: ['auditLogs.view'] },
  ];

  const profileFrame = (ctx, section) => {
    if (ctx.state === 'not-found') {
      return ui.card({
        body: ui.emptyState({
          icon: 'file-question',
          headingLevel: 1,
          title: 'Customer not found',
          text: 'No customer exists at this address.',
          actions: [ui.button({ label: 'Back to customers', variant: 'primary', go: 'CUS-01' })],
        }),
      });
    }
    if (ctx.state === 'loading') {
      return `<div class="stack">${ui.pageHeader({ title: 'Customer', back: { label: 'Customers', go: 'CUS-01' } })}${ui.skeleton('detail', 6)}</div>`;
    }
    if (ctx.state === 'error') {
      return `<div class="stack">${ui.pageHeader({ title: 'Customer', back: { label: 'Customers', go: 'CUS-01' } })}${ui.card({ body: ui.errorState({ title: 'This customer could not be loaded' }) })}</div>`;
    }
    const c = customerFor(ctx);
    const params = { id: c.id };
    const manage = ctx.can('customers.manageStatus');
    const header = ui.pageHeader({
      title: BM.fullName(c),
      back: { label: 'Customers', go: 'CUS-01' },
      metaHtml: `${ui.mono(c.customerNumber)}${ui.status('customer', c.status)}`,
      actions: [
        ctx.can('customers.update') &&
          ui.button({ label: 'Edit', icon: 'pencil', go: 'CUS-D2', params }),
        manage &&
          c.status === 'active' &&
          ui.button({ label: 'Suspend', icon: 'circle-pause', go: 'CUS-D3', params }),
        manage &&
          c.status === 'active' &&
          ui.button({ label: 'Deactivate', icon: 'circle-minus', go: 'CUS-D5', params }),
        manage &&
          c.status !== 'active' &&
          ui.button({
            label: 'Reactivate',
            icon: 'circle-play',
            variant: 'primary',
            go: 'CUS-D4',
            params,
          }),
      ],
    });
    let notice = '';
    if (c.status === 'suspended') {
      notice = ui.alert({
        tone: 'warning',
        title: 'This customer is suspended',
        text:
          'No financial operation is possible. Account statuses are unchanged.' +
          (manage ? ' To deactivate, reactivate the customer first.' : ''),
      });
    } else if (c.status === 'inactive') {
      notice = ui.alert({
        tone: 'info',
        title: 'This customer is inactive',
        text: 'No account can be opened and no financial operation is possible. History is retained.',
      });
    }
    const tabs = ui.tabs({
      label: 'Customer sections',
      items: profileTabs
        .filter((tab) => ctx.can(...tab.permissions))
        .map((tab) => ({
          label: tab.label,
          go: tab.id,
          params,
          current: tab.id === ctx.screen.id,
        })),
    });
    return `<div class="stack">${header}${notice}${tabs}${section(c)}</div>`;
  };

  const crumbs = (ctx) => [
    ['Customers', 'CUS-01'],
    [
      ['loading', 'error', 'not-found'].includes(ctx.state)
        ? 'Customer'
        : BM.fullName(customerFor(ctx)),
      ctx.screen.id,
    ],
  ];

  const profileLayout = {
    desktop: 'Header and actions, tabs, then the section content.',
    tablet: 'Actions wrap under the name; tabs wrap if needed.',
    mobile: 'Actions fill the width; tabs wrap to two lines; tables become record lists.',
    wide: 'Content keeps a readable width and does not stretch values apart.',
  };
  const tabRule =
    'A tab is present only when the role holds all its permissions; a hidden section sends no request';
  const profileWire = (content) => ({
    desktop: [
      ['header', 'Customer name', ['Edit', 'Suspend', 'Deactivate']],
      ['tabs', ['Personal information', 'Accounts', 'Transactions', 'Activity']],
      ...content,
    ],
    mobile: [
      ['header', 'Customer name', ['Edit', 'Suspend', 'Deactivate']],
      ['tabs', ['Personal', 'Accounts', 'Transactions', 'Activity']],
      ...content.map((block) =>
        block[0] === 'table' ? ['cards', 3] : block[0] === 'columns' ? block[1][0] : block,
      ),
    ],
  });

  BM.screen({
    id: 'CUS-02',
    name: 'Customer profile: personal information',
    area: 'Customers',
    route: '/customers/:id',
    nav: 'CUS-01',
    breadcrumbs: crumbs,
    permissions: ['customers.view'],
    states: ['default', 'suspended', 'inactive', 'long-content', 'loading', 'error', 'not-found'],
    stateNotes: {
      default: 'Active customer with all permitted tabs',
      suspended: 'Warning banner; only Reactivate is offered and deactivation is explained',
      inactive: 'Information banner; only Reactivate is offered',
      'long-content': 'Very long name wraps without horizontal scrolling',
      loading: 'Detail skeleton',
      error: 'Request failed; retry and request ID',
      'not-found': 'CUSTOMER_NOT_FOUND with a link back to the list',
    },
    render(ctx) {
      return profileFrame(ctx, (c) => {
        const personal = ui.card({
          title: 'Personal information',
          body: ui.details([
            ['First name', ui.text(c.firstName)],
            ['Last name', ui.text(c.lastName)],
            ['National ID', ui.copyable(c.nationalId, 'national ID')],
            ['Date of birth', records.date(c.dateOfBirth)],
            ['Email', ui.text(c.email)],
            ['Phone', ui.text(c.phone)],
            ['Address', ui.text(c.address)],
          ]),
        });
        const record = ui.card({
          title: 'Record',
          body: ui.details(
            [
              ['Customer number', ui.copyable(c.customerNumber, 'customer number')],
              ['Status', ui.status('customer', c.status)],
              ['Created', records.dateTime(c.createdAt)],
              ['Last updated', records.dateTime(c.updatedAt)],
            ],
            { columns: 1 },
          ),
        });
        return `<div class="split">${personal}${record}</div>`;
      });
    },
    spec: {
      purpose: 'Read one customer record in full and start changes to it.',
      entry: 'A row of the customer list, an account holder link, or the other profile tabs.',
      anatomy: [
        'Back link and page header: name, number, status, actions',
        'Status banner for suspended or inactive customers',
        'Section tabs',
        'Personal information card',
        'Record card',
      ],
      hierarchy: 'Name and status, then the status banner, then personal information.',
      layout: profileLayout,
      components: ['PageHeader', 'StatusBadge', 'Alert', 'Tabs', 'Card', 'Details', 'CopyButton'],
      data: [
        'Customer (detail form): all fields including full nationalId, dateOfBirth, and address',
      ],
      actions: [
        'Edit — customers.update — opens CUS-D2',
        'Suspend or Deactivate (active customer) — customers.manageStatus — opens CUS-D3 or D5',
        'Reactivate (suspended or inactive customer) — customers.manageStatus — opens CUS-D4',
        'Copy national ID or customer number — customers.view — copies to the clipboard',
      ],
      validation: [],
      interaction: [tabRule, 'Focus moves to the page heading on entry'],
      success: 'Not applicable: read-only. Dialog successes refresh the record.',
      a11y: [
        'Tabs are links in a labelled navigation with aria-current',
        'Copy buttons have explicit names',
      ],
      rules: ['BR-CUS-01', 'BR-CUS-04', 'BR-CUS-05', 'BR-RBAC-08', 'BR-AUD-05'],
      api: ['API-10'],
      acceptance: [
        'The full national ID appears only here and in the edit dialog',
        'Offered status actions match the allowed transitions of the current status',
        'Only permitted tabs are rendered',
        'A 50 plus 50 character name wraps at 320 px',
      ],
    },
    wire: profileWire([
      [
        'columns',
        [
          [
            'panel',
            'Personal information',
            [
              'First name',
              'Last name',
              'National ID',
              'Date of birth',
              'Email',
              'Phone',
              'Address',
            ],
          ],
        ],
        [['panel', 'Record', ['Customer number', 'Status', 'Created', 'Last updated']]],
      ],
    ]),
  });

  const sectionStates = ['default', 'loading', 'empty', 'no-results', 'error', 'updating'];
  const sectionNotes = (noun) => ({
    default: `First page of ${noun}`,
    loading: 'Header and tabs stay; the section shows a table skeleton',
    empty: `This customer has no ${noun}`,
    'no-results': 'Filters match nothing; offers to clear them',
    error: 'Section request failed; header and tabs stay usable',
    updating: 'Previous rows stay visible and are marked as updating',
  });
  /** On the section tabs, loading and error belong to the section, not to the whole page. */
  const sectionFrame = (ctx, section) =>
    profileFrame(Object.assign({}, ctx, { state: 'section' }), section);
  const sectionCrumbs = (ctx) => [
    ['Customers', 'CUS-01'],
    [BM.fullName(customerFor(ctx)), 'CUS-02'],
  ];
  const sectionState = (ctx, noun, emptyText, createHtml) =>
    ui.listState(ctx.state, { noun, emptyText, createHtml });

  BM.screen({
    id: 'CUS-03',
    name: 'Customer profile: accounts',
    area: 'Customers',
    route: '/customers/:id?section=accounts',
    nav: 'CUS-01',
    breadcrumbs: sectionCrumbs,
    permissions: ['customers.view', 'accounts.view'],
    states: sectionStates,
    stateNotes: sectionNotes('accounts'),
    render(ctx) {
      return sectionFrame(ctx, (c) => {
        const canOpen = ctx.can('accounts.create');
        const open =
          canOpen && c.status === 'active'
            ? ui.button({
                label: 'Open account',
                icon: 'plus',
                variant: 'primary',
                go: 'ACC-D1',
                params: { customer: c.id },
              })
            : '';
        const why =
          canOpen && c.status !== 'active'
            ? `<p class="muted">An account can be opened only for an active customer. This customer is ${e(c.status)}.</p>`
            : '';
        const toolbar = open || why ? `<div class="row">${open}${why}</div>` : '';
        const filtered = ctx.state === 'no-results' || ctx.state === 'updating';
        const filters = ui.filterBar({
          filters: [
            {
              name: 'status',
              label: 'Status',
              value: filtered ? 'frozen' : '',
              options: [
                ['', 'All statuses'],
                ['active', 'Active'],
                ['frozen', 'Frozen'],
                ['closed', 'Closed'],
              ],
            },
          ],
          chips: filtered ? ['Status: Frozen'] : [],
          updating: ctx.state === 'updating',
        });
        const other = sectionState(
          ctx,
          'Accounts',
          'No account has been opened for this customer.',
          open || undefined,
        );
        if (other) return `${ctx.state === 'empty' ? why : filters}${other}`;
        const rows = accountsOf(ctx, c);
        if (!rows.length) {
          return `${toolbar}${ui.card({ body: ui.emptyState({ icon: 'wallet', title: 'No accounts yet', text: 'No account has been opened for this customer.' }) })}`;
        }
        const table = ui.table({
          caption: `Accounts of ${BM.fullName(c)}`,
          columns: [
            { label: 'Account', render: (a) => ui.mono(a.accountNumber) },
            { label: 'Type', render: (a) => e(records.label(a.accountType)) },
            { label: 'Status', render: (a) => ui.status('account', a.status) },
            {
              label: 'Opened',
              sort: 'createdAt',
              sortDir: 'desc',
              priority: 2,
              render: (a) => records.date(a.createdAt),
            },
            { label: 'Balance', num: true, render: (a) => ui.money(a.balanceMinor) },
          ],
          rows,
          rowGo: (a) => ({
            go: 'ACC-02',
            params: { id: a.id },
            label: `Open account ${a.accountNumber}`,
          }),
          card: (a) => ({
            title: ui.mono(a.accountNumber),
            badgeHtml: ui.status('account', a.status),
            fields: [
              ['Balance', ui.money(a.balanceMinor)],
              ['Type', e(records.label(a.accountType))],
              ['Opened', records.date(a.createdAt)],
            ],
          }),
        });
        return `${toolbar}${filters}${table}${ui.pagination({ page: 1, pageSize: 20, total: rows.length })}`;
      });
    },
    spec: {
      purpose: 'See the accounts of one customer and open a new one.',
      entry: 'The Accounts tab of the customer profile.',
      anatomy: [
        'Profile header and tabs',
        'Open account action or the reason it is unavailable',
        'Status filter',
        'Accounts table',
        'Pagination',
      ],
      hierarchy: 'Account number and balance first, then status.',
      layout: profileLayout,
      components: ['Tabs', 'FilterBar', 'DataTable', 'StatusBadge', 'Money', 'Pagination'],
      data: ['Account: id, accountNumber, accountType, balanceMinor, status, createdAt'],
      actions: [
        'Open account — accounts.create with customers.view, active customer — opens ACC-D1 with the customer preselected',
        'Open row — accounts.view — opens ACC-02',
      ],
      validation: [],
      interaction: [
        tabRule,
        'Status filter, sort (createdAt only), and page live in the URL; filter changes return to page 1',
      ],
      success: 'Not applicable: read-only. A new account appears after ACC-D1.',
      a11y: ['Table caption names the customer'],
      rules: ['BR-ACC-01', 'BR-ACC-02', 'BR-CUS-05', 'BR-RBAC-08'],
      api: ['API-10', 'API-14'],
      acceptance: [
        'The tab and API-14 are absent without accounts.view',
        'Open account is never offered for a suspended or inactive customer, and the reason is shown in text',
        'Balances are formatted from integer agorot',
      ],
    },
    wire: profileWire([
      ['filters', ['Status']],
      ['table', ['Account', 'Type', 'Status', 'Opened', 'Balance'], 3],
    ]),
  });

  BM.screen({
    id: 'CUS-04',
    name: 'Customer profile: transactions',
    area: 'Customers',
    route: '/customers/:id?section=transactions',
    nav: 'CUS-01',
    breadcrumbs: sectionCrumbs,
    permissions: ['customers.view', 'transactions.view'],
    states: sectionStates,
    stateNotes: sectionNotes('transactions'),
    width: 'wide',
    render(ctx) {
      return sectionFrame(ctx, (c) => {
        const filtered = ctx.state === 'no-results' || ctx.state === 'updating';
        const filters = records.transactionFilters(ctx, filtered);
        const other = sectionState(
          ctx,
          'Transactions',
          'No money has moved on the accounts of this customer.',
        );
        if (other) return `${ctx.state === 'empty' ? '' : filters}${other}`;
        const ids = new Set(accountsOf(ctx, c).map((a) => a.id));
        const rows = ctx.data.transactions.filter(
          (t) => ids.has(t.source?.id) || ids.has(t.destination?.id),
        );
        if (!rows.length) {
          return ui.card({
            body: ui.emptyState({
              icon: 'receipt-text',
              title: 'No transactions yet',
              text: 'No money has moved on the accounts of this customer.',
            }),
          });
        }
        return `${filters}${records.transactionTable(ctx, rows, { customer: c.id }, `Transactions of ${BM.fullName(c)}`)}`;
      });
    },
    spec: {
      purpose: 'Review every transaction that touched an account of this customer.',
      entry: 'The Transactions tab of the customer profile.',
      anatomy: [
        'Profile header and tabs',
        'Type and date filters',
        'Transaction table',
        'Pagination',
      ],
      hierarchy: 'Type and amount first, then accounts, performer, and date.',
      layout: profileLayout,
      components: ['Tabs', 'FilterBar', 'DataTable', 'StatusBadge', 'Money', 'Pagination'],
      data: [
        'Transaction: id, transactionNumber, type, source, destination, amountMinor, performedBy, createdAt',
      ],
      actions: [
        'Open row — transactions.view — opens TXN-02',
        'Account number link — accounts.view — opens ACC-02',
      ],
      validation: ['from and to are Asia/Jerusalem business dates with from not after to'],
      interaction: [
        tabRule,
        'Type, dates, sort (createdAt, amountMinor), and page live in the URL; filter changes return to page 1',
      ],
      success: 'Not applicable: read-only.',
      a11y: ['Amount column is right aligned and each type has icon and text'],
      rules: ['BR-RBAC-08', 'BR-FIN-08'],
      api: ['API-10', 'API-15'],
      acceptance: [
        'The tab and API-15 are absent without transactions.view',
        'Account numbers are plain text without accounts.view',
        'No edit or delete control exists',
      ],
    },
    wire: profileWire([
      ['filters', ['Type', 'From', 'To']],
      ['table', ['Number', 'Type', 'From', 'To', 'Employee', 'Date', 'Amount'], 6],
    ]),
  });

  /* Transaction history pieces shared with the account history tab. */
  records.transactionFilters = (ctx, filtered) =>
    ui.filterBar({
      filters: [
        {
          name: 'type',
          label: 'Type',
          value: filtered ? 'transfer' : '',
          options: [
            ['', 'All types'],
            ['deposit', 'Deposit'],
            ['withdrawal', 'Withdrawal'],
            ['transfer', 'Transfer'],
          ],
        },
      ],
      dateRange: {},
      chips: filtered ? ['Type: Transfer'] : [],
      updating: ctx.state === 'updating',
    });
  records.transactionTable = (ctx, rows, context, caption) => {
    const accountLink = (ref) => {
      if (!ref) return '<span class="muted">Cash</span>';
      if (!ctx.can('accounts.view') || ref.id === context.account) {
        return ui.mono(ref.accountNumber);
      }
      return ui.link({
        go: 'ACC-02',
        params: { id: ref.id },
        html: ui.mono(ref.accountNumber),
      });
    };
    /* Account history signs each amount relative to that account (decision D-04). */
    const amount = (t) => {
      if (!context.account) return ui.money(t.amountMinor);
      const incoming = t.destination?.id === context.account;
      return ui.money(incoming ? t.amountMinor : -t.amountMinor, { sign: true });
    };
    const target = (t) => ({
      go: 'TXN-02',
      params: Object.assign({ id: t.id }, context),
      label: `Open transaction ${t.transactionNumber}`,
    });
    const table = ui.table({
      caption,
      columns: [
        { label: 'Number', render: (t) => ui.mono(t.transactionNumber) },
        { label: 'Type', render: (t) => ui.status('transaction', t.type) },
        { label: 'From', priority: 2, render: (t) => accountLink(t.source) },
        { label: 'To', priority: 2, render: (t) => accountLink(t.destination) },
        { label: 'Employee', priority: 3, render: (t) => e(BM.fullName(t.performedBy)) },
        {
          label: 'Date',
          sort: 'createdAt',
          sortDir: 'desc',
          render: (t) => records.dateTime(t.createdAt),
        },
        {
          label: 'Amount',
          sort: 'amountMinor',
          num: true,
          render: amount,
        },
      ],
      rows: rows.slice(0, 20),
      rowGo: target,
      card: (t) => ({
        title: ui.mono(t.transactionNumber),
        badgeHtml: ui.status('transaction', t.type),
        fields: [
          ['Amount', amount(t)],
          ['Date', records.dateTime(t.createdAt)],
          ['From', accountLink(t.source)],
          ['To', accountLink(t.destination)],
          ['Employee', e(BM.fullName(t.performedBy))],
        ],
      }),
    });
    return `${table}${ui.pagination({ page: 1, pageSize: 20, total: rows.length })}`;
  };

  const actionNames = {
    'customer.created': 'Customer created',
    'customer.updated': 'Information updated',
    'customer.status_changed': 'Status changed',
  };
  const changedFields = (entry) => Object.keys(entry.changes).join(', ') || 'No field changes';

  BM.screen({
    id: 'CUS-05',
    name: 'Customer profile: activity',
    area: 'Customers',
    route: '/customers/:id?section=activity',
    nav: 'CUS-01',
    breadcrumbs: sectionCrumbs,
    permissions: ['customers.view', 'auditLogs.view'],
    states: sectionStates,
    stateNotes: sectionNotes('recorded activity'),
    render(ctx) {
      return sectionFrame(ctx, (c) => {
        const filtered = ctx.state === 'no-results' || ctx.state === 'updating';
        const scope =
          '<p class="muted">Shows changes to this customer record. Account and transaction events are listed under their own records in the audit log.</p>';
        const filters = ui.filterBar({
          filters: [
            {
              name: 'action',
              label: 'Action',
              value: filtered ? 'customer.status_changed' : '',
              options: [['', 'All actions'], ...Object.entries(actionNames)],
            },
          ],
          dateRange: {},
          chips: filtered ? ['Action: Status changed'] : [],
          updating: ctx.state === 'updating',
        });
        const other = sectionState(
          ctx,
          'Activity',
          'No change to this customer record has been recorded.',
        );
        if (other) return `${scope}${ctx.state === 'empty' ? '' : filters}${other}`;
        const rows = ctx.data.audit.filter(
          (a) => a.entityType === 'Customer' && a.entityId === c.id,
        );
        if (!rows.length) {
          return `${scope}${ui.card({ body: ui.emptyState({ icon: 'history', title: 'No activity yet', text: 'No change to this customer record has been recorded.' }) })}`;
        }
        const who = (a) =>
          a.employee ? e(BM.fullName(a.employee)) : '<span class="muted">No employee</span>';
        const name = (a) => e(actionNames[a.action] || a.action);
        const table = ui.table({
          caption: `Activity of ${BM.fullName(c)}`,
          columns: [
            { label: 'Action', render: name },
            { label: 'Changed fields', priority: 2, render: (a) => ui.mono(changedFields(a)) },
            { label: 'Employee', render: who },
            {
              label: 'Date',
              sort: 'createdAt',
              sortDir: 'desc',
              render: (a) => records.dateTime(a.createdAt),
            },
          ],
          rows,
          rowGo: (a) => ({
            go: 'AUD-02',
            params: { id: a.id, customer: c.id },
            label: `Open details: ${actionNames[a.action] || a.action}, ${BM.formatDateTime(a.createdAt)}`,
          }),
        });
        return `${scope}${filters}${table}${ui.pagination({ page: 1, pageSize: 20, total: rows.length })}`;
      });
    },
    spec: {
      purpose: 'See who changed this customer record and when.',
      entry: 'The Activity tab of the customer profile.',
      anatomy: [
        'Profile header and tabs',
        'Scope sentence',
        'Action and date filters',
        'Activity table',
        'Pagination',
      ],
      hierarchy: 'Action, then who and when.',
      layout: profileLayout,
      components: ['Tabs', 'FilterBar', 'DataTable', 'Pagination'],
      data: [
        'AuditLog: id, employee, action, changes (field names), createdAt; queried with entityType=Customer and entityId',
      ],
      actions: ['Open row — auditLogs.view — opens AUD-02'],
      validation: ['from and to are Asia/Jerusalem business dates with from not after to'],
      interaction: [
        tabRule,
        'Action, dates, order, and page live in the URL; filter changes return to page 1',
      ],
      success: 'Not applicable: read-only.',
      a11y: ['Row link name includes action and time'],
      rules: ['BR-AUD-03', 'BR-AUD-05', 'BR-RBAC-08'],
      api: ['API-10', 'API-47'],
      acceptance: [
        'The tab and API-47 are absent without auditLogs.view',
        'No personal value appears; redacted fields show their name only',
        'Only events whose entity is this customer are listed',
      ],
    },
    wire: profileWire([
      ['text', 'Changes to this customer record only'],
      ['filters', ['Action', 'From', 'To']],
      ['table', ['Action', 'Changed fields', 'Employee', 'Date'], 4],
    ]),
  });

  /* ---------- add and edit dialogs ---------- */
  const customerForm = (values, errors = {}, locked = false) => {
    const field = (o) =>
      ui.field(
        Object.assign(
          { required: true, value: values[o.name], error: errors[o.name], readonly: locked },
          o,
        ),
      );
    return ui.formGrid(
      [
        field({ name: 'firstName', label: 'First name', max: 50 }),
        field({ name: 'lastName', label: 'Last name', max: 50 }),
        field({
          name: 'nationalId',
          label: 'National ID',
          validate: 'nationalId',
          inputmode: 'numeric',
          hint: '9 digits. Synthetic numbers only.',
        }),
        field({
          name: 'dateOfBirth',
          label: 'Date of birth',
          type: 'date',
          validate: 'pastDate',
        }),
        field({ name: 'email', label: 'Email', type: 'email', validate: 'email', max: 254 }),
        field({
          name: 'phone',
          label: 'Phone',
          type: 'tel',
          validate: 'phone',
          hint: '7 to 15 digits, optional leading +.',
        }),
        field({ name: 'address', label: 'Address', type: 'textarea', max: 200, wide: true }),
      ].join(''),
    );
  };

  const formStates = [
    'default',
    'validation-errors',
    'duplicate-national-id',
    'submitting',
    'concurrent',
    'outcome-unknown',
    'outcome-checked',
    'server-error',
  ];
  const formNotes = Object.assign(
    {
      'validation-errors': 'Inline messages and an error summary; focus goes to the first error',
      'duplicate-national-id':
        'DUPLICATE_NATIONAL_ID shown on the national ID field; other input is kept',
      'server-error': 'Request failed (for create also IDENTIFIER_GENERATION_FAILED); input kept',
    },
    records.serverNotes,
  );
  const sampleErrors = {
    nationalId: 'The national ID must be exactly 9 digits.',
    email: 'Enter an email address, such as name@example.com.',
    address: 'Address is required.',
  };
  const formBody = (ctx, values, o) => {
    const feedback = records.feedback(ctx, o);
    let errors = {};
    let shown = values;
    let summary = ui.errorSummary();
    if (ctx.state === 'validation-errors') {
      errors = sampleErrors;
      shown = Object.assign({}, values, { nationalId: '1234', email: 'name@', address: '' });
      summary = `<div class="error-summary" data-error-summary role="alert" tabindex="-1"><p><strong>3 fields need attention</strong></p><ul>${Object.values(
        sampleErrors,
      )
        .map((text) => `<li>${e(text)}</li>`)
        .join('')}</ul></div>`;
    }
    if (ctx.state === 'duplicate-national-id') {
      errors = { nationalId: 'Another customer already uses this national ID.' };
    }
    const locked = ['submitting', 'outcome-unknown'].includes(ctx.state);
    return Object.assign(feedback, {
      body: `${feedback.alertHtml}${summary}${customerForm(shown, errors, locked)}`,
    });
  };

  const formSpec = {
    layout: {
      desktop: 'Medium dialog; fields in two columns, address full width.',
      tablet: 'Same as desktop.',
      mobile: 'Bottom sheet with one column, scrolling body, footer always reachable.',
      wide: 'Same dialog size, centered.',
    },
    components: ['Dialog', 'FormField', 'ErrorSummary', 'Alert', 'Button'],
    validation: [
      'First and last name: required, 1 to 50 characters',
      'National ID: required, exactly 9 digits, unique',
      'Date of birth: required, real date in the past, not more than 120 years ago',
      'Email: required, valid, at most 254 characters',
      'Phone: required, 7 to 15 digits with optional leading +',
      'Address: required, 1 to 200 characters',
    ],
    a11y: [
      'Errors are linked to fields with aria-describedby and aria-invalid',
      'Server alerts are announced; the error summary lists every problem',
    ],
  };

  BM.screen({
    id: 'CUS-D1',
    name: 'Add customer',
    area: 'Customers',
    kind: 'dialog',
    route: 'dialog on /customers',
    parent: 'CUS-01',
    nav: 'CUS-01',
    permissions: ['customers.create'],
    states: formStates,
    stateNotes: Object.assign({ default: 'Empty form' }, formNotes),
    dialog(ctx) {
      const sample = ctx.data.customers[1];
      const view = formBody(ctx, ctx.state === 'default' ? {} : sample, {
        submitLabel: 'Add customer',
        toast: 'Customer added',
        success: 'CUS-02',
        checkLabel: 'Search customer',
      });
      return {
        size: 'md',
        title: 'Add customer',
        description:
          'All fields are required. The customer number is generated and the status starts as Active.',
        body: view.body,
        footer: view.footer,
        form: view.form,
        busy: view.busy,
      };
    },
    on: { verify: records.verify },
    spec: Object.assign({}, formSpec, {
      purpose: 'Register a new customer.',
      entry: 'Add customer on the customer list.',
      anatomy: ['Title and description', 'Server alert', 'Error summary', 'Form', 'Footer'],
      hierarchy: 'Identity fields first, then contact fields, then the primary action.',
      data: ['Request: firstName, lastName, nationalId, email, phone, dateOfBirth, address'],
      actions: ['Add customer — customers.create — creates and opens the new profile'],
      interaction: [
        'Focus starts on First name; closing a dirty form asks for confirmation',
        'Submit and close controls are disabled while the request runs',
        'After TRANSACTION_OUTCOME_UNKNOWN the client searches by national ID before offering to send again',
        'Without customers.view the new profile is not opened; only the toast is shown',
      ],
      success: 'Toast "Customer added", list refreshed, new profile opened.',
      rules: ['BR-ID-01', 'BR-CUS-01', 'BR-CUS-02'],
      api: ['API-11', 'API-09'],
      acceptance: [
        'customerNumber and status are never sent',
        'A duplicate national ID is shown on the field and keeps all input',
        'No second request can start while one is running',
        'An unknown outcome never resubmits without a check',
      ],
    }),
    wire: {
      desktop: [
        [
          'dialog',
          'md',
          'Add customer',
          [
            [
              'form',
              [
                'First name',
                'Last name',
                'National ID',
                'Date of birth',
                'Email',
                'Phone',
                'Address',
              ],
              [],
            ],
          ],
          ['Cancel', 'Add customer'],
        ],
      ],
      mobile: [
        [
          'dialog',
          'md',
          'Add customer',
          [['form', ['First name', 'Last name', 'National ID', 'More fields (scroll)'], []]],
          ['Cancel', 'Add customer'],
        ],
      ],
    },
  });

  BM.screen({
    id: 'CUS-D2',
    name: 'Edit customer',
    area: 'Customers',
    kind: 'dialog',
    route: 'dialog on /customers/:id',
    parent: 'CUS-02',
    nav: 'CUS-01',
    permissions: ['customers.view', 'customers.update'],
    states: ['default', 'loading', 'load-error', ...formStates.slice(1)],
    stateNotes: Object.assign(
      {
        default: 'Form filled with the current record',
        loading: 'Record is being fetched before the form is shown',
        'load-error': 'Record could not be fetched; retry',
      },
      formNotes,
    ),
    dialog(ctx) {
      const c = customerFor(ctx);
      const base = {
        size: 'md',
        title: 'Edit customer',
        description: `${BM.fullName(c)} · ${c.customerNumber}`,
      };
      if (ctx.state === 'loading' || ctx.state === 'load-error') {
        return Object.assign(base, {
          body:
            ctx.state === 'loading'
              ? ui.skeleton('detail', 5)
              : ui.errorState({ title: 'The customer could not be loaded', headingLevel: 3 }),
          footer: ui.cancelButton('Close'),
        });
      }
      const view = formBody(ctx, c, { submitLabel: 'Save changes', toast: 'Customer updated' });
      return Object.assign(base, {
        body: view.body,
        footer: view.footer,
        form: view.form,
        busy: view.busy,
      });
    },
    onSubmit(form) {
      if (form.dataset.dirty === 'true') return true;
      BM.toast('There are no changes to save.', 'info');
      return false;
    },
    on: { verify: records.verify },
    spec: Object.assign({}, formSpec, {
      purpose: 'Correct or update customer information.',
      entry: 'Edit on the profile or in a list row menu.',
      anatomy: ['Title with name and number', 'Server alert', 'Error summary', 'Form', 'Footer'],
      hierarchy: 'Whose record is edited, then the fields, then Save changes.',
      data: ['Customer detail form for prefill; request holds changed fields only'],
      actions: ['Save changes — customers.update — updates the record and closes'],
      interaction: [
        'The record is fetched before editing (the list form has no full national ID)',
        'Saving with no change sends nothing and says so',
        'Closing a dirty form asks for confirmation',
        'On CONCURRENT_MODIFICATION or an unknown outcome the record is refetched before sending again',
      ],
      success: 'Toast "Customer updated" and refreshed profile or row.',
      rules: ['BR-CUS-02', 'BR-AUD-03'],
      api: ['API-10', 'API-12'],
      acceptance: [
        'Only changed fields are sent, and never customerNumber or status',
        'A duplicate national ID is shown on the field and keeps all input',
        'An unknown outcome never resubmits without a refetch',
      ],
    }),
    wire: {
      desktop: [
        [
          'dialog',
          'md',
          'Edit customer',
          [
            [
              'form',
              [
                'First name',
                'Last name',
                'National ID',
                'Date of birth',
                'Email',
                'Phone',
                'Address',
              ],
              [],
            ],
          ],
          ['Cancel', 'Save changes'],
        ],
      ],
      mobile: [
        [
          'dialog',
          'md',
          'Edit customer',
          [['form', ['First name', 'Last name', 'National ID', 'More fields (scroll)'], []]],
          ['Cancel', 'Save changes'],
        ],
      ],
    },
  });

  /* ---------- status dialogs ---------- */
  const openAccountsList = (accounts) =>
    `<ul class="ca-list">${accounts
      .map(
        (a) =>
          `<li>${ui.link({ go: 'ACC-02', params: { id: a.id }, html: ui.mono(a.accountNumber) })}${ui.status('account', a.status)}${ui.money(a.balanceMinor)}</li>`,
      )
      .join('')}</ul>`;

  const notAllowed = (c, status, target) => {
    let text = `The customer is already ${target}, so there is nothing to change.`;
    if (status === 'suspended' && target === 'inactive') {
      text =
        'A suspended customer cannot be deactivated directly. Reactivate the customer, then deactivate.';
    } else if (status === 'inactive' && target === 'suspended') {
      text = 'An inactive customer cannot be suspended. The only allowed change is reactivation.';
    }
    return records.blocked({
      title: 'This status change is not available',
      body: `${subjectOf(c, status)}${ui.alert({ tone: 'warning', live: true, title: `Current status: ${records.label(status)}`, text })}`,
    });
  };

  const blockedOpenAccounts = (ctx, c, permitted) => {
    const open = accountsOf(ctx, c).filter((a) => a.status !== 'closed');
    const list = permitted
      ? openAccountsList(open)
      : '<p>Your role cannot view accounts. Ask a colleague with access to close them.</p>';
    return records.blocked({
      title: 'Deactivation is blocked',
      body: `${subjectOf(c)}${ui.alert({ tone: 'warning', live: true, title: 'This customer has open accounts', text: 'Every account must be closed before deactivation. A frozen account must be unfrozen, emptied, and then closed.' })}${list}`,
      actionHtml: permitted
        ? ui.button({
            label: 'View accounts',
            variant: 'primary',
            go: 'CUS-03',
            params: { id: c.id },
          })
        : '',
    });
  };

  const statusDialog = (o) => ({
    id: o.id,
    name: o.name,
    area: 'Customers',
    kind: 'dialog',
    route: 'dialog on /customers/:id',
    parent: 'CUS-02',
    nav: 'CUS-01',
    permissions: ['customers.view', 'customers.manageStatus'],
    states: ['default', ...(o.extraStates || []), 'invalid-transition', ...records.serverStates],
    stateNotes: Object.assign(
      {
        default: 'Confirmation of an allowed transition',
        'invalid-transition': o.invalidNote,
      },
      o.extraNotes,
      records.serverNotes,
    ),
    dialog(ctx) {
      const c = customerFor(ctx);
      if (ctx.state === 'invalid-transition') return notAllowed(c, o.invalidStatus, o.target);
      if (ctx.state.startsWith('blocked')) {
        const permitted = ctx.state === 'blocked-open-accounts' && ctx.can('accounts.view');
        return blockedOpenAccounts(ctx, c, permitted);
      }
      if (ctx.state === 'default' && !o.from.includes(c.status)) {
        return notAllowed(c, c.status, o.target);
      }
      const view = records.feedback(ctx, {
        submitLabel: o.submitLabel,
        variant: o.variant,
        toast: o.toast,
      });
      return {
        size: 'sm',
        alert: true,
        title: o.name,
        description: o.description,
        body: `${view.alertHtml}${subjectOf(c, ctx.state === 'default' ? c.status : o.from.includes(c.status) ? c.status : o.from[0])}<p>${e(o.consequence)}</p>`,
        footer: view.footer,
        form: view.form,
        busy: view.busy,
      };
    },
    onSubmit: o.onSubmit,
    on: { verify: records.verify },
    spec: {
      purpose: o.purpose,
      entry: `${o.submitLabel} on the profile or in a list row menu, offered only when allowed.`,
      anatomy: ['Title', 'Server alert', 'Customer summary', 'Consequence', 'Footer'],
      hierarchy: 'Who is affected, then the consequence, then the confirming action.',
      layout: {
        desktop: 'Small confirmation dialog.',
        tablet: 'Same as desktop.',
        mobile: 'Bottom sheet with a reachable footer.',
        wide: 'Same dialog size, centered.',
      },
      components: ['AlertDialog', 'Subject', 'StatusBadge', 'Alert', 'Button'],
      data: ['Customer: names, customerNumber, status', ...(o.data || [])],
      actions: [`${o.submitLabel} — customers.manageStatus — sets status to ${o.target}`],
      validation: [`Allowed only from: ${o.from.join(' or ')}`],
      interaction: [
        'Escape and overlay close the dialog except while the request runs',
        'Focus returns to the control that opened the dialog',
        'On 409 or an unknown outcome the customer is refetched and the dialog reflects the current status',
        ...(o.interaction || []),
      ],
      success: `Toast "${o.toast}", updated status badge and actions.`,
      a11y: ['alertdialog with labelled title and description; status uses icon and text'],
      rules: o.rules,
      api: o.api || ['API-13'],
      acceptance: [
        'The request sends only the target status',
        'A disallowed or no-op transition is explained and has no submit control',
        ...o.acceptance,
      ],
    },
    wire: {
      desktop: [
        [
          'dialog',
          'sm',
          o.name,
          [
            ['panel', 'Customer', ['Name', 'Number', 'Status']],
            ['text', o.consequence],
          ],
          ['Cancel', o.submitLabel],
        ],
      ],
      mobile: [
        [
          'dialog',
          'sm',
          o.name,
          [
            ['panel', 'Customer', ['Name', 'Status']],
            ['text', o.consequence],
          ],
          ['Cancel', o.submitLabel],
        ],
      ],
    },
  });

  BM.screen(
    statusDialog({
      id: 'CUS-D3',
      name: 'Suspend customer',
      purpose: 'Stop all financial operations of a customer without changing any account.',
      from: ['active'],
      target: 'suspended',
      invalidStatus: 'suspended',
      invalidNote: 'Someone already suspended the customer (no-op); explained, no submit',
      submitLabel: 'Suspend customer',
      toast: 'Customer suspended',
      description: 'You can reactivate the customer later.',
      consequence:
        'No deposit, withdrawal, or transfer will be possible for this customer, and no new account can be opened. Account statuses and balances do not change.',
      rules: ['BR-CUS-04', 'BR-CUS-05', 'BR-CON-01'],
      acceptance: ['Account statuses are unchanged after success'],
    }),
  );
  BM.screen(
    statusDialog({
      id: 'CUS-D4',
      name: 'Reactivate customer',
      purpose: 'Return a suspended or inactive customer to active.',
      from: ['suspended', 'inactive'],
      target: 'active',
      invalidStatus: 'active',
      invalidNote: 'The customer is already active (no-op); explained, no submit',
      submitLabel: 'Reactivate customer',
      toast: 'Customer reactivated',
      description: 'The status returns to Active.',
      consequence:
        'Accounts can be opened again and active accounts can be used. Frozen and closed accounts stay as they are.',
      rules: ['BR-CUS-04', 'BR-ACC-05'],
      acceptance: ['Frozen and closed accounts are unchanged after success'],
    }),
  );
  BM.screen(
    statusDialog({
      id: 'CUS-D5',
      name: 'Deactivate customer',
      purpose: 'Make a customer with no open account inactive.',
      from: ['active'],
      target: 'inactive',
      invalidStatus: 'suspended',
      invalidNote: 'Suspended to inactive is not allowed; explains reactivating first',
      extraStates: ['blocked-open-accounts', 'blocked-no-account-access'],
      extraNotes: {
        'blocked-open-accounts':
          'CUSTOMER_HAS_OPEN_ACCOUNTS; open accounts are listed when the role has accounts.view',
        'blocked-no-account-access':
          'Same rejection for a role without accounts.view: no list and no account data',
      },
      submitLabel: 'Deactivate customer',
      variant: 'destructive',
      toast: 'Customer deactivated',
      description: 'Possible only when every account is closed.',
      consequence:
        'The customer cannot take part in financial operations or open accounts. The record and its history are kept; customers are never deleted.',
      onSubmit(form, current) {
        const data = BM.data;
        const id = current.params.id || data.example.customer.id;
        if (!data.accounts.some((a) => a.customerId === id && a.status !== 'closed')) return true;
        BM.navigate(
          'CUS-D5',
          Object.assign({}, current.params, { state: 'blocked-open-accounts' }),
        );
        return false;
      },
      data: ['Account (only with accounts.view): accountNumber, status, balanceMinor'],
      interaction: [
        'The blocked view appears when the server rejects the request; open accounts are then fetched only with accounts.view',
      ],
      api: ['API-13', 'API-14'],
      rules: ['BR-CUS-03', 'BR-CUS-04', 'BR-CON-02', 'BR-RBAC-08'],
      acceptance: [
        'With an active or frozen account the status does not change and the blocked view is shown',
        'Account numbers and balances are shown only with accounts.view',
      ],
    }),
  );
})();
