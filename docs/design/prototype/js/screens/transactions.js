/* Transactions: list, details, deposit, withdrawal, transfer, and recovery of an
   unresolved outcome (05 §7, BR-FIN-*, BR-IDM-*, API-23 to API-27). Simulation only. */
/* global window */
(function () {
  const BM = window.BM;
  const { ui, data, esc } = BM;

  const area = 'Transactions';
  const typeLabel = { deposit: 'Deposit', withdrawal: 'Withdrawal', transfer: 'Transfer' };
  const accountLink = (ctx, reference) => {
    if (!reference) return '<span class="muted">—</span>';
    return ctx.can('accounts.view')
      ? ui.link({
          go: 'ACC-02',
          params: { id: reference.id },
          html: ui.mono(reference.accountNumber),
        })
      : ui.mono(reference.accountNumber);
  };
  const operations = [
    {
      key: 'deposit',
      id: 'TXN-D1',
      label: 'Deposit',
      icon: 'arrow-down-to-line',
      permission: 'transactions.deposit',
    },
    {
      key: 'withdrawal',
      id: 'TXN-D2',
      label: 'Withdraw',
      icon: 'arrow-up-from-line',
      permission: 'transactions.withdraw',
    },
    {
      key: 'transfer',
      id: 'TXN-D3',
      label: 'Transfer',
      icon: 'arrow-left-right',
      permission: 'transactions.transfer',
    },
  ];
  const operationButtons = (ctx) =>
    operations
      .filter((o) => ctx.can(o.permission, 'accounts.view'))
      .map((o) =>
        ui.button({
          label: o.label,
          icon: o.icon,
          variant: o.key === 'deposit' ? 'primary' : 'secondary',
          go: o.id,
        }),
      );

  /* ---------- TXN-01 list ---------- */
  BM.screen({
    id: 'TXN-01',
    name: 'Transactions list',
    area,
    route: '/transactions',
    nav: 'TXN-01',
    width: 'wide',
    breadcrumbs: [['Transactions', 'TXN-01']],
    permissions: ['transactions.view'],
    states: ['default', 'loading', 'empty', 'no-results', 'error', 'updating', 'unresolved'],
    stateNotes: {
      default: 'Page of 20 transactions, newest first.',
      loading: 'Table skeleton matching the final rows.',
      empty: 'No transaction exists yet; offers the permitted operation.',
      'no-results': 'Search or filters match nothing; offers to clear them.',
      error: 'Retryable load failure with request ID.',
      updating: 'Filters changed: previous rows stay visible and are marked as updating.',
      unresolved:
        'The signed-in employee has an unresolved operation; the shell warning above the page links to recovery.',
    },
    unresolvedAfter: (state) => (state === 'unresolved' ? true : undefined),
    render(ctx) {
      const { state } = ctx;
      const filtered = state === 'no-results' || state === 'updating';
      const buttons = operationButtons(ctx);
      const header = ui.pageHeader({
        title: 'Transactions',
        subtitle: 'Immutable records. Dates and times are Asia/Jerusalem.',
        actions: buttons,
      });
      const filters = ui.filterBar({
        search: { label: 'Search by transaction number', placeholder: 'Search transaction number' },
        filters: [
          {
            name: 'type',
            label: 'Type',
            value: filtered ? 'withdrawal' : '',
            options: [
              ['', 'All types'],
              ['deposit', 'Deposit'],
              ['withdrawal', 'Withdrawal'],
              ['transfer', 'Transfer'],
            ],
          },
        ],
        dateRange: filtered ? { from: '2026-11-01', to: '2026-11-27' } : {},
        chips: filtered ? ['Type: Withdrawal', '1 Nov 2026 – 27 Nov 2026'] : [],
        updating: state === 'updating',
      });
      const body =
        ui.listState(state, {
          noun: 'Transactions',
          icon: 'arrow-left-right',
          emptyText: buttons.length
            ? 'Records appear here after the first deposit, withdrawal, or transfer.'
            : 'Records appear here after the first operation.',
          createHtml: buttons[0],
        }) ||
        ui.table({
          caption: 'Transactions',
          columns: [
            { label: 'Number', render: (t) => ui.mono(t.transactionNumber) },
            { label: 'Type', render: (t) => ui.status('transaction', t.type) },
            {
              label: 'Source',
              priority: 2,
              render: (t) =>
                t.source ? ui.mono(t.source.accountNumber) : '<span class="muted">Cash</span>',
            },
            {
              label: 'Destination',
              priority: 2,
              render: (t) =>
                t.destination
                  ? ui.mono(t.destination.accountNumber)
                  : '<span class="muted">Cash</span>',
            },
            {
              label: 'Amount',
              num: true,
              sort: 'amountMinor',
              render: (t) => ui.money(t.amountMinor, { tone: 'strong' }),
            },
            { label: 'Employee', priority: 3, render: (t) => esc(BM.fullName(t.performedBy)) },
            {
              label: 'Date',
              sort: 'createdAt',
              sortDir: 'desc',
              render: (t) => `<span class="nowrap">${esc(BM.formatDateTime(t.createdAt))}</span>`,
            },
          ],
          rows: data.transactions.slice(0, 20),
          card: (t) => ({
            title: ui.mono(t.transactionNumber),
            badgeHtml: ui.status('transaction', t.type),
            valueHtml: ui.money(t.amountMinor, { tone: 'strong' }),
            fields: [
              [
                'Source',
                t.source ? ui.mono(t.source.accountNumber) : '<span class="muted">Cash</span>',
              ],
              [
                'Destination',
                t.destination
                  ? ui.mono(t.destination.accountNumber)
                  : '<span class="muted">Cash</span>',
              ],
              ['Employee', esc(BM.fullName(t.performedBy))],
              ['Date', esc(BM.formatDateTime(t.createdAt))],
            ],
          }),
          rowGo: (t) => ({
            go: 'TXN-02',
            params: { id: t.id },
            label: `Open transaction ${t.transactionNumber}`,
          }),
        }) + ui.pagination({ page: 1, pageSize: 20, total: data.transactions.length });
      return header + filters + body;
    },
    spec: {
      purpose: 'Find and review financial records, and start a permitted financial operation.',
      entry: 'Sidebar “Transactions”; dashboard recent transactions.',
      anatomy: [
        'Page header with Deposit, Withdraw, Transfer',
        'Shell warning above the page while an operation is unresolved',
        'Search, type and date filters, active filter chips',
        'Table or record list',
        'Pagination',
      ],
      hierarchy:
        'Operation buttons, then amount and type in each row, then accounts, employee, and time.',
      layout: {
        desktop:
          'All seven columns from 80rem of table width; Employee hides below it, Source and Destination below 62rem.',
        tablet:
          'Number, type, amount, date; hidden values are in the details dialog opened from the row.',
        mobile:
          'Record list showing every column as labelled values; filters behind a Filters button; actions fill the width.',
        wide: 'Content width capped at 112rem and centered.',
      },
      components: [
        'PageHeader',
        'Alert',
        'FilterBar',
        'DateRange',
        'DataTable',
        'StatusBadge',
        'Pagination',
        'EmptyState',
        'ErrorState',
        'LoadingSkeleton',
      ],
      data: [
        'Transaction: transactionNumber, type, source, destination, amountMinor, performedBy, createdAt',
      ],
      actions: [
        'Deposit — transactions.deposit + accounts.view — opens TXN-D1',
        'Withdraw — transactions.withdraw + accounts.view — opens TXN-D2',
        'Transfer — transactions.transfer + accounts.view — opens TXN-D3',
        'Open a row — transactions.view — opens TXN-02',
      ],
      validation: ['Search at most 100 characters', 'From must not be after To (BR-RPT-03)'],
      interaction: [
        'Search is debounced about 300 ms; any filter change returns to page 1',
        'Sort buttons only on Amount and Date (API allowlist); aria-sort reflects the state',
        'Filters, sort, and page live in the URL',
        'Table updates are not animated',
      ],
      success: 'Not applicable: read-only list.',
      a11y: [
        'The row number is a link naming the transaction',
        'Amounts are right-aligned with tabular figures',
        'Type uses icon and text, never colour alone',
      ],
      rules: ['BR-FIN-08', 'BR-RBAC-08', 'BR-IDM-07'],
      api: ['API-23'],
      acceptance: [
        'Operation buttons are absent without both permissions',
        'No edit or delete control exists',
        'At 320px every column value remains readable without page scrolling',
      ],
    },
    wire: {
      desktop: [
        ['header', 'Transactions', ['Deposit', 'Withdraw', 'Transfer']],
        ['filters', ['Search number', 'Type', 'From', 'To']],
        ['table', ['Number', 'Type', 'Source', 'Destination', 'Amount', 'Employee', 'Date'], 10],
      ],
      mobile: [
        ['header', 'Transactions', ['Deposit', 'Withdraw', 'Transfer']],
        ['filters', ['Search number', 'Filters']],
        ['cards', 4],
      ],
    },
  });

  /* ---------- TXN-02 details ---------- */
  BM.screen({
    id: 'TXN-02',
    name: 'Transaction details',
    area,
    kind: 'dialog',
    route: 'dialog on /transactions',
    parent: 'TXN-01',
    nav: 'TXN-01',
    permissions: ['transactions.view'],
    states: ['default', 'loading', 'not-found'],
    stateNotes: {
      default: 'Complete record.',
      loading: 'Skeleton rows inside the dialog.',
      'not-found': 'TRANSACTION_NOT_FOUND message with a close action.',
    },
    dialog(ctx) {
      const t =
        simulated(ctx, ctx.params.id) ||
        data.transactions.find((x) => x.id === ctx.params.id) ||
        data.transactions.find((x) => x.type === 'transfer') ||
        data.transactions[0];
      const close = ui.cancelButton('Close');
      if (ctx.state === 'loading')
        return { size: 'md', title: 'Transaction', body: ui.skeleton('detail', 5), footer: close };
      if (ctx.state === 'not-found')
        return {
          size: 'md',
          title: 'Transaction not found',
          body: ui.emptyState({
            icon: 'file-question',
            headingLevel: 3,
            title: 'This transaction does not exist',
            text: 'The link may be wrong. Search the transaction list by number.',
          }),
          footer: close,
        };
      const snapshots = ctx.can('accounts.view')
        ? Object.entries(t.balanceSnapshots)
            .map(
              ([side, s]) =>
                `<section class="subject"><div><p class="subject__title">${side === 'source' ? 'Source' : 'Destination'} balance</p><p class="subject__meta">Before ${ui.money(s.beforeMinor)} → after ${ui.money(s.afterMinor)}</p></div></section>`,
            )
            .join('')
        : '';
      return {
        size: 'md',
        title: `${typeLabel[t.type]} ${t.transactionNumber}`,
        description: 'Recorded transactions cannot be changed or deleted.',
        body:
          `<div class="review"><div class="review__amount"><span>Amount</span>${ui.money(t.amountMinor, { size: 'xl' })}<span>${esc(t.currency)}</span></div></div>` +
          ui.details(
            [
              ['Type', ui.status('transaction', t.type)],
              t.source && ['Source account', accountLink(ctx, t.source)],
              t.destination && ['Destination account', accountLink(ctx, t.destination)],
              ['Description', esc(t.description)],
              [
                'Performed by',
                `${esc(BM.fullName(t.performedBy))} · ${ui.mono(t.performedBy.employeeNumber)}`,
              ],
              ['Date and time', esc(BM.formatDateTime(t.createdAt))],
              ['Transaction number', ui.copyable(t.transactionNumber, 'transaction number')],
            ],
            { columns: 1 },
          ) +
          snapshots +
          '<p class="field__hint">To correct a mistake, record a new compensating transaction with a clear description.</p>',
        footer: close,
      };
    },
    spec: {
      purpose: 'Show one immutable transaction.',
      entry:
        'Row in the transaction list, account history, customer history, dashboard, or success receipt.',
      anatomy: [
        'Dialog title with type and number',
        'Amount block',
        'Labelled details',
        'Balance snapshots',
        'Correction guidance',
        'Close',
      ],
      hierarchy: 'Amount first, then accounts and description, then performer and time.',
      layout: {
        desktop: '560px dialog.',
        tablet: '560px dialog.',
        mobile: 'Bottom sheet with scrolling body and fixed footer.',
        wide: 'Same dialog width; it does not stretch.',
      },
      components: ['FormDialog', 'ReviewSummary', 'DescriptionList', 'StatusBadge'],
      data: ['Transaction including balanceSnapshots only with accounts.view (OI-07)'],
      actions: ['Open account — accounts.view — ACC-02', 'Copy number — none'],
      validation: [],
      interaction: [
        'Escape and Close return focus to the row link',
        'No edit, delete, or reverse action',
      ],
      success: 'Not applicable: read-only.',
      a11y: [
        'Dialog is labelled by its title and described by the immutability note',
        'Before and after balances are text, not arrows alone',
      ],
      rules: ['BR-FIN-08', 'BR-FIN-09'],
      api: ['API-24'],
      acceptance: [
        'Snapshots are absent for a user without accounts.view',
        'Account numbers are links only with accounts.view',
      ],
    },
    wire: {
      desktop: [
        [
          'dialog',
          'md',
          'Transfer TRX-XXXXXXXX',
          [
            ['stats', ['Amount']],
            ['panel', 'Details', ['Source', 'Destination', 'Description', 'Employee', 'Date']],
            ['panel', 'Balances', ['Source before/after', 'Destination before/after']],
          ],
          ['Close'],
        ],
      ],
      mobile: [
        [
          'dialog',
          'md',
          'Transfer',
          [
            ['stats', ['Amount']],
            ['panel', 'Details', ['Source', 'Destination', 'Description', 'Employee']],
          ],
          ['Close'],
        ],
      ],
    },
  });

  /* ---------- financial workflow ---------- */
  const example = data.example;
  const drafts = {};
  const defaults = (kind) => ({
    source: kind === 'deposit' ? null : example.account.id,
    destination:
      kind === 'withdrawal'
        ? null
        : kind === 'deposit'
          ? example.account.id
          : example.secondAccount.id,
    minor: 125000,
    description:
      kind === 'deposit'
        ? 'Cash deposit at counter'
        : kind === 'withdrawal'
          ? 'Cash withdrawal at counter'
          : 'Transfer to savings',
  });
  const draftOf = (kind) => drafts[kind] || defaults(kind);
  /* Unresolved entries (05 §7). An entry whose request was sent here (Confirm or Retry)
     is recorded for the tab session and survives a reload. States opened by their address
     use entries in page memory, or the example entries. */
  const exampleEntry = (kind, time) => ({ id: kind, kind, draft: defaults(kind), time });
  const pending = exampleEntry('withdrawal', '14:21');
  const held = [];
  const open = () => held.filter((entry) => !entry.released);
  const byId = (id) => held.find((entry) => entry.id === id);
  /* The entry last shown: returning from the history opens the same one. */
  let focusId;
  const sameOperation = (entry, kind, d) =>
    kind === entry.kind &&
    d.minor === entry.draft.minor &&
    ['source', 'destination'].every((side) => (d[side] || null) === (entry.draft[side] || null));
  /* A replacement: same operation, same accounts, same amount (OI-24, decision D-12). */
  const replaces = (kind, d) =>
    (held.length ? open() : [pending]).some((entry) => sameOperation(entry, kind, d));
  const storeKey = 'bm-unresolved';
  const focusKey = 'bm-unresolved-focus';
  const focus = (entry) => {
    focusId = entry.id;
    try {
      window.sessionStorage.setItem(focusKey, entry.id);
    } catch {
      /* storage is optional in the prototype */
    }
  };
  const record = () => {
    const kept = held
      .filter((entry) => entry.recorded)
      .map(({ id, kind, draft, time, released, number }) => ({
        id,
        kind,
        draft,
        time,
        released,
        number,
      }));
    try {
      window.sessionStorage.setItem(storeKey, JSON.stringify(kept));
    } catch {
      /* storage is optional in the prototype */
    }
  };
  const hold = (kind, d) => {
    const id = `${kind}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
    const { source, destination, minor, description } = d;
    const entry = { id, kind, draft: { source, destination, minor, description }, time: '14:30' };
    held.push(entry);
    return entry;
  };
  /* The request of this entry is about to be sent. */
  const send = (entry) => {
    /* Each request has its own simulated transaction number. */
    if (!entry.number) {
      const earlier = held.filter((other) => other.kind === entry.kind && other.number).length;
      entry.number = earlier
        ? numbers[entry.kind].slice(0, -1) + 'ZYXWVTSRQPNMKJHG'[(earlier - 1) % 16]
        : numbers[entry.kind];
    }
    Object.assign(entry, { recorded: true, inFlight: true });
    record();
  };
  const release = (entry) => {
    if (!entry) return;
    Object.assign(entry, { released: true, recorded: true });
    record();
  };
  /* After a reload the recorded entries return, and their replacement block with them. */
  const restore = () => {
    try {
      return JSON.parse(window.sessionStorage.getItem(storeKey)) || [];
    } catch {
      return [];
    }
  };
  restore().forEach((saved) => {
    const entry = { ...saved, recorded: true };
    held.push(entry);
    focusId = entry.id;
    if (!entry.released) drafts[entry.kind] = { ...entry.draft, entry };
  });
  if (held.length) {
    try {
      const last = window.sessionStorage.getItem(focusKey);
      /* An unstored entry last shown leaves no focus, so no other entry stands in. */
      if (last) focusId = byId(last)?.id;
    } catch {
      /* storage is optional in the prototype */
    }
  }
  BM.liveUnresolved = () => (held.length ? open().length > 0 : undefined);

  const accountOption = (ctx, account, side, selected) => {
    const customer = data.customerById(account.customerId);
    /* API-16 returns no customer status: CUSTOMER_NOT_ACTIVE decides (Q-01). */
    const reason = account.status !== 'active' ? `Account ${account.status} — cannot be used` : '';
    const owner = ctx.can('customers.view') ? `${BM.fullName(customer)} · ` : '';
    return `<label class="account-option" data-search-text="${esc(account.accountNumber.toLowerCase())}"><input type="radio" id="${side}-${account.id}" name="${side}" value="${account.id}"${selected === account.id ? ' checked' : ''}${reason ? ' disabled' : ''}><span class="cell"><strong class="mono">${esc(account.accountNumber)}</strong><span class="cell__meta">${esc(owner)}${esc(account.accountType)}</span>${reason ? `<span class="cell__meta account-option__reason">${esc(reason)}</span>` : ''}</span><span class="account-option__end">${ui.money(account.balanceMinor)}${ui.status('account', account.status)}</span></label>`;
  };
  const picker = (ctx, side, label, selected, error) => {
    const first = data.accountById(selected);
    const list = [
      first,
      example.account,
      example.secondAccount,
      example.frozenAccount,
      data.accounts[6],
    ].filter((a, i, all) => a && all.indexOf(a) === i);
    return `<fieldset class="field account-picker" aria-describedby="${side}-error"><legend class="field__label">${esc(label)}</legend><div class="filter-bar__search">${ui.icon('search', 'sm')}<input class="input" type="search" inputmode="text" aria-label="Find ${esc(label.toLowerCase())} by account number" placeholder="Find by account number" data-account-search maxlength="100" autocomplete="off"></div><div class="account-picker__list">${list.map((a) => accountOption(ctx, a, side, selected)).join('')}<p class="account-picker__none muted" role="status" hidden>No account number matches.</p></div><p class="field__error" id="${side}-error">${error ? ui.icon('circle-alert', 'sm') + `<span>${esc(error)}</span>` : ''}</p></fieldset>`;
  };

  const rejections = {
    'insufficient-funds': [
      'Not enough balance',
      'The source account does not have enough balance for this amount. No money moved.',
      'INSUFFICIENT_BALANCE',
    ],
    'account-not-active': [
      'Account is not active',
      'A selected account is frozen or closed. No money moved. A frozen account must be unfrozen first; a closed account cannot be used.',
      'ACCOUNT_NOT_ACTIVE',
    ],
    'customer-not-active': [
      'Customer is not active',
      'The owner of a selected account is suspended or inactive. No money moved.',
      'CUSTOMER_NOT_ACTIVE',
    ],
    'amount-limit': [
      'Amount above the limit',
      'A single operation can be at most ₪1,000,000.00. No money moved.',
      'AMOUNT_EXCEEDS_LIMIT',
    ],
    'balance-limit': [
      'Balance limit reached',
      'The destination account would exceed the maximum balance of ₪10,000,000.00. No money moved.',
      'BALANCE_LIMIT_EXCEEDED',
    ],
    'account-not-found': [
      'Account not found',
      'A selected account no longer exists. No money moved.',
      'ACCOUNT_NOT_FOUND',
    ],
    'same-account': [
      'Choose two different accounts',
      'The source and destination are the same account. No money moved.',
      'SAME_ACCOUNT_TRANSFER',
    ],
    concurrent: [
      'The account changed while processing',
      'Other activity on the account prevented this operation. No money moved. Review it and confirm again.',
      'CONCURRENT_MODIFICATION',
    ],
    'rate-limited': [
      'Too many requests',
      'Wait a few minutes before trying again. No money moved.',
      'RATE_LIMITED',
    ],
    'key-conflict': [
      'This request does not match the original',
      'The server holds a different operation under this request. Do not enter it again until you have found out what was recorded.',
      'IDEMPOTENCY_KEY_CONFLICT',
    ],
  };

  const reviewRows = (ctx, kind, d) => {
    const side = (id) => {
      if (!ctx.can('accounts.view'))
        return '<span class="muted">Shown only with account access</span>';
      const account = data.accountById(id);
      const owner = ctx.can('customers.view')
        ? `<span class="cell__meta">${esc(BM.fullName(data.customerById(account.customerId)))} · ${esc(account.accountType)}</span>`
        : '';
      return `<span class="cell">${ui.mono(account.accountNumber)}${owner}</span>`;
    };
    return [
      ['Operation', ui.status('transaction', kind)],
      d.source && ['From account', side(d.source)],
      kind === 'deposit' && ['From', 'Cash received'],
      d.destination && ['To account', side(d.destination)],
      kind === 'withdrawal' && ['To', 'Cash handed to the customer'],
      ['Currency', 'ILS'],
      ['Description', esc(d.description)],
    ].filter(Boolean);
  };

  const flowSteps = (index) => ui.steps(['Details', 'Review', 'Result'], index);

  /* The record the simulated server returns for an operation of this prototype. */
  const numbers = { deposit: 'TRX-N7PQ4KD2', withdrawal: 'TRX-N8RW5MC3', transfer: 'TRX-N9TX6HB4' };
  const records = {};
  const recordFor = (ctx, kind, d, createdAt = data.now, entry) => {
    const key = entry?.number ? entry.id : kind;
    const snapshot = (id, sign) => {
      const { balanceMinor } = data.accountById(id);
      return { beforeMinor: balanceMinor, afterMinor: balanceMinor + sign * d.minor };
    };
    const reference = (id) =>
      id ? { id, accountNumber: data.accountById(id).accountNumber } : null;
    const balanceSnapshots = {};
    if (d.source) balanceSnapshots.source = snapshot(d.source, -1);
    if (d.destination) balanceSnapshots.destination = snapshot(d.destination, 1);
    records[key] = {
      id: `sim-${key}`,
      transactionNumber: entry?.number || numbers[kind],
      type: kind,
      source: reference(d.source),
      destination: reference(d.destination),
      amountMinor: d.minor,
      currency: 'ILS',
      description: d.description,
      performedBy: ctx.user,
      createdAt,
      balanceSnapshots,
    };
    return records[key];
  };
  const simulated = (ctx, id) => {
    const key = id?.startsWith('sim-') ? id.slice(4) : '';
    if (records[key]) return records[key];
    if (Object.hasOwn(numbers, key)) return recordFor(ctx, key, defaults(key));
    const entry = byId(key);
    return entry?.released ? recordFor(ctx, entry.kind, entry.draft, data.now, entry) : null;
  };

  const receipts = ['success', 'replayed', 'completed-on-retry'];
  const notHeld = (size) => ({
    size,
    static: true,
    title: 'Request not held here',
    description: 'No result can be shown for this address.',
    body: ui.alert({
      tone: 'warning',
      live: true,
      title: 'Check transaction history',
      text: 'Do not enter this operation again. A missing or similar record does not show what happened to a particular request. Ask a supervisor.',
    }),
    footer: ui.button({ label: 'Close', variant: 'primary', attrs: { 'data-close': true } }),
  });
  const financialDialog = (kind, ctx) => {
    let d = draftOf(kind);
    let state = ctx.state;
    const flying = () => state === 'submitting' || state === 'unknown-retrying';
    if (ctx.params.sent) {
      /* The address of a sent request shows that request and nothing else. */
      const own = byId(ctx.params.entry);
      if (own?.kind !== kind) return notHeld(kind === 'transfer' ? 'lg' : 'md');
      d = own.draft;
      if (drafts[kind]?.entry !== own) drafts[kind] = { ...own.draft, entry: own };
      if (own.released) state = receipts.includes(state) ? state : 'success';
      else if (!(flying() && own.inFlight)) state = 'unknown';
    } else if (receipts.includes(state)) {
      /* Opened by its address alone: the example receipt, never a typed or open entry. */
      d = defaults(kind);
    } else {
      /* Typed values lost with the page cannot be reviewed. */
      if (ctx.params.typed && state === 'review' && !drafts[kind]?.typed) state = 'default';
      const sent = drafts[kind]?.entry;
      /* Once confirmed, no navigation returns to an unsent review. */
      if (
        sent &&
        (state === 'review' || (sent.recorded && rejections[state]) || (flying() && !sent.inFlight))
      )
        state = sent.released ? 'success' : 'unknown';
    }
    const noun = typeLabel[kind];
    const verb = { deposit: 'Deposit', withdrawal: 'Withdraw', transfer: 'Transfer' }[kind];
    const size = kind === 'transfer' ? 'lg' : 'md';
    const amount = BM.formatMoney(d.minor);
    /* The replacement check also guards Review, however it was reached (D-12). */
    if (state === 'review' && ctx.unresolved && replaces(kind, d)) state = 'unresolved-match';
    if (state.startsWith('unknown')) {
      const entry = open().find((item) => sameOperation(item, kind, d)) || hold(kind, d);
      focus(entry);
      drafts[kind] = Object.assign(drafts[kind] || { ...d }, { entry });
    }

    if (state === 'unresolved-match') {
      return {
        size,
        static: true,
        title: 'Resolve the earlier operation first',
        description: 'Nothing new has been sent.',
        body:
          flowSteps(1) +
          ui.alert({
            tone: 'warning',
            live: true,
            title: `This matches your unresolved ${noun.toLowerCase()}`,
            text: 'Same operation, accounts, and amount. The earlier one may already have been completed, so it cannot be entered again until it is resolved.',
          }) +
          ui.review({ operation: noun, amountMinor: d.minor, rows: reviewRows(ctx, kind, d) }),
        footer:
          ui.button({
            label: 'Back',
            go: ctx.screen.id,
            goState: 'filled',
            params: { from: ctx.params.from },
          }) + ui.button({ label: 'Resolve it', variant: 'primary', go: 'TXN-03' }),
      };
    }

    if (state === 'review' || state === 'submitting') {
      const busy = state === 'submitting';
      return {
        size,
        busy,
        static: true,
        title: busy ? `Sending ${noun.toLowerCase()}…` : `Review ${noun.toLowerCase()}`,
        description: busy
          ? 'Keep this window open. Do not enter the operation again.'
          : 'Nothing has been sent yet. Check every value.',
        body:
          flowSteps(1) +
          (!busy && ctx.unresolved
            ? ui.alert({
                tone: 'warning',
                title: 'Another operation is still unresolved',
                text: 'Confirm only if this is a separate operation.',
              })
            : '') +
          (busy
            ? `<div data-announce>${ui.alert({
                tone: 'info',
                title: 'Processing',
                text: 'Waiting for the server to confirm the result.',
              })}</div>`
            : '') +
          ui.review({ operation: noun, amountMinor: d.minor, rows: reviewRows(ctx, kind, d) }),
        footer: busy
          ? ui.button({ label: 'Sending…', variant: 'primary', loading: true, disabled: true })
          : ui.button({
              label: 'Back',
              go: ctx.screen.id,
              goState: 'filled',
              params: { from: ctx.params.from },
            }) +
            ui.button({
              label: `${verb} ${amount}`,
              variant: 'primary',
              attrs: { 'data-action': 'confirm' },
            }),
      };
    }

    if (state === 'success' || state === 'replayed' || state === 'completed-on-retry') {
      const record = recordFor(
        ctx,
        kind,
        d,
        data.now,
        ctx.params.sent ? byId(ctx.params.entry) : d.entry,
      );
      return {
        size,
        static: true,
        title: `${noun} completed`,
        body:
          flowSteps(2) +
          `<div class="center stack stack--sm" data-announce><span class="success-mark">${ui.icon('check', 'xl')}</span><p><strong>${esc(noun)} of ${esc(amount)} was recorded.</strong></p><p class="muted">Transaction ${ui.copyable(record.transactionNumber, 'transaction number')}</p></div>` +
          (state === 'replayed'
            ? ui.alert({
                tone: 'info',
                title: 'This is the original result',
                text: 'The server had already completed this request. It was not performed a second time.',
              })
            : '') +
          (state === 'completed-on-retry'
            ? ui.alert({
                tone: 'info',
                title: 'Performed by this retry',
                text: 'The first attempt had not been recorded. This retry performed the operation, once.',
              })
            : '') +
          ui.details(
            [
              ...reviewRows(ctx, kind, d),
              ['Performed by', esc(BM.fullName(ctx.user))],
              ['Date and time', esc(BM.formatDateTime(data.now))],
            ],
            { columns: 1 },
          ),
        footer:
          ui.button({
            label: `New ${noun.toLowerCase()}`,
            go: ctx.screen.id,
            params: { from: ctx.params.from },
            attrs: { 'data-new': true },
          }) +
          (ctx.can('transactions.view')
            ? ui.button({ label: 'View transaction', go: 'TXN-02', params: { id: record.id } })
            : '') +
          ui.button({ label: 'Done', variant: 'primary', attrs: { 'data-close': true } }),
      };
    }

    if (state === 'unknown' || state === 'unknown-retrying' || state === 'unknown-retry-refused') {
      const retrying = state === 'unknown-retrying';
      return {
        size,
        alert: true,
        static: true,
        busy: retrying,
        title: 'Outcome not confirmed',
        description: `The ${noun.toLowerCase()} was sent, but no confirmation arrived. It may or may not have been completed.`,
        body:
          ui.alert({
            tone: 'warning',
            live: true,
            title: 'Do not enter this operation again',
            text: 'Retrying here sends the same request, so it cannot be performed twice. If it was not completed, retrying performs it now. Closing this window keeps the request as unresolved; closing the browser tab loses this record but does not cancel the operation.',
          }) +
          (state === 'unknown-retry-refused'
            ? ui.alert({
                tone: 'warning',
                live: true,
                title: 'The retry was not answered with a result',
                text: 'The server replied “the account changed while processing”. This does not tell whether the first attempt succeeded. The request is still unresolved.',
              })
            : '') +
          '<ol class="resolve-list"><li><strong>Retry safely.</strong> If it already succeeded, you receive the original result; if not, it is performed now, so be ready to complete it with the customer.</li>' +
          (ctx.can('transactions.view')
            ? '<li><strong>Check transaction history</strong> if it helps the customer. It cannot settle this request: keep it whether or not a similar record is there.</li></ol>'
            : '<li>Your role cannot view transaction history, so keep the request until a retry returns a result. Ask an administrator if retries keep failing.</li></ol>') +
          ui.review({ operation: noun, amountMinor: d.minor, rows: reviewRows(ctx, kind, d) }),
        footer: retrying
          ? ui.button({ label: 'Retrying…', variant: 'primary', loading: true, disabled: true })
          : ui.button({ label: 'Resolve later', attrs: { 'data-close': true } }) +
            (ctx.can('transactions.view')
              ? ui.button({
                  label: 'Check history',
                  icon: 'history',
                  go: 'TXN-01',
                  goState: 'unresolved',
                })
              : '') +
            ui.button({
              label: 'Retry safely',
              icon: 'refresh-cw',
              variant: 'primary',
              attrs: { 'data-action': 'retry' },
            }),
      };
    }

    const rejection = rejections[state];
    const invalid = state === 'invalid';
    /* A new entry holds nothing the employee did not choose; other states show an entry. */
    const empty = state === 'default';
    const preset = ctx.params.account;
    const usable = preset && data.accountById(preset)?.status === 'active' ? preset : null;
    const contextSide = kind === 'deposit' ? 'destination' : 'source';
    const chosen = (side) => {
      if (invalid) return null;
      if (empty) return side === contextSide ? usable : null;
      return side === contextSide ? (usable ?? d[side]) : d[side];
    };
    const selectedSource =
      state === 'account-not-active' ? example.frozenAccount.id : chosen('source');
    const selectedDestination = state === 'same-account' ? selectedSource : chosen('destination');
    const entered = {
      'amount-limit': '1500000.00',
      'insufficient-funds': '20000.00',
    };
    const amountValue = invalid
      ? '12.505'
      : empty
        ? ''
        : (entered[state] ?? BM.formatMoney(d.minor).slice(1));
    const guarded = state === 'with-unresolved' || ctx.unresolved;
    const body =
      flowSteps(0) +
      (guarded
        ? ui.alert({
            tone: 'warning',
            title: 'You have an operation with no confirmed outcome',
            text: 'Resolve it first if this could be the same operation. Do not enter it again.',
            actions: [
              ui.button({ label: 'Resolve it', variant: 'secondary', size: 'sm', go: 'TXN-03' }),
            ],
          })
        : '') +
      (rejection
        ? ui.alert({
            tone: 'danger',
            live: true,
            title: rejection[0],
            text: rejection[1],
            bodyHtml: `<p class="field__hint">Error code ${ui.mono(rejection[2])}</p>`,
          })
        : '') +
      ui.errorSummary() +
      `<div class="${kind === 'transfer' ? 'transfer-grid' : 'stack'}">` +
      (kind !== 'deposit'
        ? picker(
            ctx,
            'source',
            'Source account',
            selectedSource,
            invalid ? 'Choose a source account.' : '',
          )
        : '') +
      (kind !== 'withdrawal'
        ? picker(
            ctx,
            'destination',
            'Destination account',
            selectedDestination,
            invalid
              ? 'Choose a destination account.'
              : state === 'same-account'
                ? 'Choose a different account from the source.'
                : '',
          )
        : '') +
      '</div>' +
      ui.field({
        name: 'amount',
        label: 'Amount',
        type: 'money',
        required: true,
        value: amountValue,
        hint: 'Between ₪0.01 and ₪1,000,000.00.',
        error: invalid
          ? 'Use at most two decimal places.'
          : state === 'amount-limit'
            ? 'The maximum amount is ₪1,000,000.00.'
            : '',
      }) +
      ui.field({
        name: 'description',
        label: 'Description',
        type: 'textarea',
        rows: 2,
        required: true,
        max: 200,
        value: invalid || empty ? '' : d.description,
        hint: '1 to 200 characters. Do not include personal data.',
        error: invalid ? 'Description is required.' : '',
      }) +
      (guarded
        ? ui.checkbox({
            name: 'separate',
            required: true,
            label: 'This is a separate operation, not a repeat of the unresolved one',
          })
        : '');
    return {
      size,
      title: `New ${noun.toLowerCase()}`,
      description: 'Step 1 of 3. You will review everything before it is sent.',
      body,
      form: {},
      footer: ui.cancelButton() + ui.submit('Review'),
    };
  };

  const financialHooks = (kind, id) => ({
    problems(form) {
      const value = (name) => form.querySelector(`input[name="${name}"]:checked`)?.value;
      return ['source', 'destination']
        .map((side) => {
          const slot = form.querySelector(`#${side}-error`);
          if (!slot) return null;
          const same =
            kind === 'transfer' && side === 'destination' && value(side) === value('source');
          const message = !value(side)
            ? `Choose a ${side} account.`
            : same
              ? 'Choose a different account from the source.'
              : '';
          const options = [...form.querySelectorAll(`input[name="${side}"]`)];
          options.forEach((o) => o.setAttribute('aria-invalid', message ? 'true' : 'false'));
          slot.innerHTML = message
            ? `${ui.icon('circle-alert', 'sm')}<span>${esc(message)}</span>`
            : '';
          const control = options.find((o) => !o.disabled);
          return message ? { control, message } : null;
        })
        .filter(Boolean);
    },
    onSubmit(form, current) {
      const value = (name) => form.querySelector(`input[name="${name}"]:checked`)?.value;
      drafts[kind] = {
        source: value('source') || null,
        destination: value('destination') || null,
        minor: BM.parseAmount(form.elements.amount.value).minor,
        description: form.elements.description.value.trim(),
        typed: true,
      };
      /* The acknowledgement exists only while an entry is unresolved. */
      const next =
        form.elements.separate && replaces(kind, drafts[kind]) ? 'unresolved-match' : 'review';
      BM.navigate(id, { state: next, typed: '1', from: current.params.from });
      return false;
    },
    onInput(control) {
      if (control.type === 'radio') {
        const group = control.closest('.account-picker');
        group
          ?.querySelectorAll('input[type="radio"]')
          .forEach((o) => o.setAttribute('aria-invalid', 'false'));
        const slot = group?.querySelector('.field__error');
        if (slot) slot.innerHTML = '';
        return;
      }
      if (!control.hasAttribute('data-account-search')) return;
      const query = control.value.trim().toLowerCase();
      const picked = control.closest('.account-picker');
      let visible = 0;
      picked.querySelectorAll('.account-option').forEach((option) => {
        const match = option.dataset.searchText.includes(query);
        option.hidden = !match && !option.querySelector('input').checked;
        if (match) visible += 1;
      });
      picked.querySelector('.account-picker__none').hidden = visible > 0;
    },
    on: {
      /* One submission: the button is replaced by the busy state immediately. */
      confirm(_, current) {
        const d = draftOf(kind);
        /* An entry already shown as unresolved stays so beside the new one. */
        if (BM.sticky.unresolved && !held.length) held.push(pending);
        /* Recorded before the request is sent (05 §7). */
        const entry = hold(kind, d);
        send(entry);
        focus(entry);
        drafts[kind] = { ...d, entry, sending: true };
        /* The review leaves the history, so Back cannot reopen it. */
        BM.navigate(
          id,
          { state: 'submitting', sent: '1', entry: entry.id, from: current.params.from },
          { replace: true },
        );
      },
      retry(_, current) {
        drafts[kind] = draftOf(kind);
        drafts[kind].sending = true;
        if (drafts[kind].entry) send(drafts[kind].entry);
        BM.navigate(
          id,
          {
            state: 'unknown-retrying',
            sent: '1',
            entry: drafts[kind].entry?.id,
            from: current.params.from,
          },
          { replace: true },
        );
      },
    },
    onMount(root, current) {
      const state = current.params.state;
      if (!drafts[kind]?.sending || (state !== 'submitting' && state !== 'unknown-retrying'))
        return;
      const draft = drafts[kind];
      draft.sending = false;
      window.setTimeout(() => {
        if (draft.entry) draft.entry.inFlight = false;
        /* Left while sending: no result was seen, so the entry stays unresolved. */
        const now = BM.parseHash(window.location.hash);
        if (now.id !== id || now.params.state !== state || drafts[kind] !== draft) return;
        release(draft.entry);
        BM.navigate(
          id,
          {
            state: state === 'submitting' ? 'success' : 'replayed',
            sent: '1',
            entry: draft.entry?.id,
            from: current.params.from,
          },
          { replace: true },
        );
      }, 1400);
    },
  });

  const flowNotes = {
    default: 'Step 1, new entry: empty, except an account passed from the account page.',
    filled: 'Step 1 with an entry typed; also what Back from the review returns to.',
    invalid: 'Field validation: missing account, three decimals, missing description.',
    review: 'Step 2: nothing sent; the confirm button names the operation and amount.',
    submitting: 'Request in flight: controls locked, Escape and overlay ignored.',
    success: 'Step 3: receipt with the transaction number.',
    replayed: 'A retry returned the original result (Idempotent-Replayed).',
    'completed-on-retry':
      'A retry succeeded without the replay header: the operation was performed by the retry.',
    unknown: 'No definitive answer: warning, same-request retry, history for information only.',
    'unknown-retrying': 'Same-request retry in flight.',
    'unknown-retry-refused': 'A retry got an error; the request stays unresolved (BR-IDM-07).',
    'account-not-active': 'Rejected: frozen or closed account.',
    'customer-not-active': 'Rejected: suspended or inactive customer.',
    'account-not-found': 'Rejected: account missing.',
    'amount-limit': 'Rejected: above the single-operation limit.',
    'insufficient-funds':
      'Rejected: insufficient balance, without revealing figures in the message.',
    'balance-limit': 'Rejected: destination above the maximum balance.',
    'same-account': 'Rejected: source equals destination.',
    concurrent: 'Rejected after retries while no earlier attempt is unresolved.',
    'rate-limited': 'Rejected by rate limiting while no earlier attempt is unresolved.',
    'key-conflict':
      'Idempotency key reused with different data, with no earlier attempt unresolved; on a retry the entry stays unresolved (BR-IDM-07).',
    'with-unresolved':
      'Details while another operation is unresolved: warning and a required acknowledgement.',
    'unresolved-match':
      'Same operation, accounts, and amount as the unresolved one: Confirm is not offered.',
  };
  const common = [
    'default',
    'filled',
    'invalid',
    'review',
    'submitting',
    'success',
    'replayed',
    'completed-on-retry',
    'unknown',
    'unknown-retrying',
    'unknown-retry-refused',
    'account-not-active',
    'customer-not-active',
    'account-not-found',
    'amount-limit',
    'concurrent',
    'rate-limited',
    'key-conflict',
    'with-unresolved',
    'unresolved-match',
  ];

  const financialScreen = (o) => {
    const states = [...common, ...o.extra];
    BM.screen(
      Object.assign(
        {
          id: o.id,
          name: o.name,
          area,
          kind: 'dialog',
          route: 'dialog on /transactions and /accounts/:id',
          parent: 'TXN-01',
          nav: 'TXN-01',
          permissions: [o.permission, 'accounts.view'],
          states,
          stateNotes: Object.fromEntries(states.map((s) => [s, flowNotes[s]])),
          dialog: (ctx) => financialDialog(o.kind, ctx),
          unresolvedAfter: (state, params) => {
            if (state.startsWith('unknown') || state.includes('unresolved')) return true;
            if (state === 'submitting' && params?.sent) return true;
            return state === 'replayed' || state === 'completed-on-retry' ? false : undefined;
          },
          spec: {
            purpose: o.purpose,
            entry: `“${o.button}” on the transaction list, an account page, or a dashboard quick action.`,
            anatomy: [
              'Step indicator Details → Review → Result',
              'Rejection or warning message',
              o.accounts,
              'Amount field with ₪ prefix and ILS suffix',
              'Description',
              'Footer actions',
            ],
            hierarchy:
              'In review: amount first, then accounts with owner names, then description; the confirm button repeats verb and amount.',
            layout: {
              desktop:
                o.kind === 'transfer'
                  ? '800px dialog; source and destination side by side.'
                  : '560px dialog, single column.',
              tablet:
                o.kind === 'transfer'
                  ? '800px dialog or full width minus margins; the two pickers stack below 40rem of dialog width.'
                  : '560px dialog.',
              mobile:
                o.kind === 'transfer'
                  ? 'Full-screen dialog; stacked pickers; footer always reachable.'
                  : 'Bottom sheet with scrolling body and fixed footer.',
              wide: 'Dialog widths are fixed; they never stretch with the viewport.',
            },
            components: [
              'FormDialog',
              'Steps',
              'AccountPicker',
              'MoneyInput',
              'TextArea',
              'ReviewSummary',
              'Alert',
              'Button',
            ],
            data: [
              'Account search results (API-16: account number, type, status, balance; customer name only with customers.view)',
              'Transaction returned by the operation',
            ],
            actions: [
              'Review — validates, sends nothing',
              `Confirm — ${o.permission} + accounts.view — sends once with one Idempotency-Key`,
              'Retry safely — same key and payload',
              'Check history — transactions.view — TXN-01',
              'Resolve later — keeps the unresolved entry; the shell warning stays on every page',
            ],
            validation: [
              'Amount typed as decimal ILS, at most two decimals, parsed from the string without floating point',
              '0.01 to 1,000,000.00 ILS',
              'Description 1–200 characters',
              ...o.validation,
            ],
            interaction: [
              'Initial focus: the account search in Details, the dialog title in Review so Enter cannot confirm by accident',
              'One Idempotency-Key is created per reviewed payload; before Confirm, going back and changing data discards it',
              'After Confirm, Back, Forward, or a reload never shows an unsent review: the result, or the unknown outcome, is shown',
              'The key, payload, and employee ID are durably stored before the first request; if that cannot be confirmed, the request is not sent',
              'While sending: confirm disabled and busy, close button removed, Escape and overlay ignored',
              'After a network error, timeout, 5xx, or TRANSACTION_OUTCOME_UNKNOWN the state is Unknown; only a transaction returned for the same key resolves it',
              'No animated amounts; review never shows a predicted balance',
              'A new entry is empty: nothing that moves money is preselected except an account passed as context',
              'The picker lists at most five matches without scrolling inside itself; the selected account stays visible while searching',
              'A click outside the dialog does not close the review, the unknown outcome, or the receipt',
              'While an entry is unresolved, Details warns and requires an acknowledgement, and the same operation, accounts, and amount cannot be confirmed (decision D-12)',
              'Account pickers disable frozen and closed accounts only; customer status is decided by the server (Q-01)',
            ],
            success:
              'After a retry, the receipt says “original result” only with the Idempotent-Replayed header, and otherwise that the retry performed the operation. Receipt with amount, accounts, description, performer, time, and transaction number; lists and balances are refetched.',
            a11y: [
              'Rejections use role alert; processing and success are announced politely',
              'The unknown state is an alertdialog',
              'Each account option is a radio button named by number, owner, type, balance, and status',
              'Unusable accounts are disabled with a text reason',
            ],
            rules: [
              o.rule,
              'BR-LIM-01',
              'BR-FIN-01',
              'BR-FIN-03',
              'BR-IDM-01',
              'BR-IDM-04',
              'BR-IDM-07',
              'BR-IDM-08',
              'BR-RBAC-01',
            ],
            api: [o.api, 'API-16'],
            acceptance: [
              'No request is sent before Confirm',
              'After Confirm, no navigation or reload offers the same review for confirmation again',
              'A double activation sends one request',
              'The key is released only by a returned transaction, or a definitive rejection while no attempt is unresolved',
              'No control abandons, discards, or completes an unresolved request by hand; elapsed time and history, matching or not, change nothing',
              'The confirm button text equals the verb and formatted amount',
              'A replacement of an unresolved operation cannot be confirmed; the check runs at Details and again at Review',
              'Before a retry the employee is told that it performs the operation if it was not completed',
              'Check history and View transaction are absent without transactions.view',
              'Error messages contain no balance or ownership details',
            ],
          },
          wire: {
            desktop: [
              [
                'dialog',
                o.kind === 'transfer' ? 'lg' : 'md',
                o.name,
                [
                  ['steps', ['Details', 'Review', 'Result']],
                  ['form', o.fields, []],
                ],
                ['Cancel', 'Review'],
              ],
            ],
            mobile: [
              [
                'dialog',
                'md',
                o.name,
                [
                  ['steps', ['Details', 'Review', 'Result']],
                  ['form', o.fields, []],
                ],
                ['Cancel', 'Review'],
              ],
            ],
          },
        },
        financialHooks(o.kind, o.id),
      ),
    );
  };

  financialScreen({
    id: 'TXN-D1',
    kind: 'deposit',
    name: 'Deposit workflow',
    button: 'Deposit',
    permission: 'transactions.deposit',
    purpose: 'Deposit cash into one account with an explicit review.',
    accounts: 'Destination account picker',
    validation: ['Destination account required and active'],
    extra: ['balance-limit'],
    rule: 'BR-FIN-05',
    api: 'API-25',
    fields: ['Destination account', 'Amount (ILS)', 'Description'],
  });
  financialScreen({
    id: 'TXN-D2',
    kind: 'withdrawal',
    name: 'Withdrawal workflow',
    button: 'Withdraw',
    permission: 'transactions.withdraw',
    purpose: 'Withdraw cash from one account with an explicit review.',
    accounts: 'Source account picker',
    validation: ['Source account required and active'],
    extra: ['insufficient-funds'],
    rule: 'BR-FIN-06',
    api: 'API-26',
    fields: ['Source account', 'Amount (ILS)', 'Description'],
  });
  financialScreen({
    id: 'TXN-D3',
    kind: 'transfer',
    name: 'Internal transfer workflow',
    button: 'Transfer',
    permission: 'transactions.transfer',
    purpose: 'Move money between two internal accounts atomically.',
    accounts: 'Source and destination account pickers',
    validation: ['Both accounts required, active, and different'],
    extra: ['insufficient-funds', 'balance-limit', 'same-account'],
    rule: 'BR-FIN-07',
    api: 'API-27',
    fields: ['Source account', 'Destination account', 'Amount (ILS)', 'Description'],
  });

  /* ---------- TXN-03 unresolved recovery ---------- */
  /* No resolution by hand. Only the server's transaction for the same key ends an entry:
     a waiting time, a missing record, or a similar record shows nothing about this
     request (BR-IDM-07, OI-24, decision D-13). */
  BM.screen({
    id: 'TXN-03',
    name: 'Unresolved transaction recovery',
    area,
    route: 'recovery view reachable from any page while an entry is unresolved',
    nav: 'TXN-01',
    width: 'form',
    breadcrumbs: (ctx) => [
      ...(ctx.can('transactions.view') ? [['Transactions', 'TXN-01']] : []),
      ['Unresolved operation'],
    ],
    /* Authentication only: the entry belongs to the employee. Each action is gated. */
    permissions: [],
    states: [
      'default',
      'history-viewed',
      'retry-refused',
      'overdue',
      'no-history-access',
      'no-account-access',
      'several',
      'resolved',
      'resolved-now',
    ],
    stateNotes: {
      default: 'One unresolved request: retry safely, or look at history.',
      'history-viewed': 'History was viewed: it settles nothing, and the request stays.',
      'retry-refused': 'A retry returned 429, 401, 403, or another error; the same key is kept.',
      overdue:
        'More than 2 minutes since the last attempt (OI-24 escalation only): stronger guidance; the key, the request, and the replacement block do not change.',
      'no-history-access': 'The role has no transactions.view: history is not offered (Q-11).',
      'no-account-access':
        'The role has no accounts.view, so account numbers are not shown (Q-11).',
      several: 'More than one unresolved entry: each is resolved on its own.',
      resolved: 'The retry returned the original transaction (Idempotent-Replayed).',
      'resolved-now': 'The retry performed the operation; the first attempt had not been recorded.',
    },
    unresolvedAfter: (state, params) => {
      if (state.startsWith('resolved')) return open().length > 0;
      return held.length && (byId(params?.entry)?.released || !open().length)
        ? open().length > 0
        : true;
    },
    on: {
      /* The retry of this prototype always returns the transaction. */
      recover() {
        const entry = byId(focusId);
        release(entry);
        BM.navigate('TXN-03', { state: 'resolved', entry: entry?.id });
      },
    },
    render(ctx) {
      const asked = ctx.params.entry;
      /* An entry that is still open is never shown as resolved. */
      const subject = byId(asked || focusId);
      const done =
        ctx.state.startsWith('resolved') && (subject ? subject.released : !open().length);
      if (!done) {
        if (!held.length) held.push(pending);
        /* A second example entry, shown in the list of several. */
        if ((ctx.state === 'several' || asked === 'deposit') && !byId('deposit') && held.length < 2)
          held.push(exampleEntry('deposit', '14:34'));
      }
      if (asked && !byId(asked)) {
        return (
          ui.pageHeader({ title: 'Request not held here', subtitle: 'Visible only to you.' }) +
          ui.card({
            body: ui.emptyState({
              icon: 'shield-alert',
              title: 'Nothing can be resolved from this address',
              text: 'Do not enter the operation again. History alone cannot show what happened to it.',
              actions: open().length
                ? [
                    ui.button({
                      label: 'Open the unresolved operation',
                      variant: 'primary',
                      go: 'TXN-03',
                      params: { entry: open()[0].id },
                    }),
                  ]
                : [],
            }),
          })
        );
      }
      const focused = byId(focusId);
      const entry =
        byId(asked) ||
        (done ? focused : (!focused?.released && focused) || open()[0] || focused) ||
        pending;
      /* A resolved entry is never shown as open again, and no other entry takes its
         place in a later step: each is resolved by its own retry. */
      const gone = asked ? entry.released : ctx.state !== 'default' && focused?.released;
      if (!done && (gone || entry.released)) {
        return (
          ui.pageHeader({
            title: `Resolved ${(gone && !asked ? focused : entry).kind}`,
            metaHtml: ui.badge('Resolved', 'success', 'circle-check'),
            subtitle: 'Visible only to you.',
          }) +
          ui.card({
            body: ui.emptyState({
              icon: 'check-check',
              title: 'This request is already resolved',
              text: open().length
                ? 'Another operation still has no confirmed outcome.'
                : 'It is no longer held as unresolved.',
              actions: open().length
                ? [
                    ui.button({
                      label: 'Resolve the other operation',
                      variant: 'primary',
                      go: 'TXN-03',
                      params: { entry: open()[0].id },
                    }),
                  ]
                : [],
            }),
          })
        );
      }
      focus(entry);
      const noun = entry.kind;
      const d = entry.draft;
      const history = ctx.can('transactions.view') && ctx.state !== 'no-history-access';
      /* Account numbers are shown only with account access. */
      const identify = ctx.can('accounts.view') && ctx.state !== 'no-account-access';
      const retry = ctx.can(operations.find((o) => o.key === entry.kind).permission);
      const several =
        ctx.state === 'several' || (ctx.state === 'default' && !asked && open().length > 1);
      const header = ui.pageHeader({
        title: several ? 'Unresolved operations' : `Unresolved ${noun}`,
        metaHtml: done
          ? ui.badge('Resolved', 'success', 'circle-check')
          : ui.badge('Outcome unknown', 'warning', 'triangle-alert'),
        subtitle: several
          ? `${open().length === 2 ? 'Two' : open().length} operations have no confirmed outcome. Visible only to you.`
          : `Last attempt 27 Nov 2026, ${entry.time}. Visible only to you.`,
      });
      if (done) {
        const now = ctx.state === 'resolved-now';
        /* An original result carries the time of the first attempt. */
        const record = recordFor(
          ctx,
          entry.kind,
          d,
          now ? data.now : '2026-11-27T12:21:00.000Z',
          entry,
        );
        return (
          header +
          ui.card({
            body: ui.emptyState({
              icon: 'check-check',
              title: now ? `The retry performed the ${noun}` : `The ${noun} had been completed`,
              text: now
                ? `The first attempt had not been recorded. Transaction ${record.transactionNumber} was performed once, by this retry.`
                : `The server returned the original transaction ${record.transactionNumber}. It was performed once.`,
              actions: history
                ? [
                    ui.button({
                      label: 'View transaction',
                      variant: 'primary',
                      go: 'TXN-02',
                      params: { id: record.id },
                    }),
                  ]
                : [],
            }),
          })
        );
      }
      if (several) {
        return (
          header +
          ui.alert({
            tone: 'warning',
            title: 'Do not enter any of these operations again',
            text: 'Each may already have been completed. Resolve them one at a time, oldest first.',
          }) +
          open()
            .map(({ id, kind, draft, time }) =>
              ui.card({
                title: `${typeLabel[kind]} · last attempt ${time}`,
                body: `${ui.review({ operation: typeLabel[kind], amountMinor: draft.minor, rows: reviewRows(ctx, kind, draft) })}<div class="form-actions">${ui.button({ label: `Resolve this ${kind}`, variant: 'secondary', go: 'TXN-03', params: { entry: id } })}</div>`,
              }),
            )
            .join('')
        );
      }
      const overdue = ctx.state === 'overdue';
      const steps = [
        retry
          ? '<li><strong>Retry safely</strong> with the same request. If it was not completed, this performs it now.</li>'
          : `<li>Your role no longer includes this operation, so the request cannot be retried.</li>`,
        history
          ? '<li><strong>Check transaction history</strong> if it helps the customer. It cannot settle this request: a record that looks the same may belong to another operation, and a missing record proves nothing.</li>'
          : '<li>Your role cannot view transaction history.</li>',
      ].join('');
      const keep = `<p>This request stays here until the server returns its transaction to a retry. It cannot be removed or marked as completed by hand while its outcome is unknown.${retry ? '' : ' Ask a supervisor for help, and do not enter it again.'}</p>`;
      const actions = [
        history &&
          ui.button({
            label: 'Check history',
            icon: 'history',
            go: 'TXN-01',
            goState: 'unresolved',
          }),
        retry &&
          ui.button({
            label: 'Retry safely',
            icon: 'refresh-cw',
            variant: 'primary',
            attrs: { 'data-action': 'recover' },
          }),
      ]
        .filter(Boolean)
        .join('');
      return (
        header +
        ui.alert({
          tone: 'warning',
          title: `Do not enter this ${noun} again`,
          text: 'It may already have been completed.',
        }) +
        (overdue
          ? ui.alert({
              tone: 'warning',
              title: 'Still unresolved after 2 minutes',
              text: 'Neither the wait nor a missing record shows whether money moved. Keep this request. Retry safely, or ask a supervisor for help.',
            })
          : '') +
        (ctx.state === 'history-viewed'
          ? ui.alert({
              tone: 'info',
              title: 'History does not settle this request',
              text: 'A similar record, or none, leaves it unresolved. Only the server’s answer to a retry of this same request ends it.',
            })
          : '') +
        (ctx.state === 'retry-refused'
          ? ui.alert({
              tone: 'warning',
              live: true,
              title: 'The retry did not return a result',
              text: 'The server refused the retry (too many requests). The first attempt is still unconfirmed, and the same request is kept.',
            })
          : '') +
        ui.card({
          title: 'The request',
          body: ui.review({
            operation: typeLabel[entry.kind],
            amountMinor: d.minor,
            rows: reviewRows(identify ? ctx : { ...ctx, can: () => false }, entry.kind, d),
          }),
        }) +
        ui.card({
          title: 'Resolve it',
          body: `<ol class="resolve-list">${steps}</ol>${keep}${actions ? `<div class="form-actions">${actions}</div>` : ''}`,
        })
      );
    },
    spec: {
      purpose: 'Resolve a financial request whose outcome is unknown without risking a duplicate.',
      entry:
        'Unknown state of a financial dialog; the shell warning on every page, including after a reload or sign-in by the same employee.',
      anatomy: ['Header with status', 'Warning', 'The stored request', 'Resolution options'],
      hierarchy: 'The warning, then the request, then Retry safely as the primary action.',
      layout: {
        desktop: 'Single centered column, 40rem.',
        tablet: 'Single column.',
        mobile: 'Single column; actions wrap, primary last.',
        wide: 'Column width unchanged.',
      },
      components: ['PageHeader', 'Alert', 'ReviewSummary', 'Button', 'EmptyState'],
      data: [
        'Browser tab session entry: idempotency key (never displayed), payload, employee ID, last attempt time',
        'Account numbers are looked up with accounts.view and owner names with customers.view; neither is added to the entry',
      ],
      actions: [
        'Retry safely — the stored operation’s permission',
        'Check history — transactions.view; information only',
      ],
      validation: ['No input'],
      interaction: [
        'The page needs authentication only, so an entry stays reachable after a role change; each action is gated',
        'The entry is bound to one employee and never shown to another',
        'Sign-out and cache clearing do not remove it',
        'Timeouts, reloads, errors, elapsed time, and history, with or without a similar record, never release the key or lift the replacement block',
        'There is no abandon, discard, or mark-as-completed action while the outcome is unknown (decision D-13)',
        'Prototype limit: the entry lives in the browser tab session. Production recovery after a closed tab needs the server mechanism proposed in ADR-014',
        'After 2 minutes the guidance escalates; nothing else changes (OI-24)',
        'All unresolved states are amber, never red',
        'With several entries, each is listed and resolved separately; the page warning stays until the last one is resolved',
        'Returning from the history opens the entry that was being resolved',
        'A reload keeps a sent, unresolved request and its replacement block; in the prototype, states opened by their address show example entries',
        'A retry result says “had been completed” only with the Idempotent-Replayed header; otherwise it says that the retry performed the operation',
      ],
      success: 'Only a transaction returned for the same key resolves the entry.',
      a11y: [
        'An action the role cannot take is not offered, and the text says what remains possible',
        'The warning precedes the actions in reading order',
      ],
      rules: ['BR-IDM-07', 'BR-IDM-08', 'BR-IDM-04'],
      api: ['API-25', 'API-26', 'API-27', 'API-23'],
      acceptance: [
        'No path creates a new key automatically',
        'No control abandons, discards, or dismisses an unresolved request in any state',
        'After 2 minutes with no record in history, the request, its key, and the replacement block remain',
        'Viewing history, whether or not a similar record exists, changes nothing',
        'No resolution path says that nothing was sent, that it failed, or that no money moved',
        'Another employee on the same tab cannot see or submit the entry (production; the prototype does not model employees)',
      ],
    },
    wire: {
      desktop: [
        ['header', 'Unresolved withdrawal', []],
        ['alert', 'Do not enter this withdrawal again'],
        ['panel', 'The request', ['Amount', 'Account', 'Description']],
        ['panel', 'Resolve it', ['Retry safely', 'Check history']],
      ],
      mobile: [
        ['header', 'Unresolved', []],
        ['alert', 'Do not repeat'],
        ['panel', 'The request', ['Amount', 'Account']],
        ['form', [], ['History', 'Retry']],
      ],
    },
  });
})();
