/* global window */
(function () {
  const BM = window.BM;
  const ui = BM.ui;
  const e = BM.esc;
  const records = BM.records;

  /* ---------- account data ---------- */
  const accountFor = (ctx) => {
    const { data } = ctx;
    const found = data.accountById(ctx.params.account) || data.accountById(ctx.params.id);
    if (found) return found;
    const route = records.route();
    const state = route.state || ctx.state;
    const { example } = data;
    if (route.id === 'ACC-D3' || state === 'blocked-frozen' || state === 'frozen') {
      return example.frozenAccount;
    }
    if (route.id === 'ACC-D4') {
      if (state === 'blocked-balance') return example.account;
      return state === 'invalid-transition' ? example.closedAccount : example.zeroAccount;
    }
    if (state === 'closed') return example.closedAccount;
    if (state === 'long-content') {
      return Object.assign(
        {},
        data.accounts.find((a) => a.customerId === data.customers[24].id),
        {
          balanceMinor: 1000000000,
        },
      );
    }
    if (state === 'customer-suspended') {
      return data.accounts.find((a) => a.customerId === example.suspendedCustomer.id);
    }
    return example.account;
  };
  const typeLabel = (a) => records.label(a.accountType);
  const subjectOf = (ctx, a, status = a.status) =>
    ui.subject(
      a.accountNumber,
      `${e(typeLabel(a))} account${ctx.can('customers.view') ? ' · ' + e(BM.fullName(a.customer)) : ''} · Balance ${ui.money(a.balanceMinor)}`,
      ui.status('account', status),
    );

  /* ---------- ACC-01 list ---------- */
  const moneyOps = [
    ['transactions.deposit', 'Deposit', 'arrow-down-to-line', 'TXN-D1'],
    ['transactions.withdraw', 'Withdraw', 'arrow-up-from-line', 'TXN-D2'],
    ['transactions.transfer', 'Transfer', 'arrow-left-right', 'TXN-D3'],
  ];
  const heldMoneyOps = (ctx) =>
    ctx.can('accounts.view') ? moneyOps.filter(([key]) => ctx.can(key)) : [];
  /* The Account DTO has no customer status; it is known only through customers.view. */
  const customerStatus = (ctx, a) =>
    ctx.can('customers.view') ? ctx.data.customerById(a.customerId).status : null;
  const usable = (status) => status === null || status === 'active';

  const lifecycle = (ctx, a) =>
    [
      a.status === 'active' &&
        ctx.can('accounts.freeze') && { label: 'Freeze', icon: 'snowflake', go: 'ACC-D2' },
      a.status === 'frozen' &&
        ctx.can('accounts.unfreeze') && { label: 'Unfreeze', icon: 'sun', go: 'ACC-D3' },
      a.status === 'active' &&
        ctx.can('accounts.close') && {
          label: 'Close account',
          icon: 'ban',
          go: 'ACC-D4',
          danger: true,
        },
    ].filter(Boolean);

  const rowActions = (ctx, a) => [
    { label: 'View details', icon: 'wallet', go: 'ACC-02', params: { id: a.id } },
    /* API-16 returns no customer status, so the list does not depend on it (Q-01). */
    ...(a.status === 'active'
      ? heldMoneyOps(ctx).map(([, label, icon, go]) => ({
          label,
          icon,
          go,
          params: { account: a.id },
        }))
      : []),
    ...lifecycle(ctx, a).map((item) => Object.assign({ params: { id: a.id } }, item)),
  ];

  BM.screen({
    id: 'ACC-01',
    name: 'Account list',
    area: 'Accounts',
    route: '/accounts',
    nav: 'ACC-01',
    breadcrumbs: [['Accounts', 'ACC-01']],
    permissions: ['accounts.view'],
    states: ['default', 'customer-filtered', 'loading', 'empty', 'no-results', 'error', 'updating'],
    stateNotes: {
      default: 'First page, newest accounts first',
      'customer-filtered': 'Filtered by one customer (customerId), shown as a removable chip',
      loading: 'Table skeleton below the filter bar',
      empty: 'No accounts exist; the open action needs accounts.create and customers.view',
      'no-results': 'Search or filters match nothing; offers to clear them',
      error: 'List request failed; retry and request ID',
      updating: 'A filter changed: previous rows stay visible and are marked as updating',
    },
    width: 'wide',
    render(ctx) {
      const { state, data } = ctx;
      const named = ctx.can('customers.view');
      const create =
        ctx.can('accounts.create', 'customers.view') &&
        ui.button({ label: 'Open account', icon: 'plus', variant: 'primary', go: 'ACC-D1' });
      const header = ui.pageHeader({
        title: 'Accounts',
        subtitle: 'Current and savings accounts in Israeli new shekel (ILS).',
        actions: [create],
      });
      const filtered = state === 'no-results' || state === 'updating';
      const holder = data.example.customer;
      const chips = filtered ? ['Status: Frozen'] : [];
      if (state === 'customer-filtered') {
        chips.push(
          named ? `Customer: ${BM.fullName(holder)} (${holder.customerNumber})` : 'Customer filter',
        );
      }
      const filters = ui.filterBar({
        search: {
          label: 'Search by account number',
          placeholder: 'Account number',
          value: state === 'no-results' ? 'ACC-NOMATCH' : '',
        },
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
          {
            name: 'accountType',
            label: 'Type',
            value: '',
            options: [
              ['', 'All types'],
              ['current', 'Current'],
              ['savings', 'Savings'],
            ],
          },
        ],
        chips,
        updating: state === 'updating',
      });
      const other = ui.listState(state, {
        noun: 'Accounts',
        icon: 'wallet',
        createHtml: create || undefined,
        emptyText: create
          ? 'Open the first account for an active customer.'
          : 'Accounts appear here after an employee with permission opens them.',
      });
      if (other) {
        return `<div class="stack">${header}${state === 'empty' ? '' : filters}${other}</div>`;
      }
      let all = [...data.accounts].sort((a, b) => (a.createdAt < b.createdAt ? 1 : -1));
      if (state === 'customer-filtered') all = all.filter((a) => a.customerId === holder.id);
      const holderCell = (a) =>
        `<span class="cell"><span class="ca-name">${e(BM.fullName(a.customer))}</span><span class="cell__meta">${e(a.customer.customerNumber)}</span></span>`;
      const table = ui.table({
        caption: 'Accounts',
        columns: [
          { label: 'Account', sort: 'accountNumber', render: (a) => ui.mono(a.accountNumber) },
          named && { label: 'Customer', render: holderCell },
          { label: 'Type', priority: 2, render: (a) => e(typeLabel(a)) },
          { label: 'Status', render: (a) => ui.status('account', a.status) },
          {
            label: 'Opened',
            sort: 'createdAt',
            sortDir: 'desc',
            priority: 2,
            render: (a) => records.date(a.createdAt),
          },
          {
            label: 'Balance',
            sort: 'balanceMinor',
            num: true,
            render: (a) => ui.money(a.balanceMinor),
          },
        ].filter(Boolean),
        rows: all.slice(0, 20),
        rowGo: (a) => ({
          go: 'ACC-02',
          params: { id: a.id },
          label: `Open account ${a.accountNumber}`,
        }),
        actions: (a) => rowActions(ctx, a),
        card: (a) => ({
          title: ui.mono(a.accountNumber),
          badgeHtml: ui.status('account', a.status),
          fields: [
            ['Balance', ui.money(a.balanceMinor)],
            named && ['Customer', e(BM.fullName(a.customer))],
            ['Type', e(typeLabel(a))],
            ['Opened', records.date(a.createdAt)],
          ].filter(Boolean),
        }),
      });
      return `<div class="stack">${header}${filters}${table}${ui.pagination({ page: 1, pageSize: 20, total: all.length })}</div>`;
    },
    spec: {
      purpose: 'Find accounts and start account work.',
      entry: 'Sidebar item Accounts or the breadcrumb of an account.',
      anatomy: [
        'Page header with Open account',
        'Filter bar: account number search, status, type, customer chip',
        'Account table (record list on narrow screens)',
        'Pagination',
      ],
      hierarchy: 'Account number and holder, then status and balance.',
      layout: {
        desktop: 'Filters in one row; balance right aligned in the last column.',
        tablet: 'Type and opened columns hide first.',
        mobile: 'Filters behind a Filters button; records lead with number, status, and balance.',
        wide: 'All columns within the wide page width.',
      },
      components: ['PageHeader', 'FilterBar', 'DataTable', 'StatusBadge', 'Money', 'Pagination'],
      data: [
        'Account: id, accountNumber, customer (only with customers.view), accountType, balanceMinor, status, createdAt',
      ],
      actions: [
        'Open account — accounts.create and customers.view — opens ACC-D1',
        'Open row — accounts.view — opens ACC-02',
        'Deposit, Withdraw, Transfer — matching transactions permission and accounts.view, active account — opens TXN-D1 to D3; the list has no customer status, so the server decides CUSTOMER_NOT_ACTIVE (Q-01)',
        'Freeze, Unfreeze, Close — accounts.freeze, unfreeze, close — opens ACC-D2 to D4 for the matching status',
      ],
      validation: ['search is at most 100 characters'],
      interaction: [
        'Search (account number), status, type, customerId, sort (createdAt, accountNumber, balanceMinor), order, and page live in the URL',
        'A filter change returns to page 1 and keeps previous rows marked as updating',
        'The customerId filter arrives from links; there is no customer picker in the filter bar',
      ],
      success: 'Not applicable: read-only list.',
      a11y: ['Sortable headers are buttons with aria-sort', 'Row link name includes the number'],
      rules: ['BR-ACC-01', 'BR-ACC-06', 'BR-RBAC-08'],
      api: ['API-16'],
      acceptance: [
        'The customer column is absent without customers.view',
        'No money action appears for a frozen or closed account',
        'No date filter is offered, because API-16 has none',
        'The largest balance (ILS 10,000,000.00) does not break the 320 px layout',
      ],
    },
    wire: {
      desktop: [
        ['header', 'Accounts', ['Open account']],
        ['filters', ['Account number', 'Status', 'Type']],
        ['table', ['Account', 'Customer', 'Type', 'Status', 'Opened', 'Balance'], 8],
        ['text', 'Pagination'],
      ],
      mobile: [
        ['header', 'Accounts', ['Open account']],
        ['filters', ['Account number', 'Filters']],
        ['cards', 4],
        ['text', 'Pagination'],
      ],
    },
  });

  /* ---------- details and history ---------- */
  const unavailableReason = (a, status) => {
    if (a.status === 'frozen') {
      return {
        tone: 'info',
        title: 'This account is frozen',
        text: 'No deposit, withdrawal, or transfer is possible. It must be unfrozen before it can be used, emptied, or closed.',
      };
    }
    if (a.status === 'closed') {
      return {
        tone: 'info',
        title: 'This account is closed',
        text: 'Closure is permanent: the account cannot be reopened, frozen, or used. Its history is kept.',
      };
    }
    if (!usable(status)) {
      return {
        tone: 'warning',
        title: `The account holder is ${status}`,
        text:
          status === 'suspended'
            ? 'No financial operation is possible until the customer is reactivated. The account itself stays active.'
            : 'No financial operation is possible while the customer is inactive.',
      };
    }
    return null;
  };

  const accountFrame = (ctx, section) => {
    const back = { label: 'Accounts', go: 'ACC-01' };
    const a = accountFor(ctx);
    const params = { id: a.id };
    const status =
      ctx.state === 'customer-inactive' || ctx.state === 'customer-suspended'
        ? ctx.can('customers.view')
          ? ctx.state.slice('customer-'.length)
          : null
        : customerStatus(ctx, a);
    const actions = lifecycle(ctx, a).map((item) =>
      ui.button({ label: item.label, icon: item.icon, go: item.go, params }),
    );
    const header = ui.pageHeader({
      title: a.accountNumber,
      back,
      metaHtml: `${ui.status('account', a.status)}${ui.badge(typeLabel(a) + ' account', 'primary')}`,
      actions,
    });
    const reason = unavailableReason(a, status);
    const ops = heldMoneyOps(ctx);
    let money = '';
    if (ops.length && !reason) {
      money = `<div class="quick-actions">${ops.map(([, label, icon, go]) => ui.button({ label, icon, go, params: { account: a.id } })).join('')}</div>`;
    } else if (ops.length) {
      money = `<p class="muted">${e(ops.map((op) => op[1]).join(', '))}: not available. ${e(reason.title)}.</p>`;
    }
    const closeNote =
      ctx.can('accounts.close') && a.status === 'frozen'
        ? '<p class="muted">Closing is not available while the account is frozen. Unfreeze it first.</p>'
        : '';
    const balance = ui.card({
      title: 'Balance',
      cls: 'ca-balance',
      body: `${ui.money(a.balanceMinor, { size: 'xl' })}<p class="muted">Israeli new shekel (ILS)</p>${money}${closeNote}`,
    });
    const tabs = ui.tabs({
      label: 'Account sections',
      items: [
        { label: 'Details', go: 'ACC-02', params, current: ctx.screen.id !== 'ACC-03' },
        ctx.can('transactions.view') && {
          label: 'Transaction history',
          go: 'ACC-03',
          params,
          current: ctx.screen.id === 'ACC-03',
        },
      ],
    });
    return `<div class="stack">${header}${reason ? ui.alert(reason) : ''}${section(a, balance, tabs, status)}</div>`;
  };

  const detailsSection = (ctx) => (a, balance, tabs, status) => {
    const info = ui.card({
      title: 'Account information',
      body: ui.details([
        ['Account number', ui.copyable(a.accountNumber, 'account number')],
        ['Type', e(typeLabel(a))],
        ['Currency', 'ILS'],
        ['Status', ui.status('account', a.status)],
        ['Opened', records.dateTime(a.createdAt)],
        ['Last updated', records.dateTime(a.updatedAt)],
        a.closedAt && ['Closed', records.dateTime(a.closedAt)],
      ]),
    });
    const holder = ctx.can('customers.view')
      ? ui.card({
          title: 'Account holder',
          body: ui.details(
            [
              [
                'Customer',
                ui.link({
                  go: 'CUS-02',
                  params: { id: a.customerId },
                  label: BM.fullName(a.customer),
                }),
              ],
              ['Customer number', ui.mono(a.customer.customerNumber)],
              ['Customer status', ui.status('customer', status)],
            ],
            { columns: 1 },
          ),
        })
      : '';
    return `${tabs}<div class="split"><div class="stack">${balance}${info}</div>${holder}</div>`;
  };

  const detailCrumbs = (ctx) => [
    ['Accounts', 'ACC-01'],
    [
      ['loading', 'error', 'not-found'].includes(ctx.state)
        ? 'Account'
        : accountFor(ctx).accountNumber,
      'ACC-02',
    ],
  ];
  const detailLayout = {
    desktop: 'Header and actions, tabs, balance and information beside the account holder.',
    tablet: 'Single column: balance, information, holder.',
    mobile: 'Actions fill the width; balance stays first; the amount scales to its card.',
    wide: 'Content keeps a readable width.',
  };
  const detailWire = (content) => ({
    desktop: [
      ['header', 'Account number', ['Freeze', 'Close account']],
      ['tabs', ['Details', 'Transaction history']],
      ...content,
    ],
    mobile: [
      ['header', 'Account number', ['Freeze', 'Close account']],
      ['tabs', ['Details', 'History']],
      ...content.flatMap((block) =>
        block[0] === 'table'
          ? [['cards', 3]]
          : block[0] === 'columns'
            ? [...block[1], ...block[2]]
            : [block],
      ),
    ],
  });

  BM.screen({
    id: 'ACC-02',
    name: 'Account details',
    area: 'Accounts',
    route: '/accounts/:id',
    nav: 'ACC-01',
    breadcrumbs: detailCrumbs,
    permissions: ['accounts.view'],
    states: ['default', 'long-content', 'loading', 'error', 'not-found'],
    stateNotes: {
      default: 'Active account of an active customer with permitted actions',
      'long-content': 'Longest customer name and the maximum balance',
      loading: 'Detail skeleton',
      error: 'Request failed; retry and request ID',
      'not-found': 'ACCOUNT_NOT_FOUND with a link back to the list',
    },
    render(ctx) {
      const back = { label: 'Accounts', go: 'ACC-01' };
      if (ctx.state === 'loading') {
        return `<div class="stack">${ui.pageHeader({ title: 'Account', back })}${ui.skeleton('detail', 6)}</div>`;
      }
      if (ctx.state === 'error') {
        return `<div class="stack">${ui.pageHeader({ title: 'Account', back })}${ui.card({ body: ui.errorState({ title: 'This account could not be loaded' }) })}</div>`;
      }
      if (ctx.state === 'not-found') {
        return ui.card({
          body: ui.emptyState({
            icon: 'file-question',
            headingLevel: 1,
            title: 'Account not found',
            text: 'No account exists at this address.',
            actions: [ui.button({ label: 'Back to accounts', variant: 'primary', go: 'ACC-01' })],
          }),
        });
      }
      return accountFrame(ctx, detailsSection(ctx));
    },
    spec: {
      purpose: 'See the balance and status of one account and act on it.',
      entry: 'A row of the account list, a customer profile, or a transaction.',
      anatomy: [
        'Back link and header: account number, status, type, lifecycle actions',
        'Reason banner when money actions are unavailable',
        'Section tabs',
        'Balance card with money actions',
        'Account information card',
        'Account holder card (customers.view)',
      ],
      hierarchy: 'Account number and status, then balance, then actions and information.',
      layout: detailLayout,
      components: ['PageHeader', 'StatusBadge', 'Alert', 'Tabs', 'Card', 'Money', 'Details'],
      data: ['Account: all DTO fields', 'Customer status from API-10, only with customers.view'],
      actions: [
        'Deposit, Withdraw, Transfer — matching transactions permission and accounts.view, active account and active customer — opens TXN-D1 to D3 with the account preselected',
        'Freeze — accounts.freeze, active account — opens ACC-D2',
        'Unfreeze — accounts.unfreeze, frozen account — opens ACC-D3',
        'Close account — accounts.close, active account — opens ACC-D4',
        'Open customer — customers.view — opens CUS-02',
      ],
      validation: [],
      interaction: [
        'Unavailable money actions are replaced by a text reason, not by silent disabled buttons',
        'Freeze, unfreeze, and close do not depend on customer status',
        'Without customers.view the holder status is unknown: money actions are offered and the server decides',
      ],
      success: 'Not applicable: read-only. Dialog successes refresh balance and status.',
      a11y: [
        'Balance has a visible heading and currency text',
        'Reasons are readable text next to where the actions would be',
      ],
      rules: ['BR-ACC-05', 'BR-ACC-06', 'BR-ACC-07', 'BR-CUS-05', 'BR-FIN-03', 'BR-RBAC-08'],
      api: ['API-17', 'API-10'],
      acceptance: [
        'No control edits a balance',
        'Money actions appear only for an active account, and for an active customer whenever its status is known (customers.view)',
        'The history tab is absent without transactions.view',
        'No customer data is shown or requested without customers.view',
      ],
    },
    wire: detailWire([
      [
        'columns',
        [
          ['panel', 'Balance', ['Amount (ILS)', 'Deposit · Withdraw · Transfer']],
          ['panel', 'Account information', ['Number', 'Type', 'Currency', 'Status', 'Opened']],
        ],
        [['panel', 'Account holder', ['Customer', 'Number', 'Status']]],
      ],
    ]),
  });

  BM.screen({
    id: 'ACC-03',
    name: 'Account transaction history',
    area: 'Accounts',
    route: '/accounts/:id?section=transactions',
    nav: 'ACC-01',
    breadcrumbs: detailCrumbs,
    permissions: ['accounts.view', 'transactions.view'],
    states: ['default', 'loading', 'empty', 'no-results', 'error', 'updating'],
    stateNotes: {
      default: 'Newest transactions first',
      loading: 'Header and tabs stay; table skeleton',
      empty: 'No money has moved on this account',
      'no-results': 'Filters match nothing; offers to clear them',
      error: 'History request failed; header and tabs stay usable',
      updating: 'Previous rows stay visible and are marked as updating',
    },
    width: 'wide',
    render(ctx) {
      return accountFrame(ctx, (a, balance, tabs) => {
        const filtered = ctx.state === 'no-results' || ctx.state === 'updating';
        const summary = ui.subject(
          'Current balance',
          e(`${typeLabel(a)} account`),
          ui.money(a.balanceMinor, { size: 'strong' }),
        );
        const filters = records.transactionFilters(ctx, filtered);
        const rows = ctx.data.transactions.filter(
          (t) => t.source?.id === a.id || t.destination?.id === a.id,
        );
        const state = ctx.state === 'default' && !rows.length ? 'empty' : ctx.state;
        const other = ui.listState(state, {
          noun: 'Transactions',
          icon: 'receipt-text',
          emptyText: 'No money has moved on this account.',
        });
        const content =
          other ||
          records.transactionTable(
            ctx,
            rows,
            { account: a.id },
            `Transactions of account ${a.accountNumber}`,
          );
        return `${tabs}${summary}${state === 'empty' ? '' : filters}${content}`;
      });
    },
    spec: {
      purpose: 'Review the money movements of one account.',
      entry: 'The Transaction history tab of account details.',
      anatomy: [
        'Account header and tabs',
        'Current balance summary',
        'Type and date filters',
        'Transaction table',
        'Pagination',
      ],
      hierarchy: 'Balance, then type, date, and amount of each transaction.',
      layout: detailLayout,
      components: ['Tabs', 'Subject', 'FilterBar', 'DataTable', 'Money', 'Pagination'],
      data: [
        'Transaction: id, transactionNumber, type, source, destination, amountMinor, performedBy, createdAt',
      ],
      actions: [
        'Open row — transactions.view — opens TXN-02',
        'Other account number — accounts.view — opens ACC-02',
      ],
      validation: ['from and to are Asia/Jerusalem business dates with from not after to'],
      interaction: [
        'Type, dates, sort (createdAt, amountMinor), order, and page live in the URL',
        'A filter change returns to page 1',
      ],
      success: 'Not applicable: read-only.',
      a11y: ['Direction is readable from the From and To columns, not from color'],
      rules: ['BR-RBAC-08', 'BR-FIN-08', 'BR-ACC-06'],
      api: ['API-17', 'API-22', 'API-10'],
      acceptance: [
        'The tab and API-22 are absent without transactions.view',
        'The holder-status reason above the tabs reads API-10 only with customers.view',
        'Closed accounts keep their history',
        'No edit or delete control exists',
      ],
    },
    wire: detailWire([
      ['panel', 'Current balance', ['Amount (ILS)']],
      ['filters', ['Type', 'From', 'To']],
      ['table', ['Number', 'Type', 'From', 'To', 'Employee', 'Date', 'Amount'], 6],
    ]),
  });

  BM.screen({
    id: 'ACC-04',
    name: 'Account unavailable-state explanations',
    area: 'Accounts',
    kind: 'state',
    route: 'on /accounts/:id',
    nav: 'ACC-01',
    breadcrumbs: detailCrumbs,
    permissions: ['accounts.view'],
    states: ['frozen', 'closed', 'customer-suspended', 'customer-inactive'],
    stateNotes: {
      frozen: 'Banner and text replace money actions; unfreeze offered with permission',
      closed: 'Permanent: no actions at all, closing date shown, history kept',
      'customer-suspended':
        'Holder suspended (known only with customers.view): money actions replaced by the reason; lifecycle actions remain',
      'customer-inactive':
        'Holder inactive (known only with customers.view): same treatment as suspended',
    },
    render(ctx) {
      return accountFrame(ctx, detailsSection(ctx));
    },
    spec: {
      purpose: 'Explain why money or lifecycle actions are unavailable on an account.',
      entry: 'Opening a frozen or closed account, or an account of a non-active customer.',
      anatomy: [
        'Header with status and the still-allowed lifecycle actions',
        'Reason banner',
        'Balance card with a one-line reason in place of money actions',
        'Information and holder cards',
      ],
      hierarchy: 'Status and reason before balance.',
      layout: detailLayout,
      components: ['Alert', 'StatusBadge', 'Card', 'Money', 'Details'],
      data: ['Account.status, closedAt; customer status with customers.view'],
      actions: [
        'Unfreeze — accounts.unfreeze, frozen account — opens ACC-D3',
        'Freeze and Close — their permissions, active account of any customer status',
      ],
      validation: [],
      interaction: [
        'Reason priority: account status first, then customer status',
        'Roles without any transactions action permission see no money line',
      ],
      success: 'Not applicable: explanatory state.',
      a11y: ['Reason is text with an icon, never color alone'],
      rules: ['BR-ACC-03', 'BR-ACC-04', 'BR-ACC-05', 'BR-ACC-07', 'BR-CUS-05'],
      api: ['API-17', 'API-10'],
      acceptance: [
        'Each unavailable case shows a text reason',
        'A closed account offers no action',
        'A frozen account does not offer Close and says it must be unfrozen first',
      ],
    },
    wire: detailWire([
      ['alert', 'Why the account cannot be used'],
      [
        'columns',
        [
          ['panel', 'Balance', ['Amount (ILS)', 'Reason instead of money actions']],
          ['panel', 'Account information', ['Number', 'Type', 'Status', 'Closed']],
        ],
        [['panel', 'Account holder', ['Customer', 'Status']]],
      ],
    ]),
  });

  /* ---------- ACC-D1 open account ---------- */
  const customerOption = (c) => `${BM.fullName(c)} · ${c.customerNumber}`;
  const matches = (data, term) => {
    const needle = term.trim().toLowerCase();
    return data.customers.filter(
      (c) =>
        c.status === 'active' &&
        [BM.fullName(c), c.customerNumber, c.nationalId, c.email, c.phone].some((v) =>
          v.toLowerCase().includes(needle),
        ),
    );
  };
  const countText = (n) =>
    n
      ? `${n} active customer${n === 1 ? '' : 's'} match.`
      : 'No active customer matches. Change the search.';

  BM.screen({
    id: 'ACC-D1',
    name: 'Open account',
    area: 'Accounts',
    kind: 'dialog',
    route: 'dialog on /accounts or /customers/:id',
    parent: 'ACC-01',
    nav: 'ACC-01',
    permissions: ['accounts.create', 'customers.view'],
    states: [
      'default',
      'preselected',
      'no-matches',
      'customer-not-active',
      'customer-not-found',
      ...records.serverStates,
      'server-error',
    ],
    stateNotes: Object.assign(
      {
        default: 'Customer search and selection, then account type',
        preselected: 'Opened from a customer profile: the customer is fixed',
        'no-matches': 'Search finds no active customer',
        'customer-not-active':
          'CUSTOMER_NOT_ACTIVE: the customer was suspended or deactivated; choose another',
        'customer-not-found': 'CUSTOMER_NOT_FOUND: search again',
        'server-error': 'Request failed (also IDENTIFIER_GENERATION_FAILED); input kept',
      },
      records.serverNotes,
    ),
    dialog(ctx) {
      const { data, state } = ctx;
      const given = data.customerById(ctx.params.customer);
      const fixed = given || (state !== 'default' && state !== 'no-matches');
      const customer = given || data.example.customer;
      const view = records.feedback(ctx, {
        submitLabel: 'Open account',
        toast: 'Account opened with a balance of ₪0.00',
        success: 'ACC-02',
        checkLabel: 'Check accounts',
      });
      const rejected = state === 'customer-not-active' || state === 'customer-not-found';
      const inactive = given && given.status !== 'active';
      if (inactive || state === 'customer-not-active') {
        view.alertHtml = ui.alert({
          tone: 'danger',
          live: true,
          title: 'This customer is not active',
          text: 'No account was opened. Accounts can be opened only for active customers.',
        });
      }
      if (state === 'customer-not-found') {
        view.alertHtml = ui.alert({
          tone: 'danger',
          live: true,
          title: 'Customer not found',
          text: 'No account was opened. Search for the customer again.',
        });
      }
      if (inactive) {
        return records.blocked({
          title: 'Open account',
          body: `${view.alertHtml}${ui.subject(BM.fullName(given), ui.mono(given.customerNumber), ui.status('customer', given.status))}`,
        });
      }
      const locked = view.busy || state === 'outcome-unknown';
      let picker;
      if (fixed && !rejected) {
        picker = ui.subject(
          BM.fullName(customer),
          ui.mono(customer.customerNumber),
          ui.status('customer', customer.status),
        );
      } else {
        const term = state === 'no-matches' ? 'zz-no-match' : '';
        const found = matches(data, term);
        picker = `${ui.field({ name: 'customerSearch', label: 'Find customer', type: 'search', value: term, max: 100, hint: 'Name, customer number, national ID, email, or phone.' })}${ui.field({ name: 'customerId', label: 'Customer', type: 'select', required: true, placeholder: 'Choose a customer', options: found.map((c) => [c.id, customerOption(c)]) })}<p class="muted" role="status" data-match-count>${e(countText(found.length))}</p>`;
      }
      const type = ui.field({
        name: 'accountType',
        label: 'Account type',
        type: 'select',
        required: true,
        disabled: locked,
        value: fixed ? 'savings' : '',
        placeholder: 'Choose a type',
        options: [
          ['current', 'Current'],
          ['savings', 'Savings'],
        ],
        hint: 'Both types work the same way. No interest.',
      });
      return {
        size: 'md',
        title: 'Open account',
        description: 'The account number is generated. It starts Active with ₪0.00 in ILS.',
        body: `${view.alertHtml}${ui.errorSummary()}${picker}${type}`,
        footer: view.footer,
        form: view.form,
        busy: view.busy,
      };
    },
    onInput(control) {
      if (control.name !== 'customerSearch') return;
      const form = control.form;
      const select = form.querySelector('[name="customerId"]');
      if (!select) return;
      const found = matches(BM.data, control.value);
      const previous = select.value;
      select.innerHTML = `<option value="">Choose a customer</option>${found.map((c) => `<option value="${e(c.id)}">${e(customerOption(c))}</option>`).join('')}`;
      select.value = found.some((c) => c.id === previous) ? previous : '';
      form.querySelector('[data-match-count]').textContent = countText(found.length);
    },
    on: { verify: records.verify },
    spec: {
      purpose: 'Open a current or savings account for an active customer.',
      entry: 'Open account on the account list or on the accounts tab of an active customer.',
      anatomy: [
        'Title and description',
        'Server alert',
        'Customer search and selection, or the fixed customer',
        'Account type',
        'Footer',
      ],
      hierarchy: 'Customer first, then type, then Open account.',
      layout: {
        desktop: 'Medium dialog, one column.',
        tablet: 'Same as desktop.',
        mobile: 'Bottom sheet with scrolling body and reachable footer.',
        wide: 'Same dialog size, centered.',
      },
      components: ['Dialog', 'FormField', 'Select', 'Subject', 'Alert', 'Button'],
      data: [
        'Customer search: API-09 with status=active; CustomerSummary fields',
        'Request: customerId, accountType',
      ],
      actions: [
        'Open account — accounts.create and customers.view — creates the account and opens ACC-02',
      ],
      validation: [
        'Customer is required and must be active',
        'Account type is required: current or savings',
        'No balance, currency, number, or status is ever sent',
      ],
      interaction: [
        'Search is debounced, never placed in the URL, and filters the customer list',
        'Match count is announced',
        'Closing a dirty form asks for confirmation',
        'After an unknown outcome the customer accounts are refetched before sending again',
      ],
      success: 'Toast with the zero balance and the new account details.',
      a11y: ['Search and selection are separately labelled native controls'],
      rules: ['BR-ID-01', 'BR-ACC-01', 'BR-ACC-02', 'BR-CON-02'],
      api: ['API-09', 'API-14', 'API-18'],
      acceptance: [
        'Only active customers can be selected',
        'CUSTOMER_NOT_ACTIVE and CUSTOMER_NOT_FOUND keep the dialog open with a message',
        'The new account shows a balance of 0',
      ],
    },
    wire: {
      desktop: [
        [
          'dialog',
          'md',
          'Open account',
          [['form', ['Find customer', 'Customer', 'Account type'], []]],
          ['Cancel', 'Open account'],
        ],
      ],
      mobile: [
        [
          'dialog',
          'md',
          'Open account',
          [['form', ['Find customer', 'Customer', 'Account type'], []]],
          ['Cancel', 'Open account'],
        ],
      ],
    },
  });

  /* ---------- freeze, unfreeze, close ---------- */
  const invalidTransition = (ctx, a, status, text) =>
    records.blocked({
      title: 'This change is not available',
      body: `${subjectOf(ctx, a, status)}${ui.alert({ tone: 'warning', live: true, title: `Current status: ${records.label(status)}`, text })}`,
    });
  const blockedFrozen = (ctx, a) =>
    records.blocked({
      title: 'A frozen account cannot be closed',
      body: `${subjectOf(ctx, a, 'frozen')}${ui.alert({ tone: 'warning', live: true, title: 'Unfreeze the account first', text: 'Closing needs an Active account with a balance of exactly ₪0.00.' })}`,
      actionHtml: ctx.can('accounts.unfreeze')
        ? ui.button({ label: 'Unfreeze', variant: 'primary', go: 'ACC-D3', params: { id: a.id } })
        : '',
    });
  const blockedBalance = (ctx, a) => {
    const ops = heldMoneyOps(ctx).filter(([key]) => key !== 'transactions.deposit');
    const canEmpty = ops.length && usable(customerStatus(ctx, a));
    return records.blocked({
      title: 'The account cannot be closed yet',
      body: `${subjectOf(ctx, a, 'active')}${ui.alert({ tone: 'warning', live: true, title: 'The balance must be exactly ₪0.00', text: 'The account still holds money.' })}<p>${canEmpty ? 'Withdraw or transfer the whole balance, then close the account.' : 'The balance must first be withdrawn or transferred by an employee with that permission, while the account and its customer are active.'}</p>`,
      actionHtml: canEmpty
        ? ops.map(([, label, , go]) => ui.button({ label, go, params: { account: a.id } })).join('')
        : '',
    });
  };

  const lifecycleDialog = (o) => ({
    id: o.id,
    name: o.name,
    area: 'Accounts',
    kind: 'dialog',
    route: 'dialog on /accounts/:id',
    parent: 'ACC-02',
    nav: 'ACC-01',
    permissions: ['accounts.view', o.permission],
    states: ['default', ...(o.extraStates || []), 'invalid-transition', ...records.serverStates],
    stateNotes: Object.assign(
      { default: o.defaultNote, 'invalid-transition': o.invalidNote },
      o.extraNotes,
      records.serverNotes,
    ),
    dialog(ctx) {
      const a = accountFor(ctx);
      const { state } = ctx;
      if (state === 'invalid-transition') {
        return invalidTransition(ctx, a, o.invalidStatus, o.invalidText);
      }
      if (state === 'blocked-balance') return blockedBalance(ctx, a);
      if (state === 'blocked-frozen') return blockedFrozen(ctx, a);
      if (state === 'default' && a.status !== o.from) {
        if (o.id === 'ACC-D4' && a.status === 'frozen') return blockedFrozen(ctx, a);
        return invalidTransition(ctx, a, a.status, o.invalidText);
      }
      if (state === 'default' && o.id === 'ACC-D4' && a.balanceMinor !== 0) {
        return blockedBalance(ctx, a);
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
        body: `${view.alertHtml}${subjectOf(ctx, a, o.from)}${o.warning ? ui.alert(o.warning) : ''}<p>${e(o.consequence)}</p>`,
        footer: view.footer,
        form: view.form,
        busy: view.busy,
      };
    },
    on: { verify: records.verify },
    spec: {
      purpose: o.purpose,
      entry: `${o.submitLabel} on account details or in a list row menu, offered only for ${o.from} accounts.`,
      anatomy: ['Title', 'Server alert', 'Account summary', 'Consequence', 'Footer'],
      hierarchy: 'Which account, then the consequence, then the confirming action.',
      layout: {
        desktop: 'Small confirmation dialog.',
        tablet: 'Same as desktop.',
        mobile: 'Bottom sheet with a reachable footer.',
        wide: 'Same dialog size, centered.',
      },
      components: ['AlertDialog', 'Subject', 'StatusBadge', 'Money', 'Alert', 'Button'],
      data: ['Account: accountNumber, accountType, balanceMinor, status, customer when permitted'],
      actions: [`${o.submitLabel} — ${o.permission} — ${o.effect}`],
      validation: o.validation,
      interaction: [
        'No request body is sent',
        'Escape and overlay close the dialog except while the request runs',
        'On 409 or an unknown outcome the account is refetched and the dialog reflects the current state',
      ],
      success: `Toast "${o.toast}", updated status and actions.`,
      a11y: ['alertdialog with labelled title and description'],
      rules: o.rules,
      api: o.api,
      acceptance: ['Customer status does not block this change', ...o.acceptance],
    },
    wire: {
      desktop: [
        [
          'dialog',
          'sm',
          o.name,
          [
            ['panel', 'Account', ['Number', 'Balance', 'Status']],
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
            ['panel', 'Account', ['Number', 'Status']],
            ['text', o.consequence],
          ],
          ['Cancel', o.submitLabel],
        ],
      ],
    },
  });

  BM.screen(
    lifecycleDialog({
      id: 'ACC-D2',
      name: 'Freeze account',
      purpose: 'Block every financial operation on an active account.',
      permission: 'accounts.freeze',
      from: 'active',
      submitLabel: 'Freeze account',
      toast: 'Account frozen',
      description: 'The account can be unfrozen later.',
      consequence:
        'No deposit, withdrawal, or transfer will be possible. The balance does not change.',
      effect: 'sets status to frozen',
      defaultNote: 'Confirmation for an active account',
      invalidStatus: 'frozen',
      invalidText: 'Only an active account can be frozen.',
      invalidNote: 'Account already frozen (no-op) or closed; explained, no submit',
      validation: ['Account status must be active'],
      rules: ['BR-ACC-03', 'BR-ACC-07', 'BR-CON-03'],
      api: ['API-19'],
      acceptance: ['A non-active account shows the explanation and no submit control'],
    }),
  );
  BM.screen(
    lifecycleDialog({
      id: 'ACC-D3',
      name: 'Unfreeze account',
      purpose: 'Return a frozen account to active.',
      permission: 'accounts.unfreeze',
      from: 'frozen',
      submitLabel: 'Unfreeze account',
      toast: 'Account unfrozen',
      description: 'The status returns to Active.',
      consequence:
        'The account can be used again when its customer is active. The balance does not change.',
      effect: 'sets status to active',
      defaultNote: 'Confirmation for a frozen account',
      invalidStatus: 'active',
      invalidText: 'Only a frozen account can be unfrozen.',
      invalidNote: 'Account already active (no-op) or closed; explained, no submit',
      validation: ['Account status must be frozen'],
      rules: ['BR-ACC-03', 'BR-ACC-07'],
      api: ['API-20'],
      acceptance: ['A non-frozen account shows the explanation and no submit control'],
    }),
  );
  BM.screen(
    lifecycleDialog({
      id: 'ACC-D4',
      name: 'Close account',
      purpose: 'Permanently close an active account with a zero balance.',
      permission: 'accounts.close',
      from: 'active',
      submitLabel: 'Close account permanently',
      variant: 'destructive',
      toast: 'Account closed',
      description: 'Needs an Active account with a balance of exactly ₪0.00.',
      warning: {
        tone: 'danger',
        title: 'This cannot be undone',
        text: 'A closed account can never be reopened, frozen, or used.',
      },
      consequence: 'The account and its transaction history are kept.',
      effect: 'sets status to closed and closedAt',
      defaultNote: 'Eligible account: permanence warning and confirmation',
      extraStates: ['blocked-balance', 'blocked-frozen'],
      extraNotes: {
        'blocked-balance':
          'ACCOUNT_BALANCE_NOT_ZERO or a known non-zero balance: explanation and permitted ways to empty it',
        'blocked-frozen':
          'Frozen account: must be unfrozen first; Unfreeze offered with permission',
      },
      invalidStatus: 'closed',
      invalidText: 'The account is already closed.',
      invalidNote: 'Already closed; explained, no submit',
      validation: ['Account status must be active', 'Balance must be exactly 0'],
      rules: ['BR-ACC-04', 'BR-ACC-05', 'BR-ACC-06', 'BR-ACC-07', 'BR-CON-03'],
      api: ['API-21', 'API-10'],
      acceptance: [
        'A non-zero or frozen account shows the blocked view and no submit control',
        'The blocked view reads the holder status of this account only (API-10, with customers.view)',
        'The permanence warning is visible before confirmation',
        'A balance received after the dialog opened leads to the blocked view, not a silent failure',
      ],
    }),
  );
})();
