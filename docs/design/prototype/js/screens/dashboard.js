/* Overview (DSH-01). Every element follows BR-RPT-05: without its permission it is
   absent and its request is not sent. */
/* global window */
(function () {
  const BM = window.BM;
  const ui = BM.ui;
  const e = BM.esc;
  const ranges = ['7', '30', '90'];

  const quickActions = (ctx) =>
    [
      ['Deposit', 'arrow-down-to-line', 'TXN-D1', ['transactions.deposit', 'accounts.view']],
      ['Withdraw', 'arrow-up-from-line', 'TXN-D2', ['transactions.withdraw', 'accounts.view']],
      ['Transfer', 'arrow-left-right', 'TXN-D3', ['transactions.transfer', 'accounts.view']],
      ['New customer', 'user-plus', 'CUS-D1', ['customers.create']],
      ['Open account', 'wallet', 'ACC-D1', ['accounts.create', 'customers.view']],
    ]
      .filter(([, , , keys]) => ctx.can(...keys))
      .map(([label, icon, go, keys], i) =>
        ui.button({
          label,
          icon,
          go,
          variant: i === 0 && keys[0].startsWith('transactions') ? 'primary' : 'secondary',
        }),
      );

  const balanceCards = (ctx, totals) =>
    [
      ctx.can('accounts.view') &&
        ui.statCard({
          label: 'Total customer balances',
          icon: 'landmark',
          value: BM.formatMoney(totals.totalBalanceMinor),
          caption: 'All accounts, as of now',
        }),
      ctx.can('customers.view') &&
        ui.statCard({
          label: 'Customers',
          icon: 'users',
          value: BM.formatCount(totals.customers.total),
          caption: 'All statuses, as of now',
        }),
      ctx.can('accounts.view') &&
        ui.statCard({
          label: 'Active accounts',
          icon: 'wallet',
          value: BM.formatCount(totals.activeAccounts),
          caption: 'Frozen and closed accounts are not counted',
        }),
    ].filter(Boolean);

  const todayCards = (today) =>
    [
      ['Deposits today', 'arrow-down-to-line', today.deposits, 'deposit', ''],
      ['Withdrawals today', 'arrow-up-from-line', today.withdrawals, 'withdrawal', ''],
      [
        'Transfers today',
        'arrow-left-right',
        today.transfers,
        'transfer',
        ' · between internal accounts',
      ],
    ].map(([label, icon, item, noun, suffix]) =>
      ui.statCard({
        label,
        icon,
        value: BM.formatMoney(item.amountMinor),
        caption: `${BM.formatCount(item.count)} ${noun}${item.count === 1 ? '' : 's'}${suffix}`,
      }),
    );

  const rangeTabs = (range) =>
    ui.tabs({
      label: 'Activity range',
      items: ranges.map((value) => ({
        label: `${value} days`,
        go: 'DSH-01',
        params: { range: value },
        current: value === range,
      })),
    });

  const chartCard = (ctx, range) => {
    let body;
    if (ctx.state === 'partial-error') {
      body = ui.errorState({ title: 'Activity could not be loaded', headingLevel: 3 });
    } else if (ctx.state === 'empty') {
      body = ui.emptyState({
        icon: 'chart-column',
        headingLevel: 3,
        title: 'No activity in this period',
        text: 'Deposits, withdrawals, and transfers appear here once they are recorded.',
      });
    } else {
      body = ui.barChart({
        title: `Daily transaction amounts, last ${range} days`,
        series: [
          { key: 'deposits', label: 'Deposits', tone: 'deposit' },
          { key: 'withdrawals', label: 'Withdrawals', tone: 'withdrawal' },
          { key: 'transfers', label: 'Transfers', tone: 'transfer' },
        ],
        points: ctx.data.days.slice(-Number(range)).map((day) => ({
          label: BM.formatDate(day.date + 'T12:00:00Z').slice(0, 6),
          values: {
            deposits: day.deposits.amountMinor,
            withdrawals: day.withdrawals.amountMinor,
            transfers: day.transfers.amountMinor,
          },
        })),
        format: (n) => BM.formatMoney(n),
      });
    }
    return ui.card({
      title: 'Transaction activity',
      caption: 'Daily amounts by business date (Asia/Jerusalem)',
      body: rangeTabs(range) + body,
    });
  };

  const customerCard = (ctx, totals) => {
    const { byStatus, total } = totals.customers;
    return ui.card({
      title: 'Customers by status',
      caption: 'As of now',
      body: total
        ? ui.distribution(
            [
              ['Active', byStatus.active, 'success'],
              ['Suspended', byStatus.suspended, 'warning'],
              ['Inactive', byStatus.inactive, 'neutral'],
            ].map(([label, value, tone]) => ({
              label,
              value,
              tone,
              display: BM.formatCount(value),
            })),
            'Customers by status',
          )
        : '<p class="muted">No customers yet.</p>',
    });
  };

  /* Not part of API-40..42: shown only in its own state, for the owner to decide. */
  const proposedCard = (ctx) => {
    const count = (key, value) => ctx.data.accounts.filter((a) => a[key] === value).length;
    const items = (key, list) =>
      list.map(([value, label, tone]) => ({
        label,
        tone,
        value: count(key, value),
        display: BM.formatCount(count(key, value)),
      }));
    return ui.card({
      title: 'Account distribution',
      body:
        ui.badge('Proposed, not in the approved API', 'warning', 'triangle-alert') +
        '<p class="muted">By status</p>' +
        ui.distribution(
          items('status', [
            ['active', 'Active', 'success'],
            ['frozen', 'Frozen', 'info'],
            ['closed', 'Closed', 'neutral'],
          ]),
          'Accounts by status',
        ) +
        '<p class="muted">By type</p>' +
        ui.distribution(
          items('accountType', [
            ['current', 'Current', 'primary'],
            ['savings', 'Savings', 'info'],
          ]),
          'Accounts by type',
        ),
    });
  };

  const accountsCell = (t) => {
    if (t.type === 'transfer') {
      return `<span class="cell">${ui.mono(t.source.accountNumber)}<span class="cell__meta">to ${ui.mono(t.destination.accountNumber)}</span></span>`;
    }
    const account = t.source || t.destination;
    return `<span class="cell">${ui.mono(account.accountNumber)}<span class="cell__meta">${t.source ? 'Source' : 'Destination'}</span></span>`;
  };

  const recentCard = (ctx) => {
    const rows = ctx.state === 'empty' ? [] : ctx.data.transactions.slice(0, 10);
    const body = rows.length
      ? ui.table({
          caption: 'Recent transactions',
          columns: [
            { label: 'Transaction', render: (t) => ui.mono(t.transactionNumber) },
            { label: 'Type', render: (t) => ui.status('transaction', t.type) },
            { label: 'Accounts', render: accountsCell },
            { label: 'Amount', num: true, render: (t) => ui.money(t.amountMinor) },
            { label: 'Date and time', render: (t) => e(BM.formatDateTime(t.createdAt)) },
            { label: 'Employee', priority: 2, render: (t) => e(BM.fullName(t.performedBy)) },
          ],
          rows,
          card: (t) => ({
            title: ui.mono(t.transactionNumber),
            badgeHtml: ui.status('transaction', t.type),
            fields: [
              ['Accounts', accountsCell(t)],
              ['Amount', ui.money(t.amountMinor)],
              ['Date and time', e(BM.formatDateTime(t.createdAt))],
              ['Employee', e(BM.fullName(t.performedBy))],
            ],
          }),
          rowGo: (t) => ({
            go: 'TXN-02',
            params: { id: t.id },
            label: `Open transaction ${t.transactionNumber}`,
          }),
        })
      : ui.emptyState({
          icon: 'receipt-text',
          headingLevel: 3,
          title: 'No transactions yet',
          text: 'The latest transactions appear here.',
        });
    return ui.card({
      title: 'Recent transactions',
      flush: rows.length > 0,
      actionsHtml: rows.length ? ui.link({ label: 'View all transactions', go: 'TXN-01' }) : '',
      body,
    });
  };

  const loading = (ctx) => {
    const stats = ['accounts.view', 'customers.view', 'accounts.view'].filter((k) => ctx.can(k));
    const money = ctx.can('transactions.view');
    return `<div class="stack stack--lg">${stats.length ? ui.skeleton('stats', stats.length) : ''}${money ? ui.skeleton('stats', 3) + ui.skeleton('chart') + ui.skeleton('table', 6) : ''}</div>`;
  };

  const render = (ctx) => {
    const range = ranges.includes(ctx.params.range) ? ctx.params.range : '30';
    const actions = quickActions(ctx);
    const header =
      ui.pageHeader({
        title: 'Overview',
        subtitle: `Figures as of ${BM.formatDateTime(ctx.data.now)} (Asia/Jerusalem)`,
      }) +
      (actions.length
        ? `<nav class="quick-actions" aria-label="Quick actions">${actions.join('')}</nav>`
        : '');

    if (ctx.state === 'loading') return header + loading(ctx);
    if (ctx.state === 'error') {
      return (
        header + ui.card({ body: ui.errorState({ title: 'The overview could not be loaded' }) })
      );
    }

    const totals =
      ctx.state === 'empty'
        ? {
            totalBalanceMinor: 0,
            activeAccounts: 0,
            customers: { total: 0, byStatus: { active: 0, suspended: 0, inactive: 0 } },
            today: {
              deposits: { count: 0, amountMinor: 0 },
              withdrawals: { count: 0, amountMinor: 0 },
              transfers: { count: 0, amountMinor: 0 },
            },
          }
        : ctx.data.totals();
    const money = ctx.can('transactions.view');
    const outOfRange = ctx.state === 'out-of-range';
    const cards = balanceCards(ctx, totals);
    const summary = outOfRange
      ? ui.alert({
          tone: 'danger',
          live: true,
          title: 'Summary figures cannot be calculated',
          text: 'A total is outside the supported range, so no figure is shown. Report this to an administrator. Request ID req_7f3k29qa.',
        })
      : (cards.length
          ? `<section class="grid grid--stats" aria-label="Current figures">${cards.join('')}</section>`
          : '') +
        (money
          ? `<section class="grid grid--stats" aria-label="Today's activity">${todayCards(totals.today).join('')}</section>`
          : '');

    const side = [];
    if (ctx.can('customers.view') && !outOfRange) side.push(customerCard(ctx, totals));
    if (ctx.state === 'proposed-distribution' && ctx.can('accounts.view')) {
      side.push(proposedCard(ctx));
    }
    let middle = '';
    if (money && side.length) {
      middle = `<div class="split">${chartCard(ctx, range)}<div class="stack">${side.join('')}</div></div>`;
    } else if (money) {
      middle = chartCard(ctx, range);
    } else if (side.length) {
      middle = `<div class="grid grid--2">${side.join('')}</div>`;
    }
    const body = summary + middle + (money ? recentCard(ctx) : '');

    return (
      header +
      (body
        ? `<div class="stack stack--lg stagger">${body}</div>`
        : ui.card({
            body: ui.emptyState({
              icon: 'layout-dashboard',
              title: 'Nothing to summarize for your role',
              text: 'Your role can open this page but includes no figures. Use the navigation to continue.',
            }),
          }))
    );
  };

  BM.screen({
    id: 'DSH-01',
    name: 'Overview',
    area: 'Dashboard',
    route: '/',
    nav: 'DSH-01',
    breadcrumbs: [['Overview', 'DSH-01']],
    permissions: ['dashboard.view'],
    width: 'wide',
    states: [
      'default',
      'loading',
      'empty',
      'error',
      'partial-error',
      'out-of-range',
      'proposed-distribution',
    ],
    stateNotes: {
      default: 'All permitted elements from stored data.',
      loading: 'Skeletons shaped like the permitted elements.',
      empty: 'No records: zero figures and explained empty chart and list.',
      error: 'Nothing could be loaded: retry and request ID.',
      'partial-error': 'The activity series failed; the other elements stay usable.',
      'out-of-range': 'AGGREGATE_OUT_OF_RANGE on the summary: no figure is shown or approximated.',
      'proposed-distribution':
        'PROPOSED only: account distribution is not provided by API-40 to API-42.',
    },
    render,
    spec: {
      purpose: 'Show the current position and today’s activity, limited to what the role may see.',
      entry: 'Landing page after sign-in with dashboard.view, or the Overview navigation item.',
      anatomy: [
        'Page header with the load time',
        'Quick actions',
        'Current figures: total balances, customers, active accounts',
        'Today: deposits, withdrawals, transfers (separate)',
        'Activity chart with 7, 30, and 90 day range, and its data table',
        'Customers by status',
        'Recent transactions with a link to all',
      ],
      hierarchy: 'Total balances and current figures, then today, then trend and recent records.',
      layout: {
        desktop:
          'Three figure cards per row; chart with the status card beside it when the content is wide enough; full-width recent table.',
        tablet: 'Cards wrap; chart and status card stack; lower-priority table columns hide.',
        mobile: 'One column; quick actions wrap; recent transactions become records.',
        wide: 'Content grows to the wide maximum; chart takes two thirds beside the status card.',
      },
      components: [
        'PageHeader',
        'QuickActions',
        'StatCard',
        'ActivityChart',
        'Distribution',
        'DataTable',
        'TransactionBadge',
        'Skeleton',
        'ErrorState',
        'EmptyState',
      ],
      data: [
        'Summary: totalBalanceMinor, customers.total and byStatus, activeAccounts, today.deposits/withdrawals/transfers (count, amountMinor); each field optional.',
        'Activity: one entry per business date with deposits, withdrawals, transfers.',
        'Recent: Transaction[] (limit 10): number, type, source, destination, amountMinor, createdAt, performedBy.',
      ],
      actions: [
        'Deposit — transactions.deposit and accounts.view — opens the deposit dialog',
        'Withdraw — transactions.withdraw and accounts.view — opens the withdrawal dialog',
        'Transfer — transactions.transfer and accounts.view — opens the transfer dialog',
        'New customer — customers.create — opens the add-customer dialog',
        'Open account — accounts.create and customers.view — opens the open-account dialog',
        'Choose range — transactions.view — reloads the series for 7, 30, or 90 days',
        'Open a recent transaction — transactions.view — opens its details',
        'View all transactions — transactions.view — opens the list',
      ],
      validation: ['The range is one of 7, 30, 90; any other value falls back to 30.'],
      interaction: [
        'Summary, activity, and recent transactions load and fail independently.',
        'The range lives in the URL.',
        'Blocks enter with a short stagger; reduced motion removes it.',
        'After a completed transaction the figures are refetched.',
      ],
      success: 'Not applicable: read-only; dialogs report their own result.',
      a11y: [
        'The chart is paired with a data table and series differ by pattern as well as colour.',
        'The current range is exposed with aria-current.',
        'Quick actions are a labelled navigation group.',
      ],
      rules: ['BR-RPT-01', 'BR-RPT-02', 'BR-RPT-03', 'BR-RPT-05', 'BR-RPT-06', 'BR-FIN-01'],
      api: ['API-40', 'API-41', 'API-42'],
      acceptance: [
        'Each element appears only with its BR-RPT-05 permission and the grid reflows without gaps.',
        'Without transactions.view neither the activity nor the recent request is sent.',
        'Transfers are never added to deposits or withdrawals.',
        'No figure is hard-coded; all derive from API responses.',
        'Account distribution is not shown unless it is approved and added to the API.',
      ],
    },
    wire: {
      desktop: [
        ['header', 'Overview', ['Deposit', 'Withdraw', 'Transfer', 'New customer', 'Open account']],
        ['stats', ['Total balances', 'Customers', 'Active accounts']],
        ['stats', ['Deposits today', 'Withdrawals today', 'Transfers today']],
        [
          'columns',
          [['chart', 'Transaction activity (7 / 30 / 90 days)']],
          [['panel', 'Customers by status', ['Active', 'Suspended', 'Inactive']]],
        ],
        ['table', ['Transaction', 'Type', 'Accounts', 'Amount', 'Date', 'Employee'], 5],
      ],
      mobile: [
        ['header', 'Overview', ['Quick actions']],
        ['stats', ['Total balances', 'Customers', 'Active accounts']],
        ['stats', ['Deposits today', 'Withdrawals today', 'Transfers today']],
        ['chart', 'Transaction activity'],
        ['panel', 'Customers by status', ['Active', 'Suspended', 'Inactive']],
        ['cards', 3],
      ],
    },
  });
})();
