/* Synthetic, deterministic mock data shaped like the DTOs of spec 10 §2.
   No real person, account, or credential. */
/* global window */
(function () {
  const BM = window.BM;
  let seed = 20261127;
  const random = () => {
    seed = (seed * 48271) % 2147483647;
    return seed / 2147483647;
  };
  const int = (min, max) => min + Math.floor(random() * (max - min + 1));
  const pick = (list) => list[int(0, list.length - 1)];
  const alphabet = '0123456789ABCDEFGHJKMNPQRSTVWXYZ';
  const number = (prefix) =>
    prefix + '-' + Array.from({ length: 8 }, () => alphabet[int(0, 31)]).join('');
  const hex = (kind, n) => kind + String(n).padStart(23, '0');
  const now = Date.parse('2026-11-27T12:30:00Z');
  const ago = (days, minutes = 0) =>
    new Date(now - days * 86400000 - minutes * 60000).toISOString();

  const names = [
    ['Layla', 'Haddad'],
    ['Omar', 'Nassar'],
    ['Maya', 'Peretz'],
    ['Yousef', 'Khalil'],
    ['Noa', 'Friedman'],
    ['Samir', 'Awad'],
    ['Dana', 'Levi'],
    ['Karim', 'Mansour'],
    ['Rania', 'Saleh'],
    ['Eitan', 'Mizrahi'],
    ['Huda', 'Zidan'],
    ['Tamar', 'Katz'],
    ['Adam', 'Barakat'],
    ['Shira', 'Azulay'],
    ['Nabil', 'Jaber'],
    ['Yael', 'Shapiro'],
    ['Farah', 'Qasem'],
    ['Amir', 'Dahan'],
    ['Lina', 'Sabbagh'],
    ['Itay', 'Rosen'],
    ['Mariam', 'Odeh'],
    ['Gil', 'Avraham'],
    ['Salma', 'Hijazi'],
    ['Ronen', 'Ben-David'],
    ['Abdelrahman', 'Al-Masri-Abu-Rukun'],
    ['Hila', 'Segal'],
  ];
  const streets = [
    '12 Sample Street, Haifa',
    '4 Example Road, Nazareth',
    '27 Test Avenue, Tel Aviv',
    '9 Mock Lane, Jerusalem',
  ];

  const customers = names.map(([firstName, lastName], i) => ({
    id: hex('c', i + 1),
    customerNumber: number('CUS'),
    firstName,
    lastName,
    nationalId: String(900000000 + (i + 1) * 3917).slice(0, 9),
    email: (firstName + '.' + lastName).toLowerCase() + '@example.com',
    phone: '+972500000' + String(100 + i),
    dateOfBirth: `19${int(55, 99)}-0${int(1, 9)}-1${int(0, 9)}`,
    address: pick(streets),
    status: i === 5 || i === 17 ? 'suspended' : i === 11 ? 'inactive' : 'active',
    createdAt: ago(400 - i * 14, int(0, 900)),
    updatedAt: ago(int(0, 20), int(0, 900)),
  }));

  const accounts = [];
  customers.forEach((customer, i) => {
    const count = customer.status === 'inactive' ? 1 : i % 3 === 0 ? 2 : 1;
    for (let k = 0; k < count; k += 1) {
      accounts.push({
        id: hex('a', accounts.length + 1),
        accountNumber: number('ACC'),
        customerId: customer.id,
        accountType: (i + k) % 3 === 0 ? 'savings' : 'current',
        balanceMinor: 0,
        currency: 'ILS',
        status: customer.status === 'inactive' ? 'closed' : 'active',
        createdAt: ago(380 - i * 13 - k, int(0, 900)),
        updatedAt: ago(int(0, 15), int(0, 900)),
        closedAt: customer.status === 'inactive' ? ago(40) : null,
      });
    }
  });

  const employeeSeed = [
    ['Rami', 'Khoury', 'admin', 'active'],
    ['Michal', 'Stern', 'manager', 'active'],
    ['Tariq', 'Hamdan', 'teller', 'active'],
    ['Noga', 'Amit', 'cso', 'active'],
    ['Walid', 'Sharif', 'auditor', 'active'],
    ['Liat', 'Oren', 'teller', 'active'],
    ['Basel', 'Najjar', 'support', 'active'],
    ['Orly', 'Gabay', 'cso', 'inactive'],
    ['Jamil', 'Faris', 'teller', 'pending'],
    ['Sivan', 'Mor', 'admin', 'active'],
  ];

  const permissions = [
    ['customers.view', 'Customers', 'View customers', 'List, search, and view customer records.'],
    ['customers.create', 'Customers', 'Create customers', 'Register new customers.'],
    [
      'customers.update',
      'Customers',
      'Update customers',
      'Edit customer information, including the national ID.',
    ],
    [
      'customers.manageStatus',
      'Customers',
      'Manage customer status',
      'Suspend, reactivate, and deactivate customers.',
    ],
    [
      'accounts.view',
      'Accounts',
      'View accounts',
      'List and view bank accounts and their balances.',
    ],
    ['accounts.create', 'Accounts', 'Open accounts', 'Open accounts for active customers.'],
    ['accounts.freeze', 'Accounts', 'Freeze accounts', 'Freeze active accounts.'],
    ['accounts.unfreeze', 'Accounts', 'Unfreeze accounts', 'Return frozen accounts to active.'],
    [
      'accounts.close',
      'Accounts',
      'Close accounts',
      'Permanently close active accounts with a zero balance.',
    ],
    [
      'transactions.view',
      'Transactions',
      'View transactions',
      'List and view transaction records.',
    ],
    ['transactions.deposit', 'Transactions', 'Make deposits', 'Deposit money into accounts.'],
    ['transactions.withdraw', 'Transactions', 'Make withdrawals', 'Withdraw money from accounts.'],
    [
      'transactions.transfer',
      'Transactions',
      'Make transfers',
      'Transfer money between internal accounts.',
    ],
    ['employees.view', 'Employees', 'View employees', 'List and view employee records.'],
    [
      'employees.create',
      'Employees',
      'Create employees',
      'Add employees; also needs role assignment.',
    ],
    ['employees.update', 'Employees', 'Update employees', 'Edit employee names and phone numbers.'],
    [
      'employees.manageStatus',
      'Employees',
      'Manage employee status',
      'Activate and deactivate employees.',
    ],
    ['employees.assignRole', 'Employees', 'Assign roles', 'Assign one role to an employee.'],
    ['roles.view', 'Roles', 'View roles', 'View roles and the permission catalog.'],
    ['roles.create', 'Roles', 'Create roles', 'Create custom roles.'],
    ['roles.update', 'Roles', 'Update roles', 'Edit role names, descriptions, and permissions.'],
    ['roles.delete', 'Roles', 'Delete roles', 'Delete unassigned, unprotected roles.'],
    ['dashboard.view', 'System', 'View dashboard', 'Open the overview page.'],
    [
      'reports.view',
      'System',
      'View reports',
      'View financial, customer, account, and employee reports.',
    ],
    ['auditLogs.view', 'System', 'View audit logs', 'Read the audit history.'],
    ['settings.manage', 'System', 'Manage settings', 'Change the bank name.'],
  ].map(([key, module, name, description]) => ({ key, module, name, description }));
  const all = permissions.map((p) => p.key);
  const without = (...drop) =>
    all.filter((key) => !drop.some((d) => key === d || key.startsWith(d)));

  const sessionRoles = {
    admin: {
      id: hex('f', 1),
      name: 'System Administrator',
      description: 'Protected role with every permission.',
      permissions: all,
      isSystemRole: true,
    },
    manager: {
      id: hex('f', 2),
      name: 'Bank Manager',
      description:
        'Oversees customers, accounts, transactions, employees, reports, and audit logs.',
      permissions: without('employees.assignRole', 'roles.', 'settings.manage'),
    },
    teller: {
      id: hex('f', 3),
      name: 'Bank Teller',
      description: 'Looks up customers and accounts and performs transactions.',
      permissions: [
        'customers.view',
        'accounts.view',
        'transactions.view',
        'transactions.deposit',
        'transactions.withdraw',
        'transactions.transfer',
        'dashboard.view',
      ],
    },
    cso: {
      id: hex('f', 4),
      name: 'Customer Service Officer',
      description: 'Manages customers and the lifecycle of their accounts.',
      permissions: [
        'customers.view',
        'customers.create',
        'customers.update',
        'customers.manageStatus',
        'accounts.view',
        'accounts.create',
        'accounts.freeze',
        'accounts.unfreeze',
        'accounts.close',
        'transactions.view',
        'dashboard.view',
      ],
    },
    auditor: {
      id: hex('f', 5),
      name: 'Auditor',
      description: 'Read-only review of records, reports, and audit history.',
      permissions: [
        'customers.view',
        'accounts.view',
        'transactions.view',
        'dashboard.view',
        'reports.view',
        'auditLogs.view',
      ],
    },
    support: {
      id: hex('f', 6),
      name: 'Branch Support',
      description: 'Custom example role: looks up customers and accounts only.',
      permissions: ['customers.view', 'accounts.view', 'dashboard.view'],
    },
    greeter: {
      id: hex('f', 7),
      name: 'Unassigned Trial',
      description: 'Custom example role with no assigned employee.',
      permissions: ['customers.view'],
    },
  };

  const employees = employeeSeed.map(([firstName, lastName, roleKey, state], i) => ({
    id: hex('e', i + 1),
    employeeNumber: number('EMP'),
    firstName,
    lastName,
    email: (firstName + '.' + lastName).toLowerCase() + '@bank.example',
    phone: '+972520000' + String(200 + i),
    roleKey,
    role: { id: sessionRoles[roleKey].id, name: sessionRoles[roleKey].name },
    status: state === 'inactive' ? 'inactive' : 'active',
    activationPending: state === 'pending',
    lastLoginAt: state === 'pending' ? null : ago(state === 'inactive' ? 60 : 0, int(5, 600)),
    createdAt: ago(300 - i * 20, int(0, 900)),
    updatedAt: ago(int(0, 30), int(0, 900)),
  }));
  const ref = (e) => ({
    id: e.id,
    employeeNumber: e.employeeNumber,
    firstName: e.firstName,
    lastName: e.lastName,
  });

  /* Ledger: replayed chronologically so balances and snapshots chain (BR-FIN-10). */
  const transactions = [];
  const performers = [employees[2], employees[5], employees[1], employees[0]];
  const accountRef = (a) => ({ id: a.id, accountNumber: a.accountNumber });
  const record = (type, source, destination, amountMinor, createdAt, description) => {
    const snapshot = (account, delta) => {
      const before = account.balanceMinor;
      account.balanceMinor += delta;
      return { accountId: account.id, beforeMinor: before, afterMinor: account.balanceMinor };
    };
    const snapshots = {};
    if (source) snapshots.source = snapshot(source, -amountMinor);
    if (destination) snapshots.destination = snapshot(destination, amountMinor);
    transactions.push({
      id: hex('d', transactions.length + 1),
      transactionNumber: number('TRX'),
      type,
      source: source ? accountRef(source) : undefined,
      destination: destination ? accountRef(destination) : undefined,
      amountMinor,
      currency: 'ILS',
      description,
      balanceSnapshots: snapshots,
      performedBy: ref(pick(performers)),
      createdAt,
    });
  };
  const open = accounts.filter((a) => a.status !== 'closed');
  open.forEach((account, i) =>
    record(
      'deposit',
      null,
      account,
      int(80, 4200) * 1000 + int(0, 99),
      ago(85 - Math.floor(i * 1.5), 600),
      'Opening cash deposit',
    ),
  );
  const reasons = {
    deposit: ['Cash deposit at counter', 'Salary cash deposit', 'Cheque proceeds paid in cash'],
    withdrawal: ['Cash withdrawal at counter', 'Rent payment in cash'],
    transfer: ['Transfer to savings', 'Family support transfer', 'Shared expenses settlement'],
  };
  for (let i = 0; i < 96; i += 1) {
    const type = pick(['deposit', 'deposit', 'withdrawal', 'transfer']);
    const first = pick(open);
    const second = pick(open.filter((a) => a !== first));
    const day = Math.max(0, 27 - Math.floor(i / 3.4));
    // Later iterations are later in time, so snapshots still chain after sorting.
    const when = ago(day, Math.round((1 - ((i / 3.4) % 1)) * 280) + 5);
    const amount = int(5, 900) * 1000 + pick([0, 0, 50, 75]);
    if (type === 'deposit') record(type, null, first, amount, when, pick(reasons.deposit));
    else if (first.balanceMinor > amount) {
      if (type === 'withdrawal') record(type, first, null, amount, when, pick(reasons.withdrawal));
      else record(type, first, second, amount, when, pick(reasons.transfer));
    }
  }
  transactions.sort((a, b) => (a.createdAt < b.createdAt ? 1 : -1));
  open[3].status = 'frozen';
  open[14].status = 'frozen';
  const zero = open[open.length - 1];
  if (zero.balanceMinor > 0) {
    record(
      'withdrawal',
      zero,
      null,
      zero.balanceMinor,
      ago(0, 40),
      'Balance withdrawn before closure',
    );
    transactions.sort((a, b) => (a.createdAt < b.createdAt ? 1 : -1));
  }

  const customerById = new Map(customers.map((c) => [c.id, c]));
  accounts.forEach((a) => {
    const c = customerById.get(a.customerId);
    a.customer = {
      id: c.id,
      customerNumber: c.customerNumber,
      firstName: c.firstName,
      lastName: c.lastName,
    };
  });

  const redacted = '[REDACTED]';
  const auditSeed = [
    ['transaction.deposit', 'Transaction', 0, 2, { amountMinor: { to: 250000 } }],
    ['auth.login.succeeded', 'Employee', 2, 2, {}],
    ['auth.login.failed', 'Employee', 5, null, {}],
    ['customer.status_changed', 'Customer', 5, 3, { status: { from: 'active', to: 'suspended' } }],
    [
      'customer.updated',
      'Customer',
      0,
      3,
      { phone: redacted, address: redacted, lastName: { from: 'Hadad', to: 'Haddad' } },
    ],
    ['account.frozen', 'Account', 3, 1, { status: { from: 'active', to: 'frozen' } }],
    ['transaction.transfer', 'Transaction', 3, 5, { amountMinor: { to: 1200000 } }],
    [
      'employee.role_changed',
      'Employee',
      5,
      0,
      { role: { from: 'Customer Service Officer', to: 'Bank Teller' } },
    ],
    [
      'role.updated',
      'Role',
      5,
      0,
      {
        permissionKeys: {
          from: ['customers.view', 'accounts.view'],
          to: ['customers.view', 'accounts.view', 'dashboard.view'],
        },
      },
    ],
    ['employee.created', 'Employee', 8, 0, { status: { to: 'active' }, email: redacted }],
    [
      'settings.updated',
      'settings',
      0,
      0,
      { bankName: { from: 'BankManager', to: 'BankManager Demo' } },
    ],
    [
      'account.opened',
      'Account',
      7,
      3,
      { accountType: { to: 'savings' }, status: { to: 'active' } },
    ],
    ['employee.status_changed', 'Employee', 7, 1, { status: { from: 'active', to: 'inactive' } }],
    [
      'customer.created',
      'Customer',
      25,
      3,
      { status: { to: 'active' }, nationalId: redacted, dateOfBirth: redacted },
    ],
    ['auth.refresh.reuse_detected', 'Employee', 6, 6, {}],
    [
      'account.closed',
      'Account',
      accounts.findIndex((a) => a.status === 'closed'),
      1,
      { status: { from: 'active', to: 'closed' } },
    ],
    ['auth.password.reset_requested', 'Employee', 3, null, {}],
    ['profile.updated', 'Employee', 1, 1, { phone: redacted }],
    ['transaction.withdrawal', 'Transaction', 6, 2, { amountMinor: { to: 90000 } }],
    ['role.created', 'Role', 6, 0, { name: { to: 'Unassigned Trial' } }],
  ];
  const entityPool = {
    Customer: customers,
    Account: accounts,
    Transaction: transactions,
    Employee: employees,
    Role: Object.values(sessionRoles),
    settings: [{ id: hex('b', 1) }],
  };
  const audit = auditSeed.map(([action, entityType, index, actor, changes], i) => ({
    id: hex('9', i + 1),
    employee: actor === null ? null : ref(employees[actor]),
    action,
    entityType,
    entityId: (entityPool[entityType][index] || entityPool[entityType][0]).id,
    changes,
    requestId: 'req_' + number('X').slice(2).toLowerCase(),
    createdAt: ago(Math.floor(i / 4), i * 37 + 3),
  }));

  const roleKeys = Object.keys(sessionRoles);
  const roles = roleKeys.map((key, i) => {
    const r = sessionRoles[key];
    return {
      key,
      id: r.id,
      name: r.name,
      description: r.description,
      permissionKeys: r.permissions,
      isSystemRole: Boolean(r.isSystemRole),
      assignedEmployeeCount: employees.filter((e) => e.roleKey === key).length,
      createdAt: ago(330 - i * 9),
      updatedAt: ago(20 - i),
    };
  });

  const days = Array.from({ length: 90 }, (_, k) => {
    const offset = 89 - k;
    const date = ago(offset).slice(0, 10);
    const day = {
      date,
      deposits: { count: 0, amountMinor: 0 },
      withdrawals: { count: 0, amountMinor: 0 },
      transfers: { count: 0, amountMinor: 0 },
    };
    transactions.forEach((t) => {
      if (t.createdAt.slice(0, 10) !== date) return;
      const bucket = day[t.type + 's'];
      bucket.count += 1;
      bucket.amountMinor += t.amountMinor;
    });
    return day;
  });

  BM.data = {
    now: new Date(now).toISOString(),
    today: '2026-11-27',
    customers,
    accounts,
    transactions,
    employees,
    permissions,
    roles,
    sessionRoles,
    audit,
    days,
    settings: {
      bankName: 'BankManager Demo',
      currency: 'ILS',
      timezone: 'Asia/Jerusalem',
      updatedBy: ref(employees[0]),
      updatedAt: ago(2, 100),
    },
    currentUser: (roleKey) =>
      employees.find(
        (e) => e.roleKey === roleKey && !e.activationPending && e.status === 'active',
      ) || employees[0],
    customerById: (id) => customerById.get(id),
    accountById: (id) => accounts.find((a) => a.id === id),
    totals: () => {
      const byStatus = { active: 0, suspended: 0, inactive: 0 };
      customers.forEach((c) => (byStatus[c.status] += 1));
      return {
        totalBalanceMinor: accounts.reduce((sum, a) => sum + a.balanceMinor, 0),
        customers: { total: customers.length, byStatus },
        activeAccounts: accounts.filter((a) => a.status === 'active').length,
        today: days[days.length - 1],
      };
    },
    /** Stable examples used by detail screens and the transaction flows. */
    example: {
      customer: customers[0],
      suspendedCustomer: customers[5],
      inactiveCustomer: customers[11],
      account: open[0],
      secondAccount: open[1],
      frozenAccount: open[3],
      zeroAccount: zero,
      closedAccount: accounts.find((a) => a.status === 'closed'),
    },
  };
})();
