/**
 * Stage 09 on the real API, database, and client (synthetic data only): DSH-01 figures
 * equal the stored data, transfers are never deposits or withdrawals, and the total
 * balance is the sum of account balances (BR-RPT-02, AC-FUN-08); every dashboard element
 * follows its BR-RPT-05 permission and nothing unauthorized is requested (T-SEC-23); a
 * quick action performs a deposit and the figures follow (D9-12); RPT-01 to 04 keep the
 * range in the address, refuse an invalid range without a request (BR-RPT-03, OI-15),
 * and `reports.view` alone grants them (OI-06, AC-FUN-09).
 *
 * Ledger fixtures are inserted at chosen instants and do not change balances, so a
 * figure that derived balances from movements could not match.
 */
import { expect, type Locator, type Page, type Response, test } from '@playwright/test';
import {
  apiCall,
  data,
  heading,
  isApi,
  type Person,
  signIn,
  syntheticEmail,
  syntheticPassword,
} from './support/app.js';

test.beforeEach(() => {
  data({ command: 'reset' });
});
test.afterAll(() => {
  data({ command: 'reset' });
});

const NO_ACCESS = 'You do not have access to this page';
const DAY_MS = 86_400_000;

const TELLER = [
  'dashboard.view',
  'customers.view',
  'accounts.view',
  'transactions.view',
  'transactions.deposit',
  'transactions.withdraw',
  'transactions.transfer',
];

interface Employee extends Person {
  id: string;
}

function employee(permissions: readonly string[], firstName: string, lastName = 'Haddad') {
  const person = {
    email: syntheticEmail(),
    password: syntheticPassword(),
    firstName,
    lastName,
  };
  const { id } = data({ command: 'employee', ...person, state: 'active', permissions }) as {
    id: string;
  };
  return { ...person, id } satisfies Employee;
}

/** Calendar date arithmetic on `YYYY-MM-DD`, as the client and server do it. */
const addDays = (date: string, days: number) =>
  new Date(Date.parse(`${date}T00:00:00Z`) + days * DAY_MS).toISOString().slice(0, 10);

interface Bank {
  today: string;
  accounts: { a: Account; b: Account; frozen: Account; closed: Account };
  transactions: { id: string; transactionNumber: string }[];
}

interface Account {
  id: string;
  accountNumber: string;
}

/**
 * Three customers (one per status) and four accounts: current active ₪5,000.00, savings
 * active ₪2,500.00, current frozen ₪1,000.00, current closed (zero). Total ₪8,500.00; two
 * active accounts. Today: deposits ₪123.45 and ₪100.00, a withdrawal of ₪50.00, a
 * transfer of ₪700.00. Earlier: a deposit of ₪400.00 three days ago, a withdrawal of
 * ₪200.00 ten days ago, a deposit of ₪999.00 45 days ago, and one of ₪0.01 100 days ago.
 */
function seedBank(performer: string): Bank {
  // Two days ago: inside the default 30-date range of the reports.
  const addedAt = new Date(Date.now() - 2 * DAY_MS).toISOString();
  const customers = data({
    command: 'customers',
    customers: [
      { firstName: 'Lina', lastName: 'Mansour', status: 'active', createdAt: addedAt },
      { firstName: 'Omar', lastName: 'Saleh', status: 'suspended', createdAt: addedAt },
      { firstName: 'Rana', lastName: 'Khalil', status: 'inactive', createdAt: addedAt },
    ],
  }) as { id: string }[];
  const owner = customers[0];
  if (owner === undefined) throw new Error('No customer was created.');
  const account = (
    status: 'active' | 'frozen' | 'closed',
    balanceMinor: number,
    accountType: 'current' | 'savings' = 'current',
  ) =>
    data({
      command: 'account-fixture',
      customerId: owner.id,
      status,
      balanceMinor,
      accountType,
      createdAt: addedAt,
    }) as Account;
  const accounts = {
    a: account('active', 500_000),
    b: account('active', 250_000, 'savings'),
    frozen: account('frozen', 100_000),
    closed: account('closed', 0),
  };
  const { a, b } = accounts;
  const entry = (
    type: 'deposit' | 'withdrawal' | 'transfer',
    amountMinor: number,
    daysAgo: number,
  ) => ({
    type,
    amountMinor,
    daysAgo,
    performedById: performer,
    ...(type === 'deposit' ? { destinationAccountId: a.id } : {}),
    ...(type === 'withdrawal' ? { sourceAccountId: a.id } : {}),
    ...(type === 'transfer' ? { sourceAccountId: a.id, destinationAccountId: b.id } : {}),
  });
  const { today, transactions } = data({
    command: 'transactions-fixture',
    entries: [
      entry('deposit', 1, 100),
      entry('deposit', 99_900, 45),
      entry('withdrawal', 20_000, 10),
      entry('deposit', 40_000, 3),
      entry('deposit', 12_345, 0),
      { ...entry('deposit', 10_000, 0), destinationAccountId: b.id },
      entry('withdrawal', 5_000, 0),
      entry('transfer', 70_000, 0),
    ],
  }) as Pick<Bank, 'today' | 'transactions'>;
  return { today, accounts, transactions };
}

