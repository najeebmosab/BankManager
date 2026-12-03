/**
 * Stage 05 gate G2 evidence on the real API and database: every new screen and dialog at
 * three widths, captured for the visual comparison, scanned by axe with every rule
 * enabled (level AAA, experimental, and deprecated results are recorded but do not fail),
 * and checked for page overflow and cut-off controls. Automation is not a WCAG claim.
 */
import { mkdirSync, appendFileSync } from 'node:fs';
import path from 'node:path';
import AxeBuilder from '@axe-core/playwright';
import { expect, type Locator, type Page, test } from '@playwright/test';
import axe from 'axe-core';
import { animationsDone, inspectLayout } from '../ui/support.js';
import { createPerson, data, heading, removeOwnMail, signIn, unknownEmail } from './support/app.js';

const OUTPUT = path.resolve(import.meta.dirname, '../../test-results/stage05-captures');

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
  [820, 1180],
  [390, 844],
] as const;

test.use({ contextOptions: { reducedMotion: 'reduce' } });

test.beforeAll(() => {
  data({ command: 'reset' });
  mkdirSync(OUTPUT, { recursive: true });
});
test.afterAll(() => {
  removeOwnMail();
  data({ command: 'reset' });
});

async function check(page: Page, label: string, width: number): Promise<void> {
  await animationsDone(page);
  await page.screenshot({ path: path.join(OUTPUT, `${label}-${String(width)}.png`) });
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

async function openDialog(trigger: Locator, dialogName: string, page: Page): Promise<Locator> {
  await trigger.click();
  const dialog = page
    .getByRole('dialog', { name: dialogName })
    .or(page.getByRole('alertdialog', { name: dialogName }));
  await expect(dialog).toBeVisible();
  return dialog;
}

async function closeDialog(page: Page, dialog: Locator): Promise<void> {
  await page.keyboard.press('Escape');
  await expect(dialog).toBeHidden();
}

/** The row action menu of a row, in the table or in a record card. */
const rowMenu = (page: Page, name: string) =>
  page.getByRole('button', { name }).filter({ visible: true }).first();

for (const [width, height] of VIEWPORTS) {
  test(`Stage 05 screens at ${String(width)}x${String(height)}`, async ({ page }) => {
    test.setTimeout(180_000);
    await page.setViewportSize({ width, height });
    const administrator = createPerson({ protectedRole: true, firstName: 'Admin' });
    createPerson({ permissions: ['customers.view', 'accounts.view'], firstName: 'Layla' });
    createPerson({ state: 'pending', permissions: ['customers.view'], firstName: 'Omar' });
    createPerson({ state: 'inactive', permissions: ['accounts.view'], firstName: 'Sami' });
    await signIn(page, administrator);

    // EMP-01 and its dialogs.
    await page.goto('/employees');
    await heading(page, 'Employees');
    await expect(page.getByText('Layla').filter({ visible: true }).first()).toBeVisible();
    await check(page, 'EMP-01', width);
    // P5-01: the server totals in the approved pagination.
    await expect(
      page.getByRole('navigation', { name: 'Pagination' }).getByText(/^1–\d+ of \d+$/),
    ).toBeVisible();

    const add = await openDialog(
      page.getByRole('button', { name: 'Add employee' }).first(),
      'Add employee',
      page,
    );
    await expect(add.getByLabel('Role')).toBeEnabled();
    await check(page, 'EMP-D1', width);

    // EMP-02 follows a successful creation.
    await add.getByLabel('First name').fill('Dana');
    await add.getByLabel('Last name').fill('Khalil');
    await add.getByLabel('Sign-in email').fill(unknownEmail());
    await add.getByLabel('Phone').fill('+972500000125');
    await add.getByLabel('Role').selectOption({ index: 1 });
    await add.getByRole('button', { name: 'Add employee' }).click();
    const waiting = page.getByText('Waiting for the employee to activate the account');
    await expect(waiting).toBeVisible();
    await check(page, 'EMP-02', width);
    await page.getByRole('link', { name: 'Back to employees' }).click();
    await heading(page, 'Employees');

    const target = 'Actions for Layla Haddad';
    await rowMenu(page, target).click();
    const details = await openDialog(
      page.getByRole('menuitem', { name: 'View details' }),
      'Employee details',
      page,
    );
    await check(page, 'EMP-D0', width);
    await closeDialog(page, details);

    await rowMenu(page, target).click();
    const edit = await openDialog(
      page.getByRole('menuitem', { name: 'Edit' }),
      'Edit employee',
      page,
    );
    await check(page, 'EMP-D2', width);
    await closeDialog(page, edit);

    await rowMenu(page, target).click();
    const assign = await openDialog(
      page.getByRole('menuitem', { name: 'Change role' }),
      'Assign role',
      page,
    );
    await check(page, 'EMP-D3', width);
    await closeDialog(page, assign);

    await rowMenu(page, target).click();
    const deactivate = await openDialog(
      page.getByRole('menuitem', { name: 'Deactivate' }),
      'Deactivate employee?',
      page,
    );
    await check(page, 'EMP-D4', width);
    await closeDialog(page, deactivate);

    await rowMenu(page, 'Actions for Sami Haddad').click();
    const activate = await openDialog(
      page.getByRole('menuitem', { name: 'Activate' }),
      'Activate employee?',
      page,
    );
    await check(page, 'EMP-D5', width);
    await closeDialog(page, activate);

    // ROL-01, 02, 03 and the role dialogs.
    await page.goto('/roles');
    await heading(page, 'Roles & Permissions');
    await check(page, 'ROL-01', width);
    await expect(
      page.getByRole('navigation', { name: 'Pagination' }).getByText(/^1–\d+ of \d+$/),
    ).toBeVisible();

    const create = await openDialog(
      page.getByRole('button', { name: 'Create role' }).first(),
      'Create role',
      page,
    );
    await check(page, 'ROL-D1', width);
    const unassigned = `Unassigned Viewer ${String(width)}`;
    await create.getByLabel('Role name').fill(unassigned);
    await create.getByLabel('View customers').check();
    await create.getByRole('button', { name: 'Create role' }).click();
    await expect(create).toBeHidden();

    await rowMenu(page, `Actions for role ${unassigned}`).click();
    const remove = await openDialog(
      page.getByRole('menuitem', { name: 'Delete' }),
      'Delete role?',
      page,
    );
    await check(page, 'ROL-D3', width);
    await closeDialog(page, remove);

    const roleMenu = page.getByRole('button', { name: /^Actions for role Synthetic Role/ });
    await roleMenu.filter({ visible: true }).first().click();
    const editRole = await openDialog(
      page.getByRole('menuitem', { name: 'Edit' }),
      'Edit role',
      page,
    );
    await check(page, 'ROL-D2', width);
    await closeDialog(page, editRole);

    await page.goto('/roles?view=matrix');
    await expect(page.getByRole('heading', { name: 'Permission matrix' }).first()).toBeVisible();
    await check(page, 'ROL-03', width);
    if (width >= 768) {
      // The breadcrumb of the reference; the header hides it below the md breakpoint.
      await expect(page.getByRole('navigation', { name: 'Breadcrumb' })).toHaveText(
        /Roles & Permissions.*Permission matrix/,
      );
    }

    await page.goto('/roles');
    await page
      .getByRole('button', { name: /^Actions for role System Administrator/ })
      .filter({ visible: true })
      .first()
      .click();
    await page.getByRole('menuitem', { name: 'View details' }).click();
    await expect(page).toHaveURL(/role=/);
    await expect(page.getByText('Protected role').first()).toBeVisible();
    await check(page, 'ROL-02', width);
    if (width >= 768) {
      await expect(page.getByRole('navigation', { name: 'Breadcrumb' })).toHaveText(
        /Roles & Permissions.*Role details/,
      );
    }
  });
}

test('Stage 05 dialogs and row menus work from the keyboard', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  const administrator = createPerson({ protectedRole: true, firstName: 'Keyboard' });
  createPerson({ permissions: ['customers.view'], firstName: 'Hala' });
  await signIn(page, administrator);
  await page.goto('/employees');
  await heading(page, 'Employees');

  const addButton = page.getByRole('button', { name: 'Add employee' });
  await addButton.focus();
  await page.keyboard.press('Enter');
  const add = page.getByRole('dialog', { name: 'Add employee' });
  await expect(add).toBeVisible();
  await expect(add.getByLabel('First name')).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(add).toBeHidden();
  await expect(addButton).toBeFocused();

  const menuButton = rowMenu(page, 'Actions for Hala Haddad');
  await menuButton.focus();
  await page.keyboard.press('Enter');
  await expect(page.getByRole('menuitem').first()).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(menuButton).toBeFocused();

  await menuButton.focus();
  await page.keyboard.press('Enter');
  await page.getByRole('menuitem', { name: 'Edit' }).focus();
  await page.keyboard.press('Enter');
  const edit = page.getByRole('dialog', { name: 'Edit employee' });
  await expect(edit).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(edit).toBeHidden();
  await expect(menuButton).toBeFocused();
});

test('ROL-03 has no page overflow at 320 pixels', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 640 });
  const administrator = createPerson({ protectedRole: true, firstName: 'Narrow' });
  createPerson({ permissions: ['customers.view'], firstName: 'Yara' });
  await signIn(page, administrator);
  await page.goto('/roles?view=matrix');
  await expect(page.getByRole('heading', { name: 'Permission matrix' }).first()).toBeVisible();
  await check(page, 'ROL-03', 320);
});
