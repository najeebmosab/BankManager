/**
 * Stage 09 visual and accessibility evidence on the real API and database (synthetic data
 * only): DSH-01 (empty, default with data, chart table open, restricted roles) and RPT-01
 * to 04 (empty, default, invalid range; RPT-01 also a range that is too long) at four
 * widths; captured for the visual comparison, scanned by axe with every rule enabled
 * (level AAA, experimental, and deprecated results are recorded but do not fail), and
 * checked for page overflow. A keyboard test covers the quick actions, the activity
 * range, the chart table, and the report tabs and range. Automation is not a WCAG claim.
 */
import { appendFileSync, mkdirSync } from 'node:fs';
import path from 'node:path';
import AxeBuilder from '@axe-core/playwright';
import { expect, type Locator, type Page, test } from '@playwright/test';
import axe from 'axe-core';
import { animationsDone, inspectLayout } from '../ui/support.js';
import {
  data,
  heading,
  type Person,
  signIn,
  syntheticEmail,
  syntheticPassword,
} from './support/app.js';

const OUTPUT = path.resolve(import.meta.dirname, '../../test-results/stage09-captures');

const rules = Object.fromEntries(
  axe.getRules().map((rule) => [rule.ruleId, { enabled: true }] as const),
);
const advisory = new Set(
  axe
    .getRules()
    .filter((rule) =>
      rule.tags.some((tag) => ['wcag2aaa', 'experimental', 'deprecated'].includes(tag)),
    )
    .map((rule) => rule.ruleId),
);

const VIEWPORTS = [
  [1440, 900],
  [768, 1024],
  [390, 844],
  [320, 720],
] as const;

/** Every quick action, every dashboard figure, and the reports. */
const MANAGER = [
  'dashboard.view',
  'customers.view',
  'customers.create',
  'accounts.view',
  'accounts.create',
  'transactions.view',
  'transactions.deposit',
  'transactions.withdraw',
  'transactions.transfer',
  'reports.view',
];

const REPORTS = [
  ['RPT-01', 'financial'],
  ['RPT-02', 'customers'],
  ['RPT-03', 'accounts'],
  ['RPT-04', 'employees'],
] as const;

const DAY_MS = 86_400_000;

test.use({ contextOptions: { reducedMotion: 'reduce' } });

test.beforeAll(() => {
  mkdirSync(OUTPUT, { recursive: true });
});
test.beforeEach(() => {
  // Each width starts from an empty bank, so that the empty states are real.
  data({ command: 'reset' });
});
test.afterAll(() => {
  data({ command: 'reset' });
});

function employee(permissions: readonly string[], firstName: string) {
  const person: Person = {
    email: syntheticEmail(),
    password: syntheticPassword(),
    firstName,
    lastName: 'Haddad',
  };
  const { id } = data({ command: 'employee', ...person, state: 'active', permissions }) as {
    id: string;
  };
  return { ...person, id };
}

const addDays = (date: string, days: number) =>
  new Date(Date.parse(`${date}T00:00:00Z`) + days * DAY_MS).toISOString().slice(0, 10);

/** Today's business date (Asia/Jerusalem). */
const businessToday = () =>
  new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Jerusalem',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(new Date());