/** A StatCard by its exact label (the card has no role of its own). */
const stat = (scope: Page | Locator, label: string) =>
  scope.locator(
    `xpath=.//div[contains(concat(' ', normalize-space(@class), ' '), ' rounded-card ')][div/span[normalize-space()='${label}']]`,
  );

async function expectStat(scope: Page | Locator, label: string, value: string, caption?: string) {
  const card = stat(scope, label);
  await expect(card).toHaveCount(1);
  await expect(card).toContainText(value);
  if (caption !== undefined) await expect(card).toContainText(caption);
}

/** Every Stage 09 read the page sends from now on: path and query. */
function figureRequests(page: Page): string[] {
  const seen: string[] = [];
  page.on('request', (request) => {
    const url = new URL(request.url());
    if (/^\/api\/v1\/(dashboard|reports)\//.test(url.pathname)) {
      seen.push(`${url.pathname.replace('/api/v1', '')}${url.search}`);
    }
  });
  return seen;
}

interface SummaryAnswer {
  status: number;
  data: Record<string, unknown>;
  authorization: string | undefined;
}

/**
 * The next API-40 answer whose body can be read. The body is read as soon as it arrives.
 * A request that the page abandoned (a query cancelled on remount in development) has
 * no body; the listener then waits for the next answer instead of failing.
 */
function summaryAnswer(page: Page): Promise<SummaryAnswer> {
  return new Promise((resolve) => {
    const listener = (response: Response) => {
      if (!isApi(response.url(), '/dashboard/summary')) return;
      Promise.all([response.json(), response.request().allHeaders()]).then(
        ([body, headers]) => {
          page.off('response', listener);
          resolve({
            status: response.status(),
            data: (body as { data: Record<string, unknown> }).data,
            authorization: headers['authorization'],
          });
        },
        () => undefined,
      );
    };
    page.on('response', listener);
  });
}

async function summaryOf(answer: Promise<SummaryAnswer>) {
  const { status, data } = await answer;
  expect(status).toBe(200);
  return data;
}

const quickActions = (page: Page) => page.getByRole('navigation', { name: 'Quick actions' });
const sidebarLinks = (page: Page) =>
  page.getByRole('complementary', { name: 'Primary' }).getByRole('link');

/** Opens "View as table" of the activity chart and returns its rows (header first). */
async function activityRows(page: Page, days: number) {
  const card = page.locator('figure').filter({ hasText: 'View as table' }).first();
  const details = card.locator('details');
  if ((await details.getAttribute('open')) === null) {
    await card.getByText('View as table', { exact: true }).click();
  }
  const region = page.getByRole('region', {
    name: `Daily transaction amounts, last ${String(days)} days data`,
  });
  await expect(region).toBeVisible();
  return region.getByRole('row');
}

