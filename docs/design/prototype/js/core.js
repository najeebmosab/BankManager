/* Design prototype core: registry, escaping, formatting, permissions, routing helpers.
   Simulation only. Nothing here talks to a server. */
/* global window */
(function () {
  const BM = (window.BM = window.BM || {});

  /* ---------- screen registry ---------- */
  BM.screens = [];
  BM.byId = new Map();
  BM.screen = function (definition) {
    if (BM.byId.has(definition.id)) throw new Error('Duplicate screen id ' + definition.id);
    const screen = Object.assign(
      {
        kind: 'page',
        layout: 'app',
        permissions: [],
        states: ['default'],
        breadcrumbs: [],
        nav: null,
        parent: null,
        wire: null,
        spec: {},
      },
      definition,
    );
    BM.screens.push(screen);
    BM.byId.set(screen.id, screen);
  };

  /* ---------- escaping ---------- */
  const entities = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
  BM.esc = (value) => String(value ?? '').replace(/[&<>"']/g, (c) => entities[c]);

  /* ---------- money: integer agorot, string arithmetic only (BR-FIN-01) ---------- */
  const group = (digits) => digits.replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  BM.formatMoney = (minor, options = {}) => {
    const negative = minor < 0;
    const digits = String(Math.abs(minor)).padStart(3, '0');
    const text = '₪' + group(digits.slice(0, -2)) + '.' + digits.slice(-2);
    if (negative) return '−' + text;
    return options.sign && minor > 0 ? '+' + text : text;
  };
  /** Parses typed ILS into agorot without floating point. Returns {minor} or {error}. */
  BM.parseAmount = (input) => {
    const text = String(input).trim().replace(/^₪\s*/, '');
    if (text === '') return { error: 'Enter an amount.' };
    if (!/^(\d+|\d{1,3}(,\d{3})+)(\.\d*)?$/.test(text)) {
      return { error: 'Use digits only, for example 1250.50.' };
    }
    const [whole, fraction = ''] = text.replace(/,/g, '').split('.');
    if (fraction.length > 2) return { error: 'Use at most two decimal places.' };
    const digits = (whole + fraction.padEnd(2, '0')).replace(/^0+(?=\d)/, '');
    if (digits.length > 12) return { error: 'The maximum amount is ₪1,000,000.00.' };
    const minor = Number(digits);
    if (minor < 1) return { error: 'The amount must be greater than ₪0.00.' };
    if (minor > 100000000) return { error: 'The maximum amount is ₪1,000,000.00.' };
    return { minor };
  };
  BM.formatCount = (n) => group(String(n));

  /* ---------- dates: Asia/Jerusalem business time ---------- */
  const zone = 'Asia/Jerusalem';
  const dateFormat = new Intl.DateTimeFormat('en-GB', {
    timeZone: zone,
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
  const timeFormat = new Intl.DateTimeFormat('en-GB', {
    timeZone: zone,
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  });
  BM.formatDate = (iso) => (iso ? dateFormat.format(new Date(iso)) : '—');
  BM.formatTime = (iso) => (iso ? timeFormat.format(new Date(iso)) : '—');
  BM.formatDateTime = (iso) => (iso ? BM.formatDate(iso) + ', ' + BM.formatTime(iso) : '—');

  BM.maskNationalId = (value) => '•••••' + String(value).slice(-4);
  BM.fullName = (person) => (person ? person.firstName + ' ' + person.lastName : '—');

  /* ---------- routing ---------- */
  BM.parseHash = (hash) => {
    const [path, query = ''] = String(hash).replace(/^#\/?/, '').split('?');
    return { id: path || 'DSH-01', params: Object.fromEntries(new URLSearchParams(query)) };
  };
  BM.href = (id, params = {}) => {
    const search = new URLSearchParams();
    const merged = Object.assign({}, BM.sticky, params);
    Object.entries(merged).forEach(([key, value]) => {
      if (value !== undefined && value !== null && value !== '') search.set(key, value);
    });
    const query = search.toString();
    return '#/' + id + (query ? '?' + query : '');
  };
  /** Parameters that survive navigation inside the prototype (the simulated identity). */
  BM.sticky = {};

  /* ---------- permissions (03 §5.2) ---------- */
  BM.can = (roleKey, ...keys) => {
    const role = BM.data.sessionRoles[roleKey] || BM.data.sessionRoles.admin;
    return keys.every((key) => role.permissions.includes(key));
  };

  BM.navigation = [
    {
      group: 'Workspace',
      items: [
        { id: 'DSH-01', label: 'Overview', icon: 'layout-dashboard', permission: 'dashboard.view' },
        { id: 'CUS-01', label: 'Customers', icon: 'users', permission: 'customers.view' },
        { id: 'ACC-01', label: 'Accounts', icon: 'wallet', permission: 'accounts.view' },
        {
          id: 'TXN-01',
          label: 'Transactions',
          icon: 'arrow-left-right',
          permission: 'transactions.view',
        },
      ],
    },
    {
      group: 'Administration',
      items: [
        { id: 'EMP-01', label: 'Employees', icon: 'briefcase', permission: 'employees.view' },
        {
          id: 'ROL-01',
          label: 'Roles & Permissions',
          icon: 'shield-check',
          permission: 'roles.view',
        },
      ],
    },
    {
      group: 'System',
      items: [
        { id: 'RPT-01', label: 'Reports', icon: 'chart-column', permission: 'reports.view' },
        { id: 'AUD-01', label: 'Audit Logs', icon: 'scroll-text', permission: 'auditLogs.view' },
        { id: 'SET-01', label: 'Settings', icon: 'settings', permission: 'settings.manage' },
      ],
    },
  ];
  /** Landing page rule of 05 §2: first permitted item, otherwise the profile. */
  BM.landing = (roleKey) => {
    for (const section of BM.navigation) {
      const item = section.items.find((entry) => BM.can(roleKey, entry.permission));
      if (item) return item.id;
    }
    return 'PRF-01';
  };
})();
