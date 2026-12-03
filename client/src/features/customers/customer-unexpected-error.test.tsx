/**
 * G3-CS-8: a value thrown by the mutation that is not an API error is reported through the
 * safe error reporter and shown as an unknown outcome, never as a refusal.
 */
import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { reportUnexpectedError } from '@/lib/error-reporting';
import type { PermissionKey } from '@/lib/permissions';
import { ok } from '@/test/session';
import {
  adminApi,
  customerDetailDto,
  fillCustomerForm,
  id,
  list,
  renderAddDialog,
  stubLayout,
} from './testing/customer-test-kit';

const thrown = new Error('A failure that is not an API error.');

vi.mock('@/lib/error-reporting', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/lib/error-reporting')>();
  return { ...actual, reportUnexpectedError: vi.fn() };
});

vi.mock('./customer-api', async (importOriginal) => {
  const actual = await importOriginal<typeof import('./customer-api')>();
  return {
    ...actual,
    useCustomerChange: () => ({ mutateAsync: () => Promise.reject(thrown) }),
  };
});

beforeEach(() => {
  stubLayout();
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('CUS-D1 with an unexpected failure (G3-CS-8)', () => {
  it('reports it and shows the outcome as unknown', async () => {
    const permissions: readonly PermissionKey[] = ['customers.view', 'customers.create'];
    const admin = adminApi(permissions, {
      'GET /customers': () => list([]),
      [`GET /customers/${id(9)}`]: () => ok(customerDetailDto(9)),
    });
    renderAddDialog(admin, permissions);
    const dialog = await screen.findByRole('dialog', { name: 'Add customer' });

    await fillCustomerForm(dialog);
    await userEvent.click(within(dialog).getByRole('button', { name: 'Add customer' }));

    expect(
      await within(dialog).findByText('We could not confirm whether the customer was added'),
    ).toBeInTheDocument();
    expect(within(dialog).getByRole('button', { name: 'Search customer' })).toBeInTheDocument();
    expect(within(dialog).queryByRole('button', { name: 'Add customer' })).toBeNull();
    expect(vi.mocked(reportUnexpectedError)).toHaveBeenCalledWith('mutation', thrown);
  });
});