test('DSH-01 figures equal the stored data; transfers stay apart; balances come from accounts (AC-FUN-08)', async ({
  page,
}) => {
  const teller = employee(TELLER, 'Teller');
  const bank = seedBank(teller.id);
  const requests = figureRequests(page);
  const answer = summaryAnswer(page);
  await signIn(page, teller);
  await heading(page, 'Overview');

  // The answer itself: exact integers, transfers apart, the balance of the accounts.
  const summary = await summaryOf(answer);
  expect(summary).toMatchObject({
    totalBalanceMinor: 850_000,
    customers: { total: 3, byStatus: { active: 1, suspended: 1, inactive: 1 } },
    activeAccounts: 2,
    today: {
      date: bank.today,
      deposits: { count: 2, amountMinor: 22_345 },
      withdrawals: { count: 1, amountMinor: 5_000 },
      transfers: { count: 1, amountMinor: 70_000 },
    },
  });

  await expectStat(page, 'Total customer balances', '₪8,500.00');
  await expectStat(page, 'Customers', '3');
  await expectStat(page, 'Active accounts', '2');
  await expectStat(page, 'Deposits today', '₪223.45', '2 deposits');
  await expectStat(page, 'Withdrawals today', '₪50.00', '1 withdrawal');
  await expectStat(page, 'Transfers today', '₪700.00', '1 transfer');
  await expect(
    page.getByRole('img', {
      name: /^Customers by status: Active 1, \d+%; Suspended 1, \d+%; Inactive 1, \d+%$/,
    }),
  ).toBeVisible();

  // The 30-day series: one row per date, today last, with the three types apart.
  const rows = await activityRows(page, 30);
  await expect(rows).toHaveCount(31);
  const todayRow = rows.last();
  await expect(todayRow.getByRole('cell')).toHaveText(['₪223.45', '₪50.00', '₪700.00']);
  // Row 30 is today: k days ago is row 30 - k.
  await expect(rows.nth(30 - 3)).toContainText('₪400.00');
  await expect(rows.nth(30 - 10)).toContainText('₪200.00');
  await expect(page.getByRole('region', { name: /data$/ })).not.toContainText('₪999.00');

  // Recent transactions, newest first: the transfer, then today's withdrawal.
  const recent = page.getByRole('table', { name: 'Recent transactions' });
  const recentRows = recent.getByRole('row');
  await expect(recentRows).toHaveCount(1 + bank.transactions.length);
  const newest = bank.transactions.at(-1);
  if (newest === undefined) throw new Error('No transaction was seeded.');
  await expect(recentRows.nth(1)).toContainText(newest.transactionNumber);
  await expect(recentRows.nth(1)).toContainText('₪700.00');
  await expect(recentRows.nth(2)).toContainText('₪50.00');

  expect(requests).toEqual(
    expect.arrayContaining([
      '/dashboard/summary',
      '/dashboard/activity?days=30',
      '/dashboard/recent-transactions?limit=10',
    ]),
  );
});

test('BR-RPT-05: each element follows its permission, and nothing else is requested (T-SEC-23)', async ({
  browser,
}) => {
  test.setTimeout(240_000);
  const teller = employee(TELLER, 'Teller');
  seedBank(teller.id);

  const cases: {
    name: string;
    permissions: string[];
    keys: string[];
    shown: string[];
    money: boolean;
  }[] = [
    { name: 'dashboard.view only', permissions: [], keys: [], shown: [], money: false },
    {
      name: '+ customers.view',
      permissions: ['customers.view'],
      keys: ['customers'],
      shown: ['Customers'],
      money: false,
    },
    {
      name: '+ accounts.view',
      permissions: ['accounts.view'],
      keys: ['totalBalanceMinor', 'activeAccounts'],
      shown: ['Total customer balances', 'Active accounts'],
      money: false,
    },
    {
      name: '+ transactions.view',
      permissions: ['transactions.view'],
      keys: ['today'],
      shown: ['Deposits today', 'Withdrawals today', 'Transfers today'],
      money: true,
    },
  ];
  const ALL_CARDS = [
    'Total customer balances',
    'Customers',
    'Active accounts',
    'Deposits today',
    'Withdrawals today',
    'Transfers today',
  ];

  for (const entry of cases) {
    await test.step(entry.name, async () => {
      const context = await browser.newContext();
      const tab = await context.newPage();
      const requests = figureRequests(tab);
      const answer = summaryAnswer(tab);
      await signIn(tab, employee(['dashboard.view', ...entry.permissions], 'Viewer'));
      await heading(tab, 'Overview');
      const summary = await summaryOf(answer);
      // Unauthorized values are absent from the answer, not empty.
      expect(Object.keys(summary).sort()).toEqual(['asOf', ...entry.keys].sort());

      if (entry.shown.length === 0) {
        await expect(
          tab.getByRole('heading', { name: 'Nothing to summarize for your role' }),
        ).toBeVisible();
      }
      for (const label of ALL_CARDS) {
        await expect(stat(tab, label), `${entry.name}: ${label}`).toHaveCount(
          entry.shown.includes(label) ? 1 : 0,
        );
      }
      await expect(tab.getByRole('heading', { name: 'Customers by status' })).toHaveCount(
        entry.permissions.includes('customers.view') ? 1 : 0,
      );
      await expect(tab.getByRole('heading', { name: 'Transaction activity' })).toHaveCount(
        entry.money ? 1 : 0,
      );
      await expect(tab.getByRole('heading', { name: 'Recent transactions' })).toHaveCount(
        entry.money ? 1 : 0,
      );
      // No quick action is permitted by any of these sets.
      await expect(quickActions(tab)).toHaveCount(0);
      // Reports: no navigation item and no page without `reports.view`.
      await expect(sidebarLinks(tab).filter({ hasText: 'Reports' })).toHaveCount(0);

      if (entry.money) {
        await expect
          .poll(() => requests)
          .toEqual(
            expect.arrayContaining([
              '/dashboard/activity?days=30',
              '/dashboard/recent-transactions?limit=10',
            ]),
          );
      } else {
        // Leave time for any late request, then prove none was sent.
        await tab.waitForTimeout(1_500);
        expect(requests.filter((path) => !path.startsWith('/dashboard/summary'))).toEqual([]);

        // The server refuses them as well (403), with the session's own token.
        const { authorization } = await answer;
        if (authorization === undefined) throw new Error('The summary request had no token.');
        for (const route of ['/dashboard/activity?days=30', '/dashboard/recent-transactions']) {
          const response = await apiCall(tab.request, 'get', route, {
            headers: { Authorization: authorization },
          });
          expect(response.status(), route).toBe(403);
        }
      }

      const before = requests.length;
      await tab.goto('/reports');
      await heading(tab, NO_ACCESS);
      await tab.waitForTimeout(500);
      expect(requests.slice(before).filter((path) => path.startsWith('/reports/'))).toEqual([]);
      await context.close();
    });
  }
});

