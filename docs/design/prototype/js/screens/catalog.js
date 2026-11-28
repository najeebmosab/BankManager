/* Component catalog and foundation previews, rendered from the same functions and tokens
   as the product screens. These are design references, not product pages. */
/* global window, document, getComputedStyle */
(function () {
  const BM = window.BM;
  const { ui, data, esc } = BM;

  const pages = [
    ['DS-01', 'Foundations'],
    ['DS-02', 'Actions and navigation'],
    ['DS-03', 'Forms and selection'],
    ['DS-04', 'Data display'],
    ['DS-05', 'Feedback and overlays'],
    ['DS-06', 'Financial and audit patterns'],
  ];
  const frame = (id, intro, sections) =>
    ui.pageHeader({ title: pages.find((p) => p[0] === id)[1], subtitle: intro }) +
    ui.tabs({
      label: 'Catalog sections',
      items: pages.map(([go, label]) => ({ go, label, current: go === id })),
    }) +
    sections.map(([title, html, note]) => ui.card({ title, caption: note, body: html })).join('');
  const demo = (label, html) =>
    `<div class="demo"><p class="demo__label">${esc(label)}</p><div class="row">${html}</div></div>`;
  const define = (id, render) =>
    BM.screen({
      id,
      name: pages.find((p) => p[0] === id)[1],
      area: 'Design system',
      kind: 'reference',
      layout: 'catalog',
      route: 'Design Studio only',
      render,
    });

  BM.shell.catalog = (ctx, screen, content) =>
    `<main id="main" class="main" tabindex="-1"><div class="page">${content}<p class="simulation-note">Design reference · not a product page</p></div></main>`;

  const colorGroups = [
    [
      'Surfaces and text',
      [
        'canvas',
        'surface',
        'surface-sunken',
        'sidebar',
        'text',
        'text-secondary',
        'text-muted',
        'border',
        'control-border',
      ],
    ],
    [
      'Brand and focus',
      [
        'primary',
        'primary-hover',
        'primary-active',
        'primary-soft',
        'primary-soft-text',
        'focus-ring',
        'sidebar-accent',
      ],
    ],
    [
      'Status',
      [
        'success',
        'success-text',
        'success-soft',
        'warning',
        'warning-text',
        'warning-soft',
        'danger',
        'danger-text',
        'danger-soft',
        'info',
        'info-text',
        'info-soft',
      ],
    ],
  ];

  define('DS-01', () =>
    frame('DS-01', 'Read from design-tokens.css at run time.', [
      ...colorGroups.map(([title, names]) => [
        title,
        `<ul class="swatches">${names.map((n) => `<li><span class="swatches__chip" style="background: var(--${n})"></span><span class="cell"><strong>--${n}</strong><span class="cell__meta" data-token="--${n}"></span></span></li>`).join('')}</ul>`,
      ]),
      [
        'Type scale',
        [
          ['Page title', '3xl', 600],
          ['Mobile page title', '2xl', 600],
          ['Section title', 'xl', 600],
          ['Card title', 'lg', 600],
          ['Body', 'md', 400],
          ['Compact', 'sm', 400],
          ['Secondary', 'xs', 400],
          ['Group label', '2xs', 600],
        ]
          .map(
            ([label, size, weight]) =>
              `<p style="font-size: var(--font-size-${size}); font-weight: ${weight}; line-height: 1.4">${label} — Account balance ₪1,234,567.89</p>`,
          )
          .join(''),
      ],
      [
        'Tabular figures',
        `<div class="grid grid--2"><div><p class="muted">Tabular (used for money and numbers)</p><p class="money">₪1,111,111.11<br>₪8,888,888.88</p></div><div><p class="muted">Proportional (not used for money)</p><p>₪1,111,111.11<br>₪8,888,888.88</p></div></div>`,
      ],
      [
        'Spacing scale',
        `<ul class="swatches">${['1', '2', '3', '4', '5', '6', '8', '10', '12', '16'].map((n) => `<li><span class="spacebar" style="width: var(--space-${n})"></span><span class="cell"><strong>--space-${n}</strong><span class="cell__meta" data-token="--space-${n}"></span></span></li>`).join('')}</ul>`,
      ],
      [
        'Radius and elevation',
        `<div class="row">${['xs', 'sm', 'control', 'card', 'dialog', 'full'].map((r) => `<span class="sample" style="border-radius: var(--border-radius-${r})">${r}</span>`).join('')}</div><div class="row">${['sm', 'md', 'lg'].map((s) => `<span class="sample" style="box-shadow: var(--shadow-${s})">shadow ${s}</span>`).join('')}</div>`,
      ],
      [
        'Icons (Lucide)',
        `<ul class="icons">${Object.keys(window.BM_ICONS)
          .map((n) => `<li>${ui.icon(n)}<span>${n}</span></li>`)
          .join('')}</ul>`,
        '16px inline, 20px navigation and buttons, 1.75 stroke.',
      ],
    ]),
  );
  BM.byId.get('DS-01').onMount = (root) => {
    const style = getComputedStyle(document.documentElement);
    root
      .querySelectorAll('[data-token]')
      .forEach((node) => (node.textContent = style.getPropertyValue(node.dataset.token).trim()));
  };

  define('DS-02', () =>
    frame('DS-02', 'Buttons, icon buttons, links, menus, tabs, breadcrumbs, pagination.', [
      [
        'Button variants',
        ['primary', 'secondary', 'ghost', 'destructive']
          .map((v) =>
            demo(
              v,
              ui.button({ label: 'Default', variant: v }) +
                ui.button({ label: 'With icon', icon: 'plus', variant: v }) +
                ui.button({ label: 'Small', size: 'sm', variant: v }) +
                ui.button({ label: 'Disabled', variant: v, disabled: true }) +
                ui.button({ label: 'Saving…', variant: v, loading: true }),
            ),
          )
          .join(''),
        'One primary action per region. Hover, active, and focus-visible are live.',
      ],
      [
        'Icon buttons',
        demo(
          'md and sm',
          ui.iconButton({ icon: 'pencil', label: 'Edit' }) +
            ui.iconButton({ icon: 'copy', label: 'Copy', size: 'sm' }) +
            ui.iconButton({ icon: 'trash-2', label: 'Delete', disabled: true }),
        ),
        'Always named; tooltip on hover and keyboard focus.',
      ],
      [
        'Menu',
        demo(
          'Row actions',
          ui.menu({
            label: 'Actions for row',
            items: [
              { label: 'View', icon: 'eye' },
              { label: 'Edit', icon: 'pencil' },
              { label: 'Delete', icon: 'trash-2', danger: true },
            ],
          }),
        ),
        'Arrow keys, Home, End, Escape.',
      ],
      [
        'Links and breadcrumbs',
        demo('Link', ui.link({ go: 'DS-02', label: 'A link' })) +
          '<nav class="breadcrumbs breadcrumbs--demo" aria-label="Breadcrumb example"><ol><li><a class="link" href="#/DS-02">Customers</a></li><li><span aria-current="page">Layla Haddad</span></li></ol></nav>',
      ],
      [
        'Tabs',
        ui.tabs({
          label: 'Example tabs',
          items: [
            { go: 'DS-02', label: 'Details', current: true },
            { go: 'DS-02', label: 'Accounts', count: 2 },
            { go: 'DS-02', label: 'Transactions', count: 14 },
          ],
        }),
        'Tabs that change the URL are links with aria-current.',
      ],
      ['Pagination', ui.pagination({ page: 2, pageSize: 20, total: 4210 })],
    ]),
  );

  define('DS-03', () =>
    frame(
      'DS-03',
      'Labels above controls; optional fields are marked; errors sit under the field.',
      [
        [
          'Text inputs',
          ui.formGrid(
            ui.field({ name: 'a', label: 'Default', hint: 'A short hint.' }) +
              ui.field({ name: 'b', label: 'Filled', value: 'Layla' }) +
              ui.field({ name: 'c', label: 'Optional', optional: true }) +
              ui.field({
                name: 'd',
                label: 'Invalid',
                value: '12345',
                error: 'The national ID must be exactly 9 digits.',
              }) +
              ui.field({ name: 'e', label: 'Read-only', value: 'ILS', readonly: true }) +
              ui.field({ name: 'f', label: 'Disabled', value: 'Unavailable', disabled: true }),
          ),
        ],
        [
          'Specialised inputs',
          ui.formGrid(
            ui.field({
              name: 'g',
              label: 'Password',
              type: 'password',
              value: 'example-only-value',
            }) +
              ui.field({ name: 'h', label: 'Amount', type: 'money', value: '1,250.00' }) +
              ui.field({ name: 'i', label: 'Phone', type: 'tel', value: '+972500000100' }) +
              ui.field({ name: 'j', label: 'Date of birth', type: 'date', value: '1990-04-12' }) +
              ui.field({
                name: 'k',
                label: 'Select',
                type: 'select',
                options: [
                  ['current', 'Current'],
                  ['savings', 'Savings'],
                ],
              }) +
              ui.field({
                name: 'l',
                label: 'Description',
                type: 'textarea',
                hint: '1 to 200 characters.',
              }),
          ),
        ],
        [
          'Search and filters',
          ui.filterBar({
            search: { label: 'Search customers' },
            filters: [
              {
                name: 'status',
                label: 'Status',
                options: [
                  ['', 'All'],
                  ['active', 'Active'],
                ],
              },
            ],
            dateRange: { from: '2026-11-01', to: '2026-11-27' },
            chips: ['Status: Active'],
          }),
          'Combobox behaviour is the account picker in the financial dialogs.',
        ],
        [
          'Checkboxes, radios, switch',
          ui.checkbox({ name: 'm', label: 'Remember me', checked: true }) +
            ui.checkbox({
              name: 'n',
              label: 'Disabled with reason',
              disabled: true,
              hint: 'You do not hold this permission.',
            }) +
            ui.radioGroup({
              name: 'o',
              label: 'Account type',
              value: 'current',
              options: [
                { value: 'current', label: 'Current', hint: 'Everyday account' },
                { value: 'savings', label: 'Savings', hint: 'No interest' },
              ],
            }) +
            ui.switchControl({ label: 'Switch (no approved product use yet)', checked: true }),
        ],
        [
          'Error summary',
          '<div class="error-summary"><p><strong>2 fields need attention</strong></p><ul><li><a href="#/DS-03">First name is required.</a></li><li><a href="#/DS-03">Enter an email address.</a></li></ul></div>',
        ],
      ],
    ),
  );

  define('DS-04', () =>
    frame('DS-04', 'Statuses, cards, tables, descriptions, charts.', [
      [
        'Status badges',
        ['customer', 'account', 'employee', 'transaction']
          .map((kind) =>
            demo(
              kind,
              {
                customer: ['active', 'suspended', 'inactive'],
                account: ['active', 'frozen', 'closed'],
                employee: ['active', 'inactive', 'pending'],
                transaction: ['deposit', 'withdrawal', 'transfer'],
              }[kind]
                .map((v) => ui.status(kind, v))
                .join(''),
            ),
          )
          .join(''),
        'Icon, text, and tone together.',
      ],
      [
        'Statistic cards',
        `<div class="grid grid--stats">${ui.statCard({ label: 'Total customer balances', value: BM.formatMoney(data.totals().totalBalanceMinor), caption: 'As of now', icon: 'wallet' })}${ui.statCard({ label: 'Customers', value: '26', caption: '23 active', icon: 'users' })}${ui.statCard({ label: 'Very large value', value: '₪999,999,999,999.99', caption: 'Wraps, never clips', icon: 'coins' })}</div>`,
      ],
      [
        'Data table',
        ui.table({
          caption: 'Example accounts',
          columns: [
            { label: 'Account', render: (a) => ui.mono(a.accountNumber) },
            { label: 'Customer', render: (a) => esc(BM.fullName(a.customer)) },
            { label: 'Type', priority: 2, render: (a) => esc(a.accountType) },
            {
              label: 'Balance',
              num: true,
              sort: 'balanceMinor',
              sortDir: 'desc',
              render: (a) => ui.money(a.balanceMinor),
            },
            { label: 'Status', render: (a) => ui.status('account', a.status) },
          ],
          rows: data.accounts.slice(0, 4),
          rowGo: () => ({ go: 'DS-04', label: 'Open account' }),
          actions: () => [{ label: 'View', icon: 'eye' }],
        }),
        'Resize the preview to see column priorities and the record list.',
      ],
      [
        'Description list',
        ui.details([
          ['Customer number', ui.copyable('CUS-7F3K29QA', 'customer number')],
          ['National ID (list form)', ui.mono(BM.maskNationalId('900003917'))],
          ['Empty value', ui.text('')],
        ]),
      ],
      [
        'Chart with table alternative',
        ui.barChart({
          title: 'Daily activity',
          series: [
            { key: 'deposits', label: 'Deposits', tone: 'deposit' },
            { key: 'withdrawals', label: 'Withdrawals', tone: 'withdrawal' },
            { key: 'transfers', label: 'Transfers', tone: 'transfer' },
          ],
          points: data.days.slice(-7).map((d) => ({
            label: d.date.slice(5),
            values: {
              deposits: d.deposits.amountMinor,
              withdrawals: d.withdrawals.amountMinor,
              transfers: d.transfers.amountMinor,
            },
          })),
          format: (n) => BM.formatMoney(n),
        }),
      ],
      [
        'Distribution',
        ui.distribution(
          [
            { label: 'Active', value: 23, tone: 'success', display: '23' },
            { label: 'Suspended', value: 2, tone: 'warning', display: '2' },
            { label: 'Inactive', value: 1, tone: 'neutral', display: '1' },
          ],
          'Customers by status',
        ),
      ],
    ]),
  );

  define('DS-05', () =>
    frame('DS-05', 'Alerts, empty and error states, skeletons, toasts, dialogs.', [
      [
        'Alerts',
        ['info', 'success', 'warning', 'danger']
          .map((tone) =>
            ui.alert({
              tone,
              title: tone[0].toUpperCase() + tone.slice(1),
              text: 'A short, specific message that says what happened and what to do.',
            }),
          )
          .join(''),
      ],
      [
        'Toasts',
        demo(
          'Trigger',
          ui.button({
            label: 'Success toast',
            attrs: { 'data-toast': 'Customer saved (simulated)' },
          }) +
            ui.button({
              label: 'Error toast',
              attrs: { 'data-toast': 'The change could not be confirmed', 'data-tone': 'danger' },
            }),
        ),
        'Success leaves after 6 seconds; errors stay until dismissed.',
      ],
      [
        'Empty state',
        ui.emptyState({
          icon: 'inbox',
          headingLevel: 3,
          title: 'No customers yet',
          text: 'Add the first customer to begin.',
          actions: [ui.button({ label: 'Add customer', variant: 'primary', icon: 'plus' })],
        }),
      ],
      ['Error state', ui.errorState({ headingLevel: 3 })],
      ['Skeletons', ui.skeleton('stats', 3) + ui.skeleton('table', 3) + ui.skeleton('chart')],
      [
        'Dialogs',
        demo(
          'Open an example',
          ui.button({ label: 'Small confirmation', go: 'CUS-D3' }) +
            ui.button({ label: 'Medium form', go: 'CUS-D1' }) +
            ui.button({ label: 'Large transfer', go: 'TXN-D3' }),
        ),
        '400, 560, and 800px; sheets and full screen below 640px.',
      ],
    ]),
  );

  define('DS-06', () =>
    frame('DS-06', 'Money, review, steps, and change comparison.', [
      [
        'Money formatting',
        ui.details([
          ['Standard', ui.money(125000)],
          ['Signed credit', ui.money(125000, { sign: true, tone: 'positive' })],
          ['Signed debit', ui.money(-125000)],
          ['Zero', ui.money(0)],
          ['Maximum transaction', ui.money(100000000)],
          ['Maximum balance', ui.money(1000000000)],
        ]),
      ],
      ['Steps', ui.steps(['Details', 'Review', 'Result'], 1)],
      [
        'Transaction review summary',
        ui.review({
          operation: 'Transfer',
          amountMinor: 100000000,
          rows: [
            ['From account', ui.mono('ACC-7F3K29QA')],
            ['To account', ui.mono('ACC-91MZ4T0B')],
            ['Description', 'Transfer to savings'],
          ],
        }),
      ],
      [
        'Audit change comparison',
        ui.diff({
          status: { from: 'active', to: 'frozen' },
          phone: '[REDACTED]',
          permissionKeys: { from: ['customers.view'], to: ['customers.view', 'accounts.view'] },
        }),
      ],
    ]),
  );
})();
