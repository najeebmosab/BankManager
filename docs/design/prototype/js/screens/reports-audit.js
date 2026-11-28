/* Reports (RPT-01..04) and the read-only audit log (AUD-01, AUD-02). */
/* global window */
(function () {
  const BM = window.BM;
  const esc = BM.esc;

  /* ---------- date range (Asia/Jerusalem business dates, inclusive) ---------- */
  const FROM = '2026-10-29';
  const TO = '2026-11-27';
  /* Customer and account samples change rarely, so their example range is longer. */
  const LONG_FROM = '2026-06-01';
  const day = (iso) => Date.parse(iso + 'T00:00:00Z') / 86400000;
  const rangeError = (from, to, maximum) => {
    if (!from || !to) return maximum ? 'Choose both dates.' : '';
    if (from > to) return 'The end date must not be before the start date.';
    if (maximum && day(to) - day(from) + 1 > maximum) {
      return `Choose a range of at most ${maximum} days.`;
    }
    return '';
  };
  const liveRange = (maximum) => (control) => {
    if (control.name !== 'from' && control.name !== 'to') return;
    const range = control.closest('.date-range');
    const from = range.querySelector('[name="from"]');
    const to = range.querySelector('[name="to"]');
    const message = rangeError(from.value, to.value, maximum);
    to.setAttribute('aria-invalid', message ? 'true' : 'false');
    to.closest('.field').classList.toggle('field--invalid', Boolean(message));
    const slot = to.closest('.field').querySelector('.field__error');
    slot.setAttribute('role', 'alert');
    slot.innerHTML = message
      ? `${BM.ui.icon('circle-alert', 'sm')}<span>${esc(message)}</span>`
      : '';
  };

  const shortDate = (date) => BM.formatDate(date + 'T12:00:00Z').slice(0, 6);
  const fullDate = (date) => BM.formatDate(date + 'T12:00:00Z');
  const period = (from = FROM) => `${fullDate(from)} to ${fullDate(TO)}`;
  const periodDays = (data) => data.days.filter((d) => d.date >= FROM && d.date <= TO);
  const datesFrom = (from) =>
    Array.from({ length: day(TO) - day(from) + 1 }, (_, i) =>
      new Date((day(from) + i) * 86400000).toISOString().slice(0, 10),
    );
  const total = (days, key) =>
    days.reduce(
      (sum, d) => ({
        count: sum.count + d[key].count,
        amountMinor: sum.amountMinor + d[key].amountMinor,
      }),
      { count: 0, amountMinor: 0 },
    );
  const plural = (n, word) => `${BM.formatCount(n)} ${word}${n === 1 ? '' : 's'}`;
  const asOf = (data) =>
    `As of ${BM.formatDateTime(data.now)} (Asia/Jerusalem). The date range does not change these figures.`;
  const section = (title, caption, body) =>
    `<section class="stack" aria-label="${esc(title)}"><div><h2>${esc(title)}</h2><p class="muted">${esc(caption)}</p></div>${body}</section>`;
  const grid = (cards) => `<div class="grid grid--stats">${cards.join('')}</div>`;

  /* ---------- report page frame ---------- */
  const reportTabs = [
    ['RPT-01', 'Financial'],
    ['RPT-02', 'Customers'],
    ['RPT-03', 'Accounts'],
    ['RPT-04', 'Employee activity'],
  ];
  const frame = (ctx, id, content, start = FROM) => {
    const { ui } = ctx;
    const state = ctx.state;
    let from = start;
    let error = '';
    if (state === 'range-too-long') from = '2025-10-01';
    if (state === 'range-invalid') from = '2026-12-15';
    if (state === 'range-too-long' || state === 'range-invalid') error = rangeError(from, TO, 366);
    const head = `${ui.pageHeader({ title: 'Reports', subtitle: 'Calculated from stored records. Dates are Asia/Jerusalem business dates; both ends are included.' })}${ui.tabs(
      {
        label: 'Report type',
        items: reportTabs.map(([go, label]) => ({ go, label, current: go === id })),
      },
    )}${ui.filterBar({ dateRange: { from, to: TO, error }, updating: state === 'updating' })}`;
    let body;
    if (error)
      body = ui.card({
        body: ui.emptyState({
          icon: 'calendar',
          title: 'Correct the date range',
          text: 'No report is requested until the range is valid.',
        }),
      });
    else if (state === 'loading')
      body = ui.skeleton('stats', 4) + ui.skeleton(id === 'RPT-04' ? 'table' : 'chart', 8);
    else if (state === 'error')
      body = ui.card({ body: ui.errorState({ title: 'The report could not be loaded' }) });
    else if (state === 'out-of-range')
      body = ui.card({
        body: ui.errorState({
          title: 'Totals are too large to report exactly',
          text: 'A total for this report is outside the range that can be calculated exactly, so no approximate figure is shown. Try a shorter date range. (AGGREGATE_OUT_OF_RANGE)',
        }),
      });
    else body = content();
    return `<div class="stack stack--lg">${head}${body}</div>`;
  };

  const reportStates = [
    'default',
    'loading',
    'updating',
    'empty',
    'range-too-long',
    'range-invalid',
    'error',
    'out-of-range',
  ];
  const reportNotes = (empty) => ({
    default: 'Report for the last 30 business dates',
    loading: 'Skeletons matching the final layout',
    updating: 'Previous figures stay visible, marked as updating',
    empty,
    'range-too-long': 'More than 366 days: field error, no request',
    'range-invalid': 'From after To: field error, no request',
    error: 'Error state with retry and request ID',
    'out-of-range': 'AGGREGATE_OUT_OF_RANGE: no approximate figure',
  });
  const report = (o) =>
    BM.screen({
      id: o.id,
      name: o.name,
      area: 'Reports',
      route: o.route,
      nav: 'RPT-01',
      breadcrumbs: [['Reports', 'RPT-01'], [o.crumb]],
      permissions: ['reports.view'],
      width: 'wide',
      states: reportStates,
      stateNotes: reportNotes(o.empty),
      render: (ctx) => frame(ctx, o.id, () => o.content(ctx), o.from),
      onInput: liveRange(366),
      spec: Object.assign(
        {
          entry: 'Sidebar item Reports, then the report tab.',
          anatomy: ['Page header', 'Report tabs', 'Date range', 'Report sections'],
          layout: {
            desktop: 'Stat cards in a row; charts and tables full width.',
            tablet: 'Stat cards wrap.',
            mobile:
              'Date range behind the Filters disclosure; cards stack; tables scroll in their region or become records.',
            wide: 'Wide page limit.',
          },
          validation: [
            'From and To are required business dates, From on or before To.',
            'At most 366 days, inclusive.',
          ],
          success: 'Not applicable: read-only. There is no export.',
          interaction: [
            'The range is kept in the URL and shared between tabs.',
            'A range change keeps previous figures marked as updating.',
          ],
        },
        o.spec,
      ),
      wire: o.wire,
    });
  const reportWire = (blocks) => {
    const head = [
      ['header', 'Reports', []],
      ['tabs', ['Financial', 'Customers', 'Accounts', 'Employees']],
      ['filters', ['From', 'To']],
    ];
    return { desktop: head.concat(blocks), mobile: head.concat(blocks) };
  };

  /* ---------- RPT-01 financial ---------- */
  report({
    id: 'RPT-01',
    name: 'Financial report',
    crumb: 'Financial',
    route: '/reports',
    empty:
      'No transactions in the period: zero totals and an explanation; current balances still shown',
    content(ctx) {
      const { ui, data } = ctx;
      const empty = ctx.state === 'empty';
      const days = periodDays(data);
      const zero = { count: 0, amountMinor: 0 };
      const deposits = empty ? zero : total(days, 'deposits');
      const withdrawals = empty ? zero : total(days, 'withdrawals');
      const transfers = empty ? zero : total(days, 'transfers');
      const stat = (label, icon, value, caption) =>
        ui.statCard({ label, icon, value: BM.formatMoney(value), caption });
      const volume = section(
        'Activity in the period',
        period(),
        grid([
          stat(
            'Deposits',
            'arrow-down-to-line',
            deposits.amountMinor,
            plural(deposits.count, 'deposit'),
          ),
          stat(
            'Withdrawals',
            'arrow-up-from-line',
            withdrawals.amountMinor,
            plural(withdrawals.count, 'withdrawal'),
          ),
          stat(
            'Net external flow',
            'trending-up',
            deposits.amountMinor - withdrawals.amountMinor,
            'Deposits minus withdrawals',
          ),
          stat(
            'Transfer volume',
            'arrow-left-right',
            transfers.amountMinor,
            `${plural(transfers.count, 'transfer')}. Internal: not a deposit or withdrawal`,
          ),
        ]),
      );
      const chart = (title, caption, series) =>
        ui.card({
          title,
          caption,
          body: ui.barChart({
            title,
            series,
            points: days.map((d) => ({
              label: shortDate(d.date),
              values: Object.fromEntries(series.map((s) => [s.key, d[s.key + 's'].amountMinor])),
            })),
            format: (n) => BM.formatMoney(n),
          }),
        });
      const charts = empty
        ? ui.card({
            body: ui.emptyState({
              icon: 'chart-column',
              title: 'No transactions in this period',
              text: 'Choose another date range to see daily activity.',
            }),
          })
        : chart('Daily deposits and withdrawals', 'Amount per business date', [
            { key: 'deposit', label: 'Deposits', tone: 'deposit' },
            { key: 'withdrawal', label: 'Withdrawals', tone: 'withdrawal' },
          ]) +
          chart('Daily transfer volume', 'Internal movements between accounts', [
            { key: 'transfer', label: 'Transfers', tone: 'transfer' },
          ]);
      const balance = section(
        'Current balances',
        asOf(data),
        grid([
          stat(
            'Total customer balances',
            'landmark',
            data.totals().totalBalanceMinor,
            'A point-in-time total, not activity in the period',
          ),
        ]),
      );
      return volume + charts + balance;
    },
    spec: {
      purpose: 'Show money flows in a period and, separately, the current total balance.',
      hierarchy: 'Period flows, then daily trend, then current balance.',
      components: ['PageHeader', 'Tabs', 'DateRange', 'StatCard', 'BarChart', 'ChartTable'],
      data: [
        'period, deposits, withdrawals, netExternalFlowMinor, transfers, daily[], currentTotalBalanceMinor, asOf',
      ],
      actions: [
        'Change range — reports.view — reloads',
        'View as table — reports.view — shows chart values',
      ],
      a11y: ['Every chart has a table alternative.', 'Series differ by pattern as well as colour.'],
      rules: ['BR-RPT-01', 'BR-RPT-02', 'BR-RPT-03', 'BR-RPT-04', 'BR-RPT-06', 'BR-LIM-03'],
      api: ['API-43'],
      acceptance: [
        'Transfers are never added to deposits or withdrawals.',
        'Balances carry an as-of time and sit apart from period volume.',
        'A 367-day range is rejected with a field error.',
        'AGGREGATE_OUT_OF_RANGE shows no figures.',
      ],
    },
    wire: reportWire([
      ['stats', ['Deposits', 'Withdrawals', 'Net flow', 'Transfers']],
      ['chart', 'Daily deposits and withdrawals'],
      ['chart', 'Daily transfer volume'],
      ['stats', ['Total balances (as of now)']],
    ]),
  });

  /* ---------- RPT-02 customers ---------- */
  report({
    id: 'RPT-02',
    name: 'Customer statistics',
    from: LONG_FROM,
    crumb: 'Customers',
    route: '/reports?report=customers',
    empty: 'No new customers in the period; current status counts still shown',
    content(ctx) {
      const { ui, data } = ctx;
      const empty = ctx.state === 'empty';
      const points = datesFrom(LONG_FROM).map((date) => ({
        label: shortDate(date),
        values: {
          deposit: data.customers.filter((c) => c.createdAt.slice(0, 10) === date).length,
        },
      }));
      const count = empty ? 0 : points.reduce((sum, p) => sum + p.values.deposit, 0);
      const added = section(
        'New customers in the period',
        period(LONG_FROM),
        grid([
          ui.statCard({
            label: 'New customers',
            icon: 'user-plus',
            value: BM.formatCount(count),
            caption: 'By creation date',
          }),
        ]) +
          (count
            ? ui.card({
                title: 'New customers per day',
                body: ui.barChart({
                  title: 'New customers per day',
                  series: [{ key: 'deposit', label: 'New customers', tone: 'deposit' }],
                  points,
                  format: (n) => BM.formatCount(n),
                }),
              })
            : ui.card({
                body: ui.emptyState({
                  icon: 'users',
                  title: 'No new customers in this period',
                  text: 'Choose another date range.',
                }),
              })),
      );
      const totals = data.totals().customers;
      const item = (label, key, tone) => ({
        label,
        value: totals.byStatus[key],
        display: BM.formatCount(totals.byStatus[key]),
        tone,
      });
      const current = section(
        'Customers by current status',
        asOf(data),
        ui.card({
          title: `${plural(totals.total, 'customer')} in total`,
          body: ui.distribution(
            [
              item('Active', 'active', 'success'),
              item('Suspended', 'suspended', 'warning'),
              item('Inactive', 'inactive', 'neutral'),
            ],
            'Customers by status',
          ),
        }),
      );
      return added + current;
    },
    spec: {
      purpose: 'Show new customers in a period and the current status breakdown.',
      hierarchy: 'New customers, then current status.',
      components: ['Tabs', 'DateRange', 'StatCard', 'BarChart', 'Distribution'],
      data: ['period, currentByStatus, newCustomers { total, daily[] }, asOf'],
      actions: ['Change range — reports.view — reloads'],
      a11y: [
        'The chart has a table alternative.',
        'The distribution lists each value and share as text.',
      ],
      rules: ['BR-RPT-01', 'BR-RPT-03', 'BR-RPT-04'],
      api: ['API-44'],
      acceptance: [
        'Current status counts are labelled with asOf.',
        'No customer personal data appears.',
      ],
    },
    wire: reportWire([
      ['stats', ['New customers']],
      ['chart', 'New customers per day'],
      ['panel', 'By current status', ['Active', 'Suspended', 'Inactive']],
    ]),
  });

  /* ---------- RPT-03 accounts ---------- */
  report({
    id: 'RPT-03',
    name: 'Account statistics',
    from: LONG_FROM,
    crumb: 'Accounts',
    route: '/reports?report=accounts',
    empty: 'No accounts opened or closed in the period; current figures still shown',
    content(ctx) {
      const { ui, data } = ctx;
      const empty = ctx.state === 'empty';
      const inPeriod = (iso) => iso && iso.slice(0, 10) >= LONG_FROM && iso.slice(0, 10) <= TO;
      const opened = empty ? 0 : data.accounts.filter((a) => inPeriod(a.createdAt)).length;
      const closed = empty ? 0 : data.accounts.filter((a) => inPeriod(a.closedAt)).length;
      const activity = section(
        'Opened and closed in the period',
        period(LONG_FROM),
        grid([
          ui.statCard({
            label: 'Accounts opened',
            icon: 'plus',
            value: BM.formatCount(opened),
            caption: 'By creation date',
          }),
          ui.statCard({
            label: 'Accounts closed',
            icon: 'circle-minus',
            value: BM.formatCount(closed),
            caption: 'By closing date',
          }),
        ]) +
          (opened || closed
            ? ''
            : ui.alert({ text: 'No account was opened or closed in this period.' })),
      );
      const types = [
        ['current', 'Current', 'primary'],
        ['savings', 'Savings', 'info'],
      ];
      const statuses = ['active', 'frozen', 'closed'];
      const of = (type) => data.accounts.filter((a) => a.accountType === type);
      const countTable = ui.table({
        caption: 'Accounts by type and status',
        columns: [
          { label: 'Type', render: (r) => r[1] },
          ...statuses.map((s) => ({
            label: s[0].toUpperCase() + s.slice(1),
            num: true,
            render: (r) => BM.formatCount(of(r[0]).filter((a) => a.status === s).length),
          })),
          { label: 'Total', num: true, render: (r) => BM.formatCount(of(r[0]).length) },
        ],
        rows: types,
      });
      const balances = types.map(([type, label, tone]) => {
        const value = of(type).reduce((sum, a) => sum + a.balanceMinor, 0);
        return { label, value, tone, display: BM.formatMoney(value) };
      });
      const current = section(
        'Current accounts and balances',
        asOf(data),
        countTable +
          ui.card({
            title: 'Current balance by account type',
            body: ui.distribution(balances, 'Balance by account type'),
          }),
      );
      return activity + current;
    },
    spec: {
      purpose: 'Show account openings and closures in a period and the current mix and balances.',
      hierarchy: 'Period activity, then current counts, then balances.',
      components: ['Tabs', 'DateRange', 'StatCard', 'DataTable', 'Distribution'],
      data: ['period, currentByTypeAndStatus, currentBalanceByTypeMinor, opened, closed, asOf'],
      actions: ['Change range — reports.view — reloads'],
      a11y: ['Counts are in a table; the balance distribution is also listed as text.'],
      rules: ['BR-RPT-01', 'BR-RPT-03', 'BR-RPT-04', 'BR-RPT-06'],
      api: ['API-45'],
      acceptance: [
        'Current figures carry asOf and ignore the range.',
        'No historical balance is shown.',
      ],
    },
    wire: reportWire([
      ['stats', ['Opened', 'Closed']],
      ['table', ['Type', 'Active', 'Frozen', 'Closed', 'Total'], 2],
      ['panel', 'Current balance by type', ['Current', 'Savings']],
    ]),
  });

  /* ---------- RPT-04 employee activity ---------- */
  report({
    id: 'RPT-04',
    name: 'Employee activity',
    crumb: 'Employee activity',
    route: '/reports?report=employees',
    empty: 'No employee performed a transaction in the period',
    content(ctx) {
      const { ui, data } = ctx;
      if (ctx.state === 'empty')
        return ui.card({
          body: ui.emptyState({
            icon: 'briefcase',
            title: 'No employee activity in this period',
            text: 'Only employees with at least one transaction are listed. Choose another date range.',
          }),
        });
      const map = new Map();
      data.transactions
        .filter((t) => t.createdAt.slice(0, 10) >= FROM && t.createdAt.slice(0, 10) <= TO)
        .forEach((t) => {
          const id = t.performedBy.id;
          if (!map.has(id)) {
            const zero = () => ({ count: 0, amountMinor: 0 });
            map.set(id, {
              employee: t.performedBy,
              deposit: zero(),
              withdrawal: zero(),
              transfer: zero(),
            });
          }
          const bucket = map.get(id)[t.type];
          bucket.count += 1;
          bucket.amountMinor += t.amountMinor;
        });
      const rows = [...map.values()].sort((a, b) =>
        a.employee.lastName.localeCompare(b.employee.lastName),
      );
      const cell = (bucket) =>
        `<div class="cell">${ui.money(bucket.amountMinor)}<span class="cell__meta">${esc(plural(bucket.count, 'transaction'))}</span></div>`;
      return section(
        'Transactions performed in the period',
        `${period()}. Employees with at least one transaction.`,
        ui.table({
          caption: 'Employee activity',
          columns: [
            {
              label: 'Employee',
              sort: 'lastName',
              sortDir: 'asc',
              render: (r) => esc(BM.fullName(r.employee)),
            },
            {
              label: 'Number',
              sort: 'employeeNumber',
              render: (r) => ui.mono(r.employee.employeeNumber),
            },
            { label: 'Deposits', num: true, render: (r) => cell(r.deposit) },
            { label: 'Withdrawals', num: true, render: (r) => cell(r.withdrawal) },
            { label: 'Transfers', num: true, render: (r) => cell(r.transfer) },
          ],
          rows,
        }) + ui.pagination({ page: 1, pageSize: 20, total: rows.length }),
      );
    },
    spec: {
      purpose: 'Show how many transactions, and what amounts, each employee performed in a period.',
      hierarchy: 'Employee, then the three activity types.',
      components: ['Tabs', 'DateRange', 'DataTable', 'Pagination'],
      data: [
        'Paginated: employee { id, employeeNumber, firstName, lastName }, deposits, withdrawals, transfers (count, amountMinor)',
      ],
      actions: [
        'Sort by last name or employee number — reports.view',
        'Change page — reports.view',
      ],
      a11y: ['Amounts and counts are text in table cells.'],
      rules: ['BR-RPT-02', 'BR-RPT-03', 'BR-RPT-06'],
      api: ['API-46'],
      acceptance: [
        'Default sort is last name ascending.',
        'Only lastName and employeeNumber are sortable.',
        'No employee field beyond the reference is shown.',
        'reports.view alone is sufficient (OI-06).',
      ],
    },
    wire: {
      desktop: [
        ['header', 'Reports', []],
        ['tabs', ['Financial', 'Customers', 'Accounts', 'Employees']],
        ['filters', ['From', 'To']],
        ['table', ['Employee', 'Number', 'Deposits', 'Withdrawals', 'Transfers'], 4],
        ['text', 'Pagination'],
      ],
      mobile: [
        ['header', 'Reports', []],
        ['tabs', ['Financial', 'Customers', 'Accounts', 'Employees']],
        ['filters', ['From', 'To']],
        ['cards', 4],
      ],
    },
  });

  /* ---------- audit log ---------- */
  const entityTypes = [
    'Customer',
    'Account',
    'Transaction',
    'Employee',
    'Role',
    'Session',
    'settings',
  ];
  const entityLabel = (type) => (type === 'settings' ? 'Settings' : type);
  const actions = [
    'auth.login.succeeded',
    'auth.login.failed',
    'auth.logout',
    'auth.refresh.reuse_detected',
    'auth.password.changed',
    'auth.password.reset_requested',
    'auth.password.reset',
    'auth.account.activated',
    'profile.updated',
    'customer.created',
    'customer.updated',
    'customer.status_changed',
    'account.opened',
    'account.frozen',
    'account.unfrozen',
    'account.closed',
    'transaction.deposit',
    'transaction.withdrawal',
    'transaction.transfer',
    'employee.created',
    'employee.updated',
    'employee.status_changed',
    'employee.role_changed',
    'role.created',
    'role.updated',
    'role.deleted',
    'settings.updated',
  ];
  const actor = (entry) =>
    entry.employee
      ? esc(BM.fullName(entry.employee))
      : BM.ui.badge('Unauthenticated', 'neutral', 'circle-help');

  BM.screen({
    id: 'AUD-01',
    name: 'Audit log',
    area: 'Audit',
    route: '/audit-logs',
    nav: 'AUD-01',
    breadcrumbs: [['Audit Logs', 'AUD-01']],
    permissions: ['auditLogs.view'],
    width: 'wide',
    states: [
      'default',
      'loading',
      'updating',
      'by-employee',
      'no-results',
      'range-invalid',
      'error',
    ],
    stateNotes: {
      default: 'Newest events first',
      loading: 'Skeleton rows',
      updating: 'Previous rows marked as updating',
      'by-employee': 'Filtered to one employee, chosen from an event; removable chip',
      'no-results': 'Filters match nothing; offers to clear them',
      'range-invalid': 'From after To: field error, no request',
      error:
        'Error state with retry and request ID. A no-data state is not expected: signing in is itself recorded',
    },
    render(ctx) {
      const { ui, data } = ctx;
      const state = ctx.state;
      const canPick = ctx.can('employees.view');
      const employee =
        data.employees.find((e) => e.id === ctx.params.employeeId) ||
        (state === 'by-employee' ? data.employees[5] : null);
      const filtered = state === 'no-results' || state === 'updating';
      const invalid = state === 'range-invalid';
      const chips = [];
      if (filtered) chips.push('Entity: Role');
      if (employee) chips.push(`Employee: ${BM.fullName(employee)}`);
      const head = `${ui.pageHeader({ title: 'Audit Logs', subtitle: 'Read-only history of sensitive actions. Times and dates are Asia/Jerusalem.' })}${ui.filterBar(
        {
          filters: [
            {
              name: 'entityType',
              label: 'Entity type',
              value: filtered ? 'Role' : '',
              options: [['', 'All entity types'], ...entityTypes.map((t) => [t, entityLabel(t)])],
            },
            {
              name: 'action',
              label: 'Action',
              value: '',
              options: [['', 'All actions'], ...actions.map((a) => [a, a])],
            },
            canPick && {
              name: 'employeeId',
              label: 'Employee',
              value: employee ? employee.id : '',
              options: [
                ['', 'All employees'],
                ...data.employees.map((e) => [e.id, `${BM.fullName(e)} (${e.employeeNumber})`]),
              ],
            },
          ].filter(Boolean),
          dateRange: {
            from: invalid ? '2026-12-15' : '',
            to: invalid ? TO : '',
            error: invalid ? rangeError('2026-12-15', TO) : '',
          },
          chips,
          updating: state === 'updating',
        },
      )}`;
      if (invalid)
        return `<div class="stack">${head}${ui.card({ body: ui.emptyState({ icon: 'calendar', title: 'Correct the date range', text: 'No request is sent until the range is valid.' }) })}</div>`;
      const listState = ui.listState(state, { noun: 'Audit events' });
      if (listState) return `<div class="stack">${head}${listState}</div>`;
      const rows = data.audit.filter((a) => !employee || a.employee?.id === employee.id);
      const table = ui.table({
        caption: 'Audit events',
        columns: [
          {
            label: 'Time',
            sort: 'createdAt',
            sortDir: 'desc',
            render: (a) => `<span class="nowrap">${esc(BM.formatDateTime(a.createdAt))}</span>`,
          },
          {
            label: 'Action',
            /* Narrow cards break the code after a dot or underscore, not inside a word. */
            render: (a) => ui.mono(a.action).replace(/[._]/g, '$&<wbr>'),
          },
          { label: 'Employee', render: actor },
          { label: 'Entity type', render: (a) => esc(entityLabel(a.entityType)) },
          {
            label: 'Entity ID',
            priority: 3,
            render: (a) =>
              a.entityType === 'settings'
                ? '<span class="muted">—</span>'
                : `<span class="wide-value">${ui.mono(a.entityId)}</span>`,
          },
          {
            label: 'Fields changed',
            num: true,
            priority: 2,
            render: (a) => String(Object.keys(a.changes || {}).length),
          },
        ],
        rows,
        rowGo: (a) => ({
          go: 'AUD-02',
          params: { id: a.id },
          label: `View ${a.action}, ${BM.formatDateTime(a.createdAt)}`,
        }),
      });
      return `<div class="stack">${head}${table}${ui.pagination({ page: 1, pageSize: 20, total: rows.length })}</div>`;
    },
    onInput: liveRange(0),
    spec: {
      purpose: 'Review who did what, to which record, and when.',
      entry: 'Sidebar item Audit Logs.',
      anatomy: [
        'Page header',
        'Filters and active chips',
        'Event table or record list',
        'Pagination',
      ],
      hierarchy: 'Time and action, then actor and entity.',
      layout: {
        desktop: 'Full-width table; entity ID shows on wide containers.',
        tablet: 'Entity ID and field count hide.',
        mobile: 'Filters behind a disclosure; record cards.',
        wide: 'All columns.',
      },
      components: ['PageHeader', 'FilterBar', 'DateRange', 'DataTable', 'Pagination'],
      data: [
        'AuditLog: id, employee (EmployeeRef or null), action, entityType, entityId, changes, requestId, createdAt',
      ],
      actions: ['View entry — auditLogs.view — AUD-02', 'Filter — auditLogs.view — reloads'],
      validation: [
        'From on or before To; either may be empty.',
        'entityId is sent only together with entityType.',
      ],
      interaction: [
        'Sort by createdAt only.',
        'The employee select exists only with employees.view and is filled from the employee list (first 100). Without it, the employee filter is set from an event (its EmployeeRef) and removed with its chip; no extra permission is used.',
        'There are no row actions, edits, deletions, or export.',
      ],
      success: 'Not applicable: read-only.',
      a11y: [
        'A missing employee is stated as text with an icon.',
        'Row links name the action and time.',
      ],
      rules: ['BR-AUD-02', 'BR-AUD-03', 'BR-AUD-04', 'BR-AUD-05', 'BR-RBAC-10', 'BR-RPT-03'],
      api: ['API-47', 'API-28'],
      acceptance: [
        'The action filter lists exactly the BR-AUD-02 catalog.',
        'Without employees.view no employee request is sent.',
        'A null employee shows as unauthenticated.',
      ],
    },
    wire: {
      desktop: [
        ['header', 'Audit Logs', []],
        ['filters', ['Entity type', 'Action', 'Employee', 'From', 'To']],
        ['table', ['Time', 'Action', 'Employee', 'Entity', 'Entity ID', 'Fields'], 8],
        ['text', 'Pagination'],
      ],
      mobile: [
        ['header', 'Audit Logs', []],
        ['filters', ['Filters']],
        ['cards', 4],
      ],
    },
  });

  BM.screen({
    id: 'AUD-02',
    name: 'Audit entry details',
    area: 'Audit',
    kind: 'dialog',
    parent: 'AUD-01',
    nav: 'AUD-01',
    route: 'dialog on /audit-logs',
    permissions: ['auditLogs.view'],
    states: ['default', 'redacted', 'unauthenticated', 'no-changes'],
    stateNotes: {
      default: 'Entry with before and after values',
      redacted: 'Personal fields shown as changed without values',
      unauthenticated: 'No employee: the event happened without a signed-in employee',
      'no-changes': 'Event that records no field changes',
    },
    dialog(ctx) {
      const { ui, data } = ctx;
      const byAction = (action) => data.audit.find((a) => a.action === action);
      const forced = {
        redacted: 'customer.updated',
        unauthenticated: 'auth.login.failed',
        'no-changes': 'auth.login.succeeded',
      }[ctx.state];
      const entry = forced
        ? byAction(forced)
        : data.audit.find((a) => a.id === ctx.params.id) || byAction('employee.role_changed');
      return {
        size: 'lg',
        title: 'Audit entry',
        body:
          ui.details([
            ['Action', ui.mono(entry.action)],
            ['Time (Asia/Jerusalem)', ui.text(BM.formatDateTime(entry.createdAt))],
            [
              'Employee',
              entry.employee
                ? `${esc(BM.fullName(entry.employee))} · ${ui.mono(entry.employee.employeeNumber)}`
                : 'Unauthenticated event: no signed-in employee',
            ],
            ['Entity type', ui.text(entityLabel(entry.entityType))],
            [
              'Entity ID',
              entry.entityType === 'settings'
                ? 'Not applicable'
                : ui.copyable(entry.entityId, 'entity ID'),
            ],
            ['Request ID', ui.copyable(entry.requestId, 'request ID')],
          ]) +
          '<h3>Changes</h3>' +
          ui.diff(entry.changes),
        footer:
          ui.cancelButton('Close') +
          (entry.employee
            ? ui.button({
                label: 'Show events by this employee',
                icon: 'filter',
                go: 'AUD-01',
                goState: 'by-employee',
                params: { employeeId: entry.employee.id },
              })
            : ''),
      };
    },
    spec: {
      purpose: 'Show one audit entry with its safe change summary.',
      entry: 'Row in the audit log.',
      anatomy: ['Title', 'Event facts', 'Change comparison', 'Close and employee filter'],
      hierarchy: 'Action and actor, then changes.',
      layout: {
        desktop: '800px dialog with a three-column comparison.',
        tablet: 'Same dialog within the viewport.',
        mobile: 'Full-screen dialog; the comparison wraps.',
        wide: 'Same dialog.',
      },
      components: ['Dialog', 'DescriptionList', 'ChangeDiff'],
      data: ['The AuditLog item already returned by the list; there is no single-entry endpoint'],
      actions: [
        'Show events by this employee — auditLogs.view — AUD-01 filtered by employeeId',
        'Copy entity or request ID — auditLogs.view',
      ],
      validation: [],
      interaction: ['Opens from loaded list data, so it has no loading or error state of its own.'],
      success: 'Not applicable: read-only.',
      a11y: [
        'The comparison is a table with Field, Before, and After headers.',
        'Redacted values are explained in text.',
      ],
      rules: ['BR-AUD-03', 'BR-AUD-04', 'BR-AUD-05'],
      api: ['API-47'],
      acceptance: [
        '[REDACTED] fields never show a value.',
        'A null employee is described as unauthenticated.',
        'No edit or delete control exists.',
      ],
    },
    wire: {
      desktop: [
        [
          'dialog',
          'lg',
          'Audit entry',
          [
            ['panel', 'Event', ['Action', 'Time', 'Employee', 'Entity', 'Request ID']],
            ['table', ['Field', 'Before', 'After'], 3],
          ],
          ['Close', 'Events by employee'],
        ],
      ],
      mobile: [
        [
          'dialog',
          'lg',
          'Audit entry',
          [
            ['panel', 'Event', ['Action', 'Time', 'Employee']],
            ['table', ['Field', 'Before', 'After'], 3],
          ],
          ['Close'],
        ],
      ],
    },
  });
})();