test('quick actions follow the BR-RPT-05 map', async ({ browser }) => {
  test.setTimeout(180_000);
  const cases: { permissions: string[]; actions: string[] }[] = [
    {
      permissions: [
        'accounts.view',
        'transactions.deposit',
        'transactions.withdraw',
        'transactions.transfer',
      ],
      actions: ['Deposit', 'Withdraw', 'Transfer'],
    },
    // A money permission without accounts.view offers nothing.
    { permissions: ['transactions.deposit', 'transactions.transfer'], actions: [] },
    { permissions: ['accounts.view', 'transactions.withdraw'], actions: ['Withdraw'] },
    { permissions: ['customers.create'], actions: ['New customer'] },
    // Opening an account needs customers.view as well.
    { permissions: ['accounts.create'], actions: [] },
    {
      permissions: ['accounts.create', 'customers.view', 'customers.create'],
      actions: ['New customer', 'Open account'],
    },
  ];
  for (const entry of cases) {
    const context = await browser.newContext();
    const page = await context.newPage();
    await signIn(page, employee(['dashboard.view', ...entry.permissions], 'Actor'));
    await heading(page, 'Overview');
    if (entry.actions.length === 0) {
      await expect(quickActions(page), entry.permissions.join(' ')).toHaveCount(0);
    } else {
      await expect(quickActions(page).getByRole('button'), entry.permissions.join(' ')).toHaveText(
        entry.actions,
      );
    }
    await context.close();
  }
});

test('a quick-action deposit uses the existing dialog, and the figures follow (D9-12)', async ({
  page,
}) => {
  test.setTimeout(120_000);
  const teller = employee(TELLER, 'Teller');
  const { accounts } = seedBank(teller.id);
  await signIn(page, teller);
  await heading(page, 'Overview');
  await expectStat(page, 'Deposits today', '₪223.45', '2 deposits');

  await quickActions(page).getByRole('button', { name: 'Deposit', exact: true }).click();
  const dialog = page.getByRole('dialog', { name: 'New deposit' });
  await expect(dialog.getByRole('textbox', { name: 'Description' })).toBeVisible();
  await dialog.getByRole('radio', { name: new RegExp(accounts.a.accountNumber) }).check();
  await dialog.getByRole('textbox', { name: 'Amount' }).fill('100');
  await dialog.getByRole('textbox', { name: 'Description' }).fill('Synthetic dashboard deposit');
  await dialog.getByRole('button', { name: 'Review' }).click();
  const review = page.getByRole('dialog', { name: 'Review deposit' });
  const refreshed = summaryAnswer(page);
  await review.getByRole('button', { name: 'Deposit ₪100.00' }).click();
  const receipt = page.getByRole('dialog', { name: 'Deposit completed' });
  await expect(receipt).toBeVisible();
  await receipt.getByRole('button', { name: 'Done' }).click();
  await refreshed;

  // The real deposit moved money: the balance and today's figures are read again.
  await expectStat(page, 'Deposits today', '₪323.45', '3 deposits');
  await expectStat(page, 'Total customer balances', '₪8,600.00');
  await expectStat(page, 'Transfers today', '₪700.00', '1 transfer');
  const recent = page.getByRole('table', { name: 'Recent transactions' }).getByRole('row');
  await expect(recent.nth(1)).toContainText('₪100.00');
  const rows = await activityRows(page, 30);
  await expect(rows.last().getByRole('cell')).toHaveText(['₪323.45', '₪50.00', '₪700.00']);
});