/** Customers, accounts, and movements over the last 30 business dates. */
function seed(performer: string) {
  const addedAt = new Date(Date.now() - 3 * DAY_MS).toISOString();
  const customers = data({
    command: 'customers',
    customers: [
      { firstName: 'Lina', lastName: 'Mansour', status: 'active', createdAt: addedAt },
      { firstName: 'Omar', lastName: 'Saleh', status: 'active', createdAt: addedAt },
      { firstName: 'Rana', lastName: 'Khalil', status: 'suspended', createdAt: addedAt },
      { firstName: 'Sami', lastName: 'Haddad', status: 'inactive' },
    ],
  }) as { id: string }[];
  const owner = customers[0];
  if (owner === undefined) throw new Error('No customer was created.');
  const account = (
    status: 'active' | 'frozen' | 'closed',
    balanceMinor: number,
    accountType: 'current' | 'savings',
  ) =>
    data({
      command: 'account-fixture',
      customerId: owner.id,
      status,
      balanceMinor,
      accountType,
      createdAt: addedAt,
    }) as { id: string; accountNumber: string };
  const a = account('active', 12_345_678, 'current');
  const b = account('active', 4_250_000, 'savings');
  account('frozen', 310_000, 'current');
  account('closed', 0, 'savings');
  const staff = data({ command: 'staff', lastNames: ['Abbas', 'Bishara', 'Daher'] }) as {
    id: string;
  }[];
  const performers = [performer, ...staff.map(({ id }) => id)];
  const entries = Array.from({ length: 24 }, (_, index) => {
    const type = (['deposit', 'withdrawal', 'transfer'] as const)[index % 3] ?? 'deposit';
    return {
      type,
      amountMinor: 25_000 + ((index * 7_919) % 180_000),
      daysAgo: (index * 5) % 29,
      performedById: performers[index % performers.length] ?? performer,
      ...(type === 'deposit' ? { destinationAccountId: a.id } : {}),
      ...(type === 'withdrawal' ? { sourceAccountId: a.id } : {}),
      ...(type === 'transfer' ? { sourceAccountId: a.id, destinationAccountId: b.id } : {}),
    };
  });
  data({ command: 'transactions-fixture', entries });
}

async function check(page: Page, label: string, width: number): Promise<void> {
  await animationsDone(page);
  // Full page: the approved references are full-page captures.
  await page.screenshot({
    path: path.join(OUTPUT, `${label}-${String(width)}.png`),
    fullPage: true,
  });
  const result = await new AxeBuilder({ page }).options({ rules }).analyze();
  const blocking = result.violations
    .filter((entry) => !advisory.has(entry.id))
    .map((entry) => ({
      rule: entry.id,
      targets: entry.nodes.slice(0, 5).map((node) => node.target.join(' ')),
    }));
  const layout = await inspectLayout(page);
  appendFileSync(
    path.join(OUTPUT, 'report.jsonl'),
    `${JSON.stringify({
      label,
      width,
      passes: result.passes.length,
      blocking,
      advisory: result.violations.filter((e) => advisory.has(e.id)).map((e) => e.id),
      layout,
    })}\n`,
  );
  expect.soft(blocking, `${label} at ${String(width)}px`).toEqual([]);
  expect.soft(layout.pageOverflow, `${label} overflow at ${String(width)}px`).toBe(0);
}

/** The narrow layouts keep the range behind the Filters disclosure. */
async function showRange(page: Page) {
  const filters = page.getByRole('button', { name: /^Filters/ });
  if ((await filters.isVisible()) && (await filters.getAttribute('aria-expanded')) === 'false') {
    await filters.click();
  }
  await expect(page.getByLabel('From', { exact: true })).toBeVisible();
}

/** A report has loaded: its first section heading, or the employee table or its empty state. */
async function reportLoaded(page: Page, report: (typeof REPORTS)[number][1]) {
  const main = page.getByRole('main');
  const expected: Record<typeof report, Locator> = {
    financial: main.getByRole('heading', { name: 'Current balances' }),
    customers: main.getByRole('heading', { name: 'Customers by current status' }),
    accounts: main.getByRole('heading', { name: 'Current accounts and balances' }),
    employees: main
      .getByRole('table', { name: 'Employee activity' })
      .or(main.getByRole('list', { name: 'Employee activity' }))
      .or(main.getByRole('heading', { name: 'No employee activity in this period' })),
  };
  await expect(expected[report].first()).toBeVisible();
}

