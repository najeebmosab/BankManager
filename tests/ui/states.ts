/** Open overlay and result states, shared by the accessibility and capture runs. */
import { expect, type Page } from '@playwright/test';
import { AUTH_STATES } from './auth-states.js';
import { open } from './support.js';

export interface UiState {
  name: string;
  /** Viewports where the state does not exist are skipped. */
  maxWidth?: number;
  show: (page: Page) => Promise<void>;
}

const click = (page: Page, name: string) => page.getByRole('button', { name, exact: true }).click();

async function dialogState(page: Page, trigger: string, role: 'dialog' | 'alertdialog') {
  await open(page, '/showcase/dialogs');
  await click(page, trigger);
  await expect(page.getByRole(role)).toBeVisible();
}

export const STATES: readonly UiState[] = [
  ...AUTH_STATES,
  {
    name: 'drawer',
    maxWidth: 1023,
    show: async (page) => {
      await open(page, '/');
      await click(page, 'Open navigation');
      await expect(page.getByRole('dialog')).toBeVisible();
    },
  },
  {
    name: 'user-menu',
    show: async (page) => {
      await open(page, '/');
      await page.locator('button[aria-label$="account menu"]').click();
      await expect(page.getByRole('menu')).toBeVisible();
    },
  },
  {
    name: 'sidebar-collapsed-tooltip',
    show: async (page) => {
      await open(page, '/');
      const collapse = page.getByRole('button', { name: 'Collapse sidebar' });
      if (await collapse.isVisible()) await collapse.click();
      const link = page.getByRole('complementary').getByRole('link', { name: 'Reports' });
      if (await link.isVisible()) {
        await link.hover();
        await expect(page.getByRole('tooltip')).toBeAttached();
      }
    },
  },
  { name: 'dialog-sm', show: (page) => dialogState(page, 'Open sm', 'dialog') },
  { name: 'dialog-md', show: (page) => dialogState(page, 'Open md', 'dialog') },
  { name: 'dialog-lg', show: (page) => dialogState(page, 'Open lg', 'dialog') },
  {
    name: 'dialog-form-errors',
    show: async (page) => {
      await dialogState(page, 'Add person', 'dialog');
      await page.getByRole('dialog').getByRole('button', { name: 'Add person' }).click();
      await expect(page.getByRole('alert')).toBeVisible();
    },
  },
  {
    name: 'dialog-form-refused',
    show: async (page) => {
      await dialogState(page, 'Add person (server error)', 'dialog');
      await page.getByRole('textbox', { name: 'First name' }).fill('Sample');
      await page.getByRole('textbox', { name: 'Last name' }).fill('Person');
      await page.getByRole('dialog').getByRole('button', { name: 'Add person' }).click();
      await expect(page.getByRole('alert')).toContainText('req_demo0001');
    },
  },
  {
    name: 'dialog-busy',
    show: async (page) => {
      await page.clock.install();
      await dialogState(page, 'Suspend record', 'alertdialog');
      await page.getByRole('alertdialog').getByRole('button', { name: 'Suspend record' }).click();
      await expect(page.getByRole('alertdialog')).toHaveAttribute('aria-busy', 'true');
    },
  },
  {
    name: 'dialog-destructive',
    show: (page) => dialogState(page, 'Deactivate record', 'alertdialog'),
  },
  {
    name: 'dialog-discard',
    show: async (page) => {
      await dialogState(page, 'Add person', 'dialog');
      await page.getByRole('textbox', { name: 'First name' }).fill('Sample');
      await page.keyboard.press('Escape');
      await expect(page.getByRole('alertdialog')).toBeVisible();
    },
  },
  { name: 'side-panel', show: (page) => dialogState(page, 'Open side panel', 'dialog') },
  {
    name: 'action-menu',
    show: async (page) => {
      await open(page, '/showcase/actions');
      await click(page, 'Actions for Dana Example');
      await expect(page.getByRole('menu')).toBeVisible();
    },
  },
  {
    name: 'tooltip',
    show: async (page) => {
      await open(page, '/showcase/actions');
      await page.getByRole('button', { name: 'Button with tooltip' }).focus();
      await page.keyboard.press('Shift+Tab');
      // Pressing again at once would race the tooltip that is still closing.
      await expect(page.getByRole('tooltip', { name: 'Edit' })).toBeAttached();
      await page.keyboard.press('Tab');
      await expect(page.getByRole('tooltip', { name: 'Edit' })).toHaveCount(0);
      await expect(page.getByRole('tooltip')).toBeAttached();
    },
  },
  {
    name: 'select-list',
    show: async (page) => {
      await open(page, '/showcase/form-fields');
      // A native select: the platform draws the open list outside the page.
      const role = page.getByRole('combobox', { name: 'Role', exact: true }).first();
      await role.click();
      await expect(role).toBeFocused();
    },
  },
  {
    name: 'form-errors',
    show: async (page) => {
      await open(page, '/showcase/form-validation');
      await click(page, 'Save');
      await expect(page.getByRole('alert').first()).toBeVisible();
    },
  },
  {
    name: 'unsaved-guard',
    show: async (page) => {
      await open(page, '/showcase/form-validation');
      await page.getByRole('textbox', { name: 'Name', exact: true }).fill('Sample');
      await page.getByRole('link', { name: 'Dialogs' }).click();
      await expect(page.getByRole('alertdialog')).toBeVisible();
    },
  },
  {
    name: 'toasts',
    show: async (page) => {
      await open(page, '/showcase/feedback');
      for (const tone of ['success', 'information', 'warning', 'error']) {
        await click(page, `Show ${tone} message`);
      }
      await expect(page.locator('li').filter({ hasText: 'could not be confirmed' })).toBeVisible();
    },
  },
  {
    name: 'table-filters',
    maxWidth: 767,
    show: async (page) => {
      await open(page, '/showcase/data-table');
      await page.getByRole('button', { name: /^Filters/ }).click();
    },
  },
  {
    name: 'table-row-menu',
    show: async (page) => {
      await open(page, '/showcase/data-table');
      await page
        .getByRole('button', { name: /Actions for ACC-/ })
        .filter({ visible: true })
        .first()
        .click();
      await expect(page.getByRole('menu')).toBeVisible();
    },
  },
  {
    name: 'table-filtered-empty',
    show: async (page) => {
      await open(page, '/showcase/data-table');
      await page.getByRole('searchbox').fill('QQQ');
      await expect(page.getByRole('heading', { name: 'No matching results' })).toBeVisible();
    },
  },
  {
    name: 'table-error',
    show: async (page) => {
      await open(page, '/showcase/data-table');
      await click(page, 'Server fails');
      await expect(page.getByRole('alert')).toBeVisible();
    },
  },
  {
    name: 'table-empty',
    show: async (page) => {
      await open(page, '/showcase/data-table');
      await click(page, 'Server has no records');
      await expect(page.getByRole('heading', { name: 'No accounts yet' })).toBeVisible();
    },
  },
  {
    name: 'denied-403-preview',
    show: async (page) => {
      await open(page, '/settings?permissions=customers.view');
    },
  },
];