test('the activity range is 7, 30, or 90 days, in the address, with aria-current', async ({
  page,
}) => {
  const viewer = employee(['dashboard.view', 'transactions.view'], 'Viewer');
  seedBank(viewer.id);
  const requests = figureRequests(page);
  await signIn(page, viewer);
  await heading(page, 'Overview');
  const range = page.getByRole('navigation', { name: 'Activity range' });
  await expect(range.getByRole('link', { name: '30 days' })).toHaveAttribute(
    'aria-current',
    'page',
  );

  await range.getByRole('link', { name: '7 days' }).click();
  await expect(page).toHaveURL(/\/\?days=7$/);
  await expect(range.getByRole('link', { name: '7 days' })).toHaveAttribute('aria-current', 'page');
  await expect(range.getByRole('link', { name: '30 days' })).not.toHaveAttribute(
    'aria-current',
    'page',
  );
  await expect(await activityRows(page, 7)).toHaveCount(8);
  expect(requests).toContain('/dashboard/activity?days=7');

  await range.getByRole('link', { name: '90 days' }).click();
  await expect(page).toHaveURL(/\/\?days=90$/);
  await expect(range.getByRole('link', { name: '90 days' })).toHaveAttribute(
    'aria-current',
    'page',
  );
  const rows = await activityRows(page, 90);
  await expect(rows).toHaveCount(91);
  // 45 days ago is inside 90 days; 100 days ago is not.
  await expect(rows.nth(90 - 45)).toContainText('₪999.00');
  await expect(page.getByRole('region', { name: /90 days data$/ })).not.toContainText('₪0.01');

  // Any other value falls back to 30 (D9-11).
  const beforeFallback = requests.length;
  await page.goto('/?days=13');
  await heading(page, 'Overview');
  await expect(range.getByRole('link', { name: '30 days' })).toHaveAttribute(
    'aria-current',
    'page',
  );
  await expect.poll(() => requests.slice(beforeFallback)).toContain('/dashboard/activity?days=30');
  expect(requests.filter((path) => path.includes('days=13'))).toEqual([]);
});

test('a recent transaction opens its details, and View all opens the list', async ({ page }) => {
  const viewer = employee(['dashboard.view', 'transactions.view', 'accounts.view'], 'Viewer');
  const bank = seedBank(viewer.id);
  const newest = bank.transactions.at(-1);
  if (newest === undefined) throw new Error('No transaction was seeded.');
  await signIn(page, viewer);
  await heading(page, 'Overview');

  await page
    .getByRole('table', { name: 'Recent transactions' })
    .getByRole('link', { name: new RegExp(newest.transactionNumber) })
    .click();
  const details = page.getByRole('dialog', { name: `Transfer ${newest.transactionNumber}` });
  await expect(details).toBeVisible();
  await expect(details).toContainText('₪700.00');
  await expect(details).toContainText(bank.accounts.a.accountNumber);
  await expect(details).toContainText(bank.accounts.b.accountNumber);
  await page.keyboard.press('Escape');
  await expect(details).toBeHidden();

  await page.getByRole('link', { name: 'View all transactions' }).click();
  await heading(page, 'Transactions');
});