async function overviewLoaded(page: Page) {
  await heading(page, 'Overview');
  // The chart (its table stays closed until asked for), or the explained empty chart.
  await expect(
    page
      .getByRole('img', { name: /^Daily transaction amounts/ })
      .or(page.getByRole('heading', { name: 'No activity in this period' }))
      .first(),
  ).toBeVisible();
  await expect(
    page
      .getByRole('heading', { name: 'Recent transactions' })
      .or(page.getByRole('heading', { name: 'No transactions yet' }))
      .first(),
  ).toBeVisible();
}

for (const [width, height] of VIEWPORTS) {
  test(`Stage 09 screens at ${String(width)}x${String(height)}`, async ({ page, browser }) => {
    test.setTimeout(300_000);
    await page.setViewportSize({ width, height });
    const manager = employee(MANAGER, 'Visual');
    await signIn(page, manager);
    const today = businessToday();

    // Empty: nothing is stored yet.
    await page.goto('/');
    await overviewLoaded(page);
    await expect(page.getByRole('heading', { name: 'No activity in this period' })).toBeVisible();
    await check(page, 'DSH-01-empty', width);
    for (const [id, report] of REPORTS) {
      await page.goto(`/reports?report=${report}`);
      await heading(page, 'Reports');
      await reportLoaded(page, report);
      await check(page, `${id}-empty`, width);
    }

    // Default, with data.
    seed(manager.id);
    await page.goto('/');
    await overviewLoaded(page);
    await expect(page.getByRole('heading', { name: 'Recent transactions' })).toBeVisible();
    await check(page, 'DSH-01-default', width);
    await page.getByText('View as table', { exact: true }).first().click();
    await expect(page.getByRole('region', { name: /last 30 days data$/ })).toBeVisible();
    await check(page, 'DSH-01-chart-table', width);
    await page
      .getByRole('navigation', { name: 'Quick actions' })
      .getByRole('button')
      .first()
      .click();
    const deposit = page.getByRole('dialog', { name: 'New deposit' });
    await expect(deposit.getByRole('textbox', { name: 'Description' })).toBeVisible();
    await check(page, 'DSH-01-quick-deposit', width);
    await page.keyboard.press('Escape');
    await expect(deposit).toBeHidden();

    for (const [id, report] of REPORTS) {
      await page.goto(`/reports?report=${report}`);
      await heading(page, 'Reports');
      await reportLoaded(page, report);
      await check(page, `${id}-default`, width);
    }

    // Invalid ranges: a field error, nothing requested.
    for (const [id, report] of REPORTS) {
      await page.goto(`/reports?report=${report}&from=${today}&to=${addDays(today, -1)}`);
      await heading(page, 'Reports');
      await showRange(page);
      await expect(page.getByText('The end date must not be before the start date.')).toBeVisible();
      await check(page, `${id}-range-invalid`, width);
    }
    await page.goto(`/reports?report=financial&from=${addDays(today, -366)}&to=${today}`);
    await heading(page, 'Reports');
    await showRange(page);
    await expect(page.getByText('Choose a range of at most 366 days.')).toBeVisible();
    await check(page, 'RPT-01-range-too-long', width);

    // Restricted roles (BR-RPT-05).
    for (const [label, permissions] of [
      ['DSH-01-restricted-customers', ['dashboard.view', 'customers.view']],
      ['DSH-01-restricted-accounts', ['dashboard.view', 'accounts.view']],
      ['DSH-01-no-figures', ['dashboard.view']],
    ] as const) {
      const context = await browser.newContext({ reducedMotion: 'reduce' });
      const other = await context.newPage();
      await other.setViewportSize({ width, height });
      await signIn(other, employee(permissions, 'Restricted'));
      await heading(other, 'Overview');
      await expect(
        other
          .getByRole('heading', { name: 'Customers by status' })
          .or(other.getByText('Active accounts', { exact: true }))
          .or(other.getByRole('heading', { name: 'Nothing to summarize for your role' }))
          .first(),
      ).toBeVisible();
      await check(other, label, width);
      await context.close();
    }
  });
}