test('RPT-01 to 04: reports.view alone, default range, range in the address, invalid ranges send nothing (AC-FUN-09)', async ({
  page,
}) => {
  test.setTimeout(180_000);
  const teller = employee(TELLER, 'Teller');
  const bank = seedBank(teller.id);
  const { today } = bank;
  const from30 = addDays(today, -29);
  const reader = employee(['reports.view'], 'Reader');
  const requests = figureRequests(page);
  await signIn(page, reader);

  // reports.view alone: the navigation item and the page.
  await expect(sidebarLinks(page)).toHaveText(['Reports']);
  await page.goto('/reports');
  await heading(page, 'Reports');
  const from = page.getByLabel('From', { exact: true });
  const to = page.getByLabel('To', { exact: true });
  await expect(from).toHaveValue(from30);
  await expect(to).toHaveValue(today);
  await expect.poll(() => requests).toContain(`/reports/financial?from=${from30}&to=${today}`);

  await test.step('RPT-01 figures for the last 30 business dates', async () => {
    await expectStat(page, 'Deposits', '₪623.45', '3 deposits');
    await expectStat(page, 'Withdrawals', '₪250.00', '2 withdrawals');
    await expectStat(page, 'Net external flow', '₪373.45');
    await expectStat(page, 'Transfer volume', '₪700.00', '1 transfer');
    await expectStat(page, 'Total customer balances', '₪8,500.00');
  });

  await test.step('a changed range is in the address and in the figures', async () => {
    const from60 = addDays(today, -59);
    await from.fill(from60);
    await expect(page).toHaveURL(new RegExp(`from=${from60}&to=${today}`));
    await expect.poll(() => requests).toContain(`/reports/financial?from=${from60}&to=${today}`);
    // ₪223.45 today + ₪400.00 (3 days ago) + ₪999.00 (45 days ago).
    await expectStat(page, 'Deposits', '₪1,622.45', '4 deposits');
    // Current balances ignore the range.
    await expectStat(page, 'Total customer balances', '₪8,500.00');
  });

  await test.step('From after To: a field error and no request', async () => {
    const before = requests.length;
    await from.fill(addDays(today, 1));
    await expect(page.getByText('The end date must not be before the start date.')).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Correct the date range' })).toBeVisible();
    await expect(stat(page, 'Deposits')).toHaveCount(0);
    await page.waitForTimeout(1_000);
    expect(requests.slice(before)).toEqual([]);
  });

  await test.step('367 days: a field error and no request; 366 days is accepted', async () => {
    const before = requests.length;
    await from.fill(addDays(today, -366));
    await expect(page.getByText('Choose a range of at most 366 days.')).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Correct the date range' })).toBeVisible();
    await page.waitForTimeout(1_000);
    expect(requests.slice(before)).toEqual([]);

    const from366 = addDays(today, -365);
    await from.fill(from366);
    await expect(page.getByText('Choose a range of at most 366 days.')).toBeHidden();
    await expect.poll(() => requests).toContain(`/reports/financial?from=${from366}&to=${today}`);
    // The 100-day-old deposit of ₪0.01 is now inside.
    await expectStat(page, 'Deposits', '₪1,622.46', '5 deposits');
  });

  const from366 = addDays(today, -365);
  await test.step('a tab keeps the range (RPT-02)', async () => {
    await page
      .getByRole('navigation', { name: 'Report type' })
      .getByRole('link', { name: 'Customers' })
      .click();
    await expect(page).toHaveURL(
      new RegExp(`/reports\\?report=customers&from=${from366}&to=${today}$`),
    );
    await expect(from).toHaveValue(from366);
    await expect.poll(() => requests).toContain(`/reports/customers?from=${from366}&to=${today}`);
    await expectStat(page, 'New customers', '3');
    await expect(page.getByRole('heading', { name: '3 customers in total' })).toBeVisible();
  });

  await test.step('RPT-03 counts and current balances', async () => {
    await page
      .getByRole('navigation', { name: 'Report type' })
      .getByRole('link', { name: 'Accounts' })
      .click();
    await expect(page).toHaveURL(new RegExp(`report=accounts&from=${from366}&to=${today}$`));
    await expectStat(page, 'Accounts opened', '4');
    await expectStat(page, 'Accounts closed', '1');
    const balances = page.getByRole('heading', { name: 'Current balance by account type' });
    await expect(balances).toBeVisible();
    await expect(page.getByRole('main')).toContainText('₪6,000.00');
    await expect(page.getByRole('main')).toContainText('₪2,500.00');
  });

  await test.step('RPT-04 names the employee by the minimal reference only (OI-06)', async () => {
    const answer = page.waitForResponse((response) => isApi(response.url(), '/reports/employees'));
    await page
      .getByRole('navigation', { name: 'Report type' })
      .getByRole('link', { name: 'Employee activity' })
      .click();
    const body = (await (await answer).json()) as {
      data: { employee: Record<string, unknown> }[];
    };
    expect(body.data).toHaveLength(1);
    expect(Object.keys(body.data[0]?.employee ?? {}).sort()).toEqual([
      'employeeNumber',
      'firstName',
      'id',
      'lastName',
    ]);
    const table = page.getByRole('table', { name: 'Employee activity' });
    await expect(table.getByRole('columnheader')).toHaveText([
      'Employee',
      'Number',
      'Deposits',
      'Withdrawals',
      'Transfers',
    ]);
    await expect(table.getByRole('row').nth(1)).toContainText('Teller Haddad');
    await expect(table.getByRole('row').nth(1)).not.toContainText(teller.email);
  });

  await test.step('an invalid range in the address requests nothing', async () => {
    const before = requests.length;
    await page.goto(`/reports?report=financial&from=${today}&to=${addDays(today, -1)}`);
    await heading(page, 'Reports');
    await expect(page.getByText('The end date must not be before the start date.')).toBeVisible();
    await page.waitForTimeout(1_000);
    expect(requests.slice(before)).toEqual([]);
  });
});

test('RPT-04 sort and pagination live in the address', async ({ page }) => {
  test.setTimeout(120_000);
  const teller = employee(TELLER, 'Teller');
  const { accounts } = seedBank(teller.id);
  const lastNames = [
    'Abbas',
    'Bishara',
    'Daher',
    'Elias',
    'Farah',
    'Ghanem',
    'Habib',
    'Issa',
    'Jaber',
    'Kanaan',
    'Lahham',
    'Mansour',
    'Nasser',
    'Odeh',
    'Qasem',
    'Rizk',
    'Sabbagh',
    'Tamer',
    'Usta',
    'Wakim',
    'Yassin',
    'Zidan',
  ];
  const staff = data({ command: 'staff', lastNames }) as {
    id: string;
    employeeNumber: string;
    lastName: string;
  }[];
  data({
    command: 'transactions-fixture',
    entries: staff.map((member) => ({
      type: 'deposit',
      amountMinor: 1_000,
      destinationAccountId: accounts.a.id,
      performedById: member.id,
    })),
  });
  // 22 staff and the teller ("Haddad").
  const everyone = [...staff.map(({ lastName }) => ({ lastName })), { lastName: 'Haddad' }];
  const byName = everyone.toSorted((a, b) => a.lastName.localeCompare(b.lastName));

  await signIn(page, employee(['reports.view'], 'Reader'));
  await page.goto('/reports?report=employees');
  await heading(page, 'Reports');
  const table = page.getByRole('table', { name: 'Employee activity' });
  const names = () => table.getByRole('row').locator('th[scope=row]');
  const rows = table.getByRole('row');

  // Default: last name ascending, 20 per page.
  await expect(rows).toHaveCount(21);
  await expect(table.getByRole('columnheader', { name: 'Employee' })).toHaveAttribute(
    'aria-sort',
    'ascending',
  );
  await expect(names()).toHaveText(
    byName.slice(0, 20).map(({ lastName }) => new RegExp(`${lastName}$`)),
  );

  await page.getByRole('button', { name: 'Next page' }).click();
  await expect(page).toHaveURL(/[?&]page=2(&|$)/);
  await expect(rows).toHaveCount(4);
  await expect(names()).toHaveText(
    byName.slice(20).map(({ lastName }) => new RegExp(`${lastName}$`)),
  );

  // Sorting by number returns to the first page and is kept in the address.
  await table.getByRole('button', { name: 'Number' }).click();
  await expect(page).toHaveURL(/[?&]sort=employeeNumber(&|$)/);
  await expect(page).not.toHaveURL(/[?&]page=/);
  await expect(table.getByRole('columnheader', { name: 'Number' })).toHaveAttribute(
    'aria-sort',
    'ascending',
  );
  const numbers = await table.getByRole('row').locator('td:nth-child(2)').allTextContents();
  expect(numbers).toHaveLength(20);
  expect(numbers).toEqual(numbers.toSorted());

  // The address alone restores the state.
  await page.reload();
  await heading(page, 'Reports');
  await expect(table.getByRole('columnheader', { name: 'Number' })).toHaveAttribute(
    'aria-sort',
    'ascending',
  );
  await expect(page).toHaveURL(/report=employees/);
});