/** Presses Tab until the target has focus; fails after `limit` presses. */
async function tabTo(page: Page, target: Locator, limit = 60): Promise<void> {
  for (let press = 0; press < limit; press += 1) {
    if (await target.evaluate((element) => element === document.activeElement)) return;
    await page.keyboard.press('Tab');
  }
  await expect(target).toBeFocused();
}

const focusVisible = (target: Locator) =>
  target.evaluate((element) => {
    const style = getComputedStyle(element);
    return (
      element.matches(':focus-visible') &&
      (style.outlineStyle !== 'none' || style.boxShadow !== 'none')
    );
  });

test('Stage 09 controls work from the keyboard', async ({ page }) => {
  test.setTimeout(120_000);
  await page.setViewportSize({ width: 1440, height: 900 });
  const manager = employee(MANAGER, 'Keyboard');
  seed(manager.id);
  await signIn(page, manager);
  await page.goto('/');
  await overviewLoaded(page);

  // Quick actions: reachable, visibly focused, and Enter opens the dialog.
  const actions = page.getByRole('navigation', { name: 'Quick actions' });
  const depositAction = actions.getByRole('button', { name: 'Deposit', exact: true });
  await page.getByRole('heading', { level: 1, name: 'Overview' }).focus();
  await tabTo(page, depositAction);
  expect(await focusVisible(depositAction)).toBe(true);
  await page.keyboard.press('Enter');
  const dialog = page.getByRole('dialog', { name: 'New deposit' });
  await expect(dialog).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(dialog).toBeHidden();
  await expect(depositAction).toBeFocused();
  for (const name of ['Withdraw', 'Transfer', 'New customer', 'Open account']) {
    await page.keyboard.press('Tab');
    await expect(actions.getByRole('button', { name, exact: true })).toBeFocused();
  }

  // The activity range: links in the tab order; Enter changes the address.
  const range = page.getByRole('navigation', { name: 'Activity range' });
  const seven = range.getByRole('link', { name: '7 days' });
  await tabTo(page, seven);
  expect(await focusVisible(seven)).toBe(true);
  await page.keyboard.press('Enter');
  await expect(page).toHaveURL(/\/\?days=7$/);
  await expect(seven).toHaveAttribute('aria-current', 'page');

  // "View as table" toggles from the keyboard and reveals the table.
  const toggle = page.getByText('View as table', { exact: true }).first();
  await tabTo(page, toggle);
  expect(await focusVisible(toggle)).toBe(true);
  const table = page.getByRole('region', { name: 'Daily transaction amounts, last 7 days data' });
  await expect(table).toBeHidden();
  await page.keyboard.press('Enter');
  await expect(table).toBeVisible();
  await expect(table.getByRole('row')).toHaveCount(8);
  // The scroll region is itself reachable.
  await page.keyboard.press('Tab');
  await expect(table).toBeFocused();
  await page.keyboard.press('Shift+Tab');
  await expect(toggle).toBeFocused();
  await page.keyboard.press('Space');
  await expect(table).toBeHidden();

  // Reports: the tabs and the range are reachable; Enter switches the report.
  await page.goto('/reports');
  await heading(page, 'Reports');
  await reportLoaded(page, 'financial');
  const tabs = page.getByRole('navigation', { name: 'Report type' });
  const customers = tabs.getByRole('link', { name: 'Customers' });
  await page.getByRole('heading', { level: 1, name: 'Reports' }).focus();
  await tabTo(page, customers);
  expect(await focusVisible(customers)).toBe(true);
  await page.keyboard.press('Enter');
  await expect(page).toHaveURL(/report=customers/);
  await expect(customers).toHaveAttribute('aria-current', 'page');
  await reportLoaded(page, 'customers');
  const from = page.getByLabel('From', { exact: true });
  await tabTo(page, from);
  expect(await focusVisible(from)).toBe(true);
  // A date field has a stop per part (day, month, year): Tab moves through them to To.
  await page.keyboard.press('Tab');
  await tabTo(page, page.getByLabel('To', { exact: true }), 4);
});
