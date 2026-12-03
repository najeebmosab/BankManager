import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { PERMISSION_KEYS, type PermissionKey } from '@/lib/permissions';
import { ok, refusal } from '@/test/session';
import {
  adminApi,
  customerAcknowledgementDto,
  customerDetailDto,
  customerListDto,
  fillCustomerForm,
  id,
  list,
  NEW_CUSTOMER,
  pending,
  preloadCustomerPages,
  renderAddDialog,
  renderCustomers,
  stubLayout,
} from './testing/customer-test-kit';

beforeAll(preloadCustomerPages);

beforeEach(() => {
  stubLayout();
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

const CREATED = customerDetailDto(9, {
  ...NEW_CUSTOMER,
  customerNumber: 'CUS-NEW00009',
});

function addApi(permissions?: readonly PermissionKey[]) {
  return adminApi(permissions, {
    'GET /customers': () => list([customerListDto(2)]),
    'POST /customers': () => ok(CREATED, 201),
    [`GET /customers/${id(9)}`]: () => ok(CREATED),
  });
}

/** Detail reads in order of the request, excluding the list. */
const detailReads = (admin: ReturnType<typeof adminApi>, n: number) =>
  admin.sent(`GET /customers/${id(n)}`).length;

async function openAdd() {
  await userEvent.click(await screen.findByRole('button', { name: 'Add customer' }));
  return screen.findByRole('dialog', { name: 'Add customer' });
}

async function submitNew(dialog: HTMLElement, label = 'Add customer') {
  await fillCustomerForm(dialog);
  await userEvent.click(within(dialog).getByRole('button', { name: label }));
}

describe('CUS-D1 add customer', () => {
  it('starts on First name, validates every field, and sends nothing invalid', async () => {
    const admin = addApi();
    renderCustomers('/customers', admin);
    const dialog = await openAdd();

    await waitFor(() => {
      expect(within(dialog).getByLabelText('First name')).toHaveFocus();
    });
    await fillCustomerForm(dialog, {
      firstName: 'Layla',
      lastName: 'Haddad',
      nationalId: '1234',
      dateOfBirth: '2999-01-01',
      email: 'name@',
      phone: '12',
      address: '',
    });
    await userEvent.click(within(dialog).getByRole('button', { name: 'Add customer' }));

    expect(await within(dialog).findByText('5 fields need attention')).toBeInTheDocument();
    expect(within(dialog).getByLabelText('National ID')).toHaveAccessibleDescription(
      /The national ID must be exactly 9 digits\./,
    );
    expect(within(dialog).getByLabelText('Date of birth')).toHaveAccessibleDescription(
      /The date of birth must be in the past\./,
    );
    expect(within(dialog).getByLabelText('National ID')).toHaveFocus();
    expect(admin.sent('POST /customers')).toHaveLength(0);
  });

  it('refuses a date of birth more than 120 years ago', async () => {
    const admin = addApi();
    renderCustomers('/customers', admin);
    const dialog = await openAdd();

    await fillCustomerForm(dialog, { ...NEW_CUSTOMER, dateOfBirth: '1850-01-01' });
    await userEvent.click(within(dialog).getByRole('button', { name: 'Add customer' }));

    expect(
      await within(dialog).findByText('The date of birth cannot be more than 120 years ago.'),
    ).toBeInTheDocument();
    expect(admin.sent('POST /customers')).toHaveLength(0);
  });

  it('sends the seven fields, shows the toast, and opens the new profile', async () => {
    const admin = addApi();
    const { router } = renderCustomers('/customers', admin);
    const dialog = await openAdd();
    await submitNew(dialog);

    expect(await screen.findByText('Customer added')).toBeInTheDocument();
    expect(admin.sent('POST /customers')[0]?.body).toEqual(NEW_CUSTOMER);
    await waitFor(() => {
      expect(router.state.location.pathname).toBe(`/customers/${id(9)}`);
    });
    expect(
      await screen.findByRole('heading', { level: 1, name: 'Layla Haddad' }),
    ).toBeInTheDocument();
  });

  it('shows DUPLICATE_NATIONAL_ID on its field and keeps every value', async () => {
    const admin = addApi();
    admin.on('POST /customers', () => refusal(409, 'DUPLICATE_NATIONAL_ID'));
    renderCustomers('/customers', admin);
    const dialog = await openAdd();
    await submitNew(dialog);

    const nationalId = within(dialog).getByLabelText('National ID');
    await waitFor(() => {
      expect(nationalId).toHaveAccessibleDescription(
        /Another customer already uses this national ID\./,
      );
    });
    expect(nationalId).toHaveFocus();
    expect(within(dialog).getByLabelText('First name')).toHaveValue('Layla');
    expect(within(dialog).getByLabelText('Address')).toHaveValue(NEW_CUSTOMER.address);
    expect(within(dialog).getByRole('button', { name: 'Add customer' })).toBeInTheDocument();
  });

  it('cannot be dismissed or sent twice while the request runs', async () => {
    const admin = addApi();
    admin.on('POST /customers', pending);
    renderCustomers('/customers', admin);
    const dialog = await openAdd();
    await submitNew(dialog);

    const submit = within(dialog).getByRole('button', { name: 'Adding customer…' });
    expect(submit).toHaveAttribute('aria-busy', 'true');
    expect(within(dialog).getByRole('button', { name: 'Cancel' })).toBeDisabled();
    await userEvent.keyboard('{Escape}');
    await userEvent.click(submit);
    expect(screen.getByRole('dialog', { name: 'Add customer' })).toBeInTheDocument();
    expect(admin.sent('POST /customers')).toHaveLength(1);
  });

  it('keeps the input after CONCURRENT_MODIFICATION and offers to try again', async () => {
    const admin = addApi();
    admin.on('POST /customers', () => refusal(409, 'CONCURRENT_MODIFICATION'));
    renderCustomers('/customers', admin);
    const dialog = await openAdd();
    await submitNew(dialog);

    expect(await within(dialog).findByRole('alert')).toHaveTextContent(
      'Another change happened at the same time',
    );
    expect(within(dialog).getByRole('button', { name: 'Try again' })).toBeInTheDocument();
    expect(within(dialog).getByLabelText('National ID')).toHaveValue('123456789');
  });

  it('keeps the input after IDENTIFIER_GENERATION_FAILED, a definite failure', async () => {
    const admin = addApi();
    admin.on('POST /customers', () => refusal(500, 'IDENTIFIER_GENERATION_FAILED'));
    renderCustomers('/customers', admin);
    const dialog = await openAdd();
    await submitNew(dialog);

    const alert = await within(dialog).findByRole('alert');
    expect(alert).toHaveTextContent('The customer was not added');
    expect(alert).toHaveTextContent('req_00000000');
    expect(within(dialog).getByRole('button', { name: 'Add customer' })).toBeInTheDocument();
    expect(within(dialog).getByLabelText('First name')).toHaveValue('Layla');
  });

  it('asks before a filled form is discarded', async () => {
    renderCustomers('/customers', addApi());
    const dialog = await openAdd();
    await fillCustomerForm(dialog, { firstName: 'Layla' });

    await userEvent.click(within(dialog).getByRole('button', { name: 'Cancel' }));
    expect(await screen.findByRole('alertdialog')).toBeInTheDocument();
  });
});

describe('CUS-D1 unknown outcome with customers.view', () => {
  function unknownApi() {
    const admin = addApi();
    admin.on('POST /customers', () => refusal(503, 'TRANSACTION_OUTCOME_UNKNOWN'));
    return admin;
  }

  it('offers no resend before the national ID was searched', async () => {
    const admin = unknownApi();
    renderCustomers('/customers', admin);
    const dialog = await openAdd();
    await submitNew(dialog);

    expect(
      await within(dialog).findByText('We could not confirm whether the customer was added'),
    ).toBeInTheDocument();
    expect(within(dialog).queryByRole('button', { name: 'Add customer' })).not.toBeInTheDocument();
    expect(within(dialog).queryByRole('button', { name: 'Send again' })).not.toBeInTheDocument();
    expect(within(dialog).getByRole('button', { name: 'Search customer' })).toBeInTheDocument();
    expect(within(dialog).getByLabelText('National ID')).toHaveAttribute('readonly');
    expect(admin.sent('POST /customers')).toHaveLength(1);
  });

  it('shows a customer that now holds the national ID, without claiming success', async () => {
    const admin = unknownApi();
    const existing = customerDetailDto(9, { ...NEW_CUSTOMER, customerNumber: 'CUS-FOUND0009' });
    renderCustomers('/customers', admin);
    const dialog = await openAdd();
    await submitNew(dialog);

    admin.on('GET /customers', () =>
      list([
        // A phone that starts with the digits; its masked national ID does not match.
        customerListDto(3, { nationalId: '*****1111' }),
        customerListDto(9, { nationalId: '*****6789', customerNumber: 'CUS-FOUND0009' }),
      ]),
    );
    admin.on(`GET /customers/${id(9)}`, () => ok(existing));
    await userEvent.click(within(dialog).getByRole('button', { name: 'Search customer' }));

    expect(
      await within(dialog).findByText('A customer with this national ID now exists'),
    ).toBeInTheDocument();
    const searches = admin
      .sent('GET /customers')
      .map(({ query }) => query.get('search'))
      .filter((search) => search !== null);
    expect(searches).toEqual(['123456789']);
    expect(within(dialog).getByText(/It may be the result of this request/)).toBeInTheDocument();
    expect(within(dialog).getByText('CUS-FOUND0009')).toBeInTheDocument();
    expect(within(dialog).getByRole('link', { name: 'Open customer profile' })).toHaveAttribute(
      'href',
      `/customers/${id(9)}`,
    );
    expect(within(dialog).queryByText(/added successfully/i)).not.toBeInTheDocument();
    expect(within(dialog).queryByRole('button', { name: 'Send again' })).not.toBeInTheDocument();
    expect(within(dialog).queryByRole('button', { name: 'Add customer' })).not.toBeInTheDocument();
    expect(detailReads(admin, 3)).toBe(0);
    expect(admin.sent('POST /customers')).toHaveLength(1);
  });

  it('offers to send again only after nothing was found, and only when asked', async () => {
    const admin = unknownApi();
    renderCustomers('/customers', admin);
    const dialog = await openAdd();
    await submitNew(dialog);

    admin.on('GET /customers', () => list([]));
    await userEvent.click(await within(dialog).findByRole('button', { name: 'Search customer' }));

    expect(
      await within(dialog).findByText('No customer with this national ID was found yet'),
    ).toBeInTheDocument();
    expect(
      within(dialog).getByText(/does not show that the earlier request failed/),
    ).toBeInTheDocument();
    expect(
      within(dialog).getByText(/refuses a second customer with the same national ID/),
    ).toBeInTheDocument();
    expect(admin.sent('POST /customers')).toHaveLength(1);

    admin.on('POST /customers', () => ok(CREATED, 201));
    await userEvent.click(within(dialog).getByRole('button', { name: 'Send again' }));

    expect(await screen.findByText('Customer added')).toBeInTheDocument();
    const posts = admin.sent('POST /customers');
    expect(posts).toHaveLength(2);
    expect(posts[1]?.body).toEqual(posts[0]?.body);
  });

  it('treats a network failure after sending as an unknown outcome', async () => {
    const admin = addApi();
    admin.on('POST /customers', () => Promise.reject(new TypeError('Failed to fetch')));
    renderCustomers('/customers', admin);
    const dialog = await openAdd();
    await submitNew(dialog);

    expect(
      await within(dialog).findByText('We could not confirm whether the customer was added'),
    ).toBeInTheDocument();
    expect(within(dialog).getByRole('button', { name: 'Search customer' })).toBeInTheDocument();
    expect(admin.sent('POST /customers')).toHaveLength(1);
  });

  it('treats a 201 with an unreadable body as an unknown outcome (G3-CS-1)', async () => {
    const admin = addApi();
    admin.on(
      'POST /customers',
      () =>
        new Response(JSON.stringify({ success: true, data: { unexpected: true } }), {
          status: 201,
        }),
    );
    renderCustomers('/customers', admin);
    const dialog = await openAdd();
    await submitNew(dialog);

    expect(
      await within(dialog).findByText('We could not confirm whether the customer was added'),
    ).toBeInTheDocument();
    expect(within(dialog).getByRole('button', { name: 'Search customer' })).toBeInTheDocument();
    expect(within(dialog).queryByText('The request could not be completed')).toBeNull();
    expect(within(dialog).queryByRole('button', { name: 'Add customer' })).toBeNull();
    expect(screen.queryByText('Customer added')).not.toBeInTheDocument();
    expect(admin.sent('POST /customers')).toHaveLength(1);
  });

  it('reports a failed search without offering a resend', async () => {
    const admin = unknownApi();
    renderCustomers('/customers', admin);
    const dialog = await openAdd();
    await submitNew(dialog);

    admin.on('GET /customers', () => refusal(429, 'RATE_LIMITED'));
    await userEvent.click(await within(dialog).findByRole('button', { name: 'Search customer' }));

    expect(
      await within(dialog).findByText('The search could not be completed'),
    ).toBeInTheDocument();
    expect(within(dialog).queryByRole('button', { name: 'Send again' })).not.toBeInTheDocument();
    expect(within(dialog).getByRole('button', { name: 'Search customer' })).toBeInTheDocument();
  });
});

describe('CUS-D1 without customers.view', () => {
  const CREATE_ONLY: readonly PermissionKey[] = ['customers.create'];

  it('shows only the toast after success: no navigation and no detail request', async () => {
    const admin = addApi(CREATE_ONLY);
    // Only an acknowledgement answers an actor without customers.view (P6-04).
    admin.on('POST /customers', () => ok(customerAcknowledgementDto(9), 201));
    const { router } = renderAddDialog(admin, CREATE_ONLY);
    const dialog = await screen.findByRole('dialog', { name: 'Add customer' });
    await submitNew(dialog);

    expect(await screen.findByText('Customer added')).toBeInTheDocument();
    expect(await screen.findByText('Dialog closed')).toBeInTheDocument();
    expect(router.state.location.pathname).toBe('/');
    expect(detailReads(admin, 9)).toBe(0);
    expect(admin.sent('GET /customers')).toHaveLength(0);
  });

  it('stays on the page when customers.view was removed during the session (P6-04)', async () => {
    // The client still believes it holds customers.view; the server answers by the
    // permissions it read, so the answer decides.
    const admin = addApi();
    admin.on('POST /customers', () => ok(customerAcknowledgementDto(9), 201));
    const { router } = renderAddDialog(admin, ['customers.create', 'customers.view']);
    const dialog = await screen.findByRole('dialog', { name: 'Add customer' });
    await submitNew(dialog);

    expect(await screen.findByText('Customer added')).toBeInTheDocument();
    expect(router.state.location.pathname).toBe('/');
    expect(detailReads(admin, 9)).toBe(0);
  });

  it('sends no search after an unknown outcome and resends only on request', async () => {
    const admin = addApi(CREATE_ONLY);
    admin.on('POST /customers', () => refusal(503, 'TRANSACTION_OUTCOME_UNKNOWN'));
    renderAddDialog(admin, CREATE_ONLY);
    const dialog = await screen.findByRole('dialog', { name: 'Add customer' });
    await submitNew(dialog);

    expect(
      await within(dialog).findByText('We could not confirm whether the customer was added'),
    ).toBeInTheDocument();
    expect(within(dialog).getByText(/Your role cannot search customers/)).toBeInTheDocument();
    expect(
      within(dialog).getByText(/a customer with this national ID already exists/),
    ).toBeInTheDocument();
    expect(within(dialog).queryByRole('button', { name: 'Search customer' })).toBeNull();
    expect(admin.sent('GET /customers')).toHaveLength(0);
    expect(admin.sent('POST /customers')).toHaveLength(1);

    admin.on('POST /customers', () => refusal(409, 'DUPLICATE_NATIONAL_ID'));
    await userEvent.click(within(dialog).getByRole('button', { name: 'Send again' }));

    const nationalId = within(dialog).getByLabelText('National ID');
    await waitFor(() => {
      expect(nationalId).toHaveAccessibleDescription(
        /It may have been created by your earlier request\./,
      );
    });
    expect(admin.sent('POST /customers')).toHaveLength(2);
    expect(admin.sent('GET /customers')).toHaveLength(0);
  });
});

describe('CUS-D2 edit customer', () => {
  const PATH = `/customers/${id(7)}`;
  /** The version of `customerDetailDto`, and that of a record another change saved. */
  const VERSION = '2026-11-11T10:05:00.000Z';
  const NEWER = '2026-11-12T08:00:00.000Z';

  function editApi(overrides: Record<string, unknown> = {}) {
    return adminApi(undefined, {
      [`GET ${PATH}`]: () => ok(customerDetailDto(7, overrides)),
      [`PATCH ${PATH}`]: ({ body }) =>
        ok({
          ...customerDetailDto(7, overrides),
          ...(typeof body === 'object' && body !== null ? body : {}),
        }),
    });
  }

  async function openEdit() {
    await screen.findByRole('heading', { level: 1, name: 'Given7 Family7' });
    await userEvent.click(screen.getByRole('button', { name: 'Edit' }));
    const dialog = await screen.findByRole('dialog', { name: 'Edit customer' });
    await within(dialog).findByLabelText('National ID');
    return dialog;
  }

  it('reads the record again, prefills it, and sends only changed fields', async () => {
    const admin = editApi({ status: 'inactive' });
    renderCustomers(PATH, admin);
    const dialog = await openEdit();

    expect(admin.sent(`GET ${PATH}`).length).toBeGreaterThanOrEqual(2);
    expect(within(dialog).getByLabelText('National ID')).toHaveValue('900000007');
    expect(within(dialog).getByLabelText('Date of birth')).toHaveValue('1964-02-17');
    // Surrounding spaces are no change; a new phone is.
    await fillCustomerForm(dialog, { firstName: '  Given7  ', phone: '+972500000999' });
    await userEvent.click(within(dialog).getByRole('button', { name: 'Save changes' }));

    expect(await screen.findByText('Customer updated')).toBeInTheDocument();
    // Only the changed field, with the version the form was prepared from (P6-03).
    expect(admin.sent(`PATCH ${PATH}`)[0]?.body).toEqual({
      phone: '+972500000999',
      expectedUpdatedAt: VERSION,
    });
  });

  it('closes after an acknowledgement answer, without showing personal data (P6-04)', async () => {
    const admin = editApi();
    admin.on(`PATCH ${PATH}`, () => ok(customerAcknowledgementDto(7)));
    renderCustomers(PATH, admin);
    const dialog = await openEdit();
    await fillCustomerForm(dialog, { phone: '+972500000999' });
    await userEvent.click(within(dialog).getByRole('button', { name: 'Save changes' }));

    expect(await screen.findByText('Customer updated')).toBeInTheDocument();
    expect(screen.queryByRole('dialog', { name: 'Edit customer' })).not.toBeInTheDocument();
  });

  it('sends nothing when nothing changed, and says so', async () => {
    const admin = editApi();
    renderCustomers(PATH, admin);
    const dialog = await openEdit();

    await userEvent.click(within(dialog).getByRole('button', { name: 'Save changes' }));

    expect(await within(dialog).findByRole('alert')).toHaveTextContent(
      'There are no changes to save.',
    );
    expect(admin.sent(`PATCH ${PATH}`)).toHaveLength(0);
  });

  it('shows a load error with a retry', async () => {
    const admin = editApi();
    renderCustomers(PATH, admin);
    await screen.findByRole('heading', { level: 1, name: 'Given7 Family7' });
    admin.on(`GET ${PATH}`, () => refusal(429, 'RATE_LIMITED'));
    await userEvent.click(screen.getByRole('button', { name: 'Edit' }));
    const dialog = await screen.findByRole('dialog', { name: 'Edit customer' });

    expect(
      await within(dialog).findByRole('heading', { name: 'The customer could not be loaded' }),
    ).toBeInTheDocument();
    admin.on(`GET ${PATH}`, () => ok(customerDetailDto(7)));
    await userEvent.click(within(dialog).getByRole('button', { name: 'Try again' }));
    // The form replaces the loading dialog.
    expect(await screen.findByLabelText('National ID')).toHaveValue('900000007');
  });

  it('shows DUPLICATE_NATIONAL_ID on its field', async () => {
    const admin = editApi();
    admin.on(`PATCH ${PATH}`, () => refusal(409, 'DUPLICATE_NATIONAL_ID'));
    renderCustomers(PATH, admin);
    const dialog = await openEdit();

    await fillCustomerForm(dialog, { nationalId: '111222333' });
    await userEvent.click(within(dialog).getByRole('button', { name: 'Save changes' }));

    await waitFor(() => {
      expect(within(dialog).getByLabelText('National ID')).toHaveAccessibleDescription(
        /Another customer already uses this national ID\./,
      );
    });
    expect(within(dialog).getByLabelText('National ID')).toHaveValue('111222333');
  });

  it('after an unknown outcome, reads the record before anything is sent again', async () => {
    const admin = editApi();
    admin.on(`PATCH ${PATH}`, () => refusal(503, 'TRANSACTION_OUTCOME_UNKNOWN'));
    renderCustomers(PATH, admin);
    const dialog = await openEdit();
    await fillCustomerForm(dialog, { phone: '+972500000999' });
    await userEvent.click(within(dialog).getByRole('button', { name: 'Save changes' }));

    expect(
      await within(dialog).findByText('We could not confirm whether the change was saved'),
    ).toBeInTheDocument();
    expect(within(dialog).queryByRole('button', { name: 'Save changes' })).toBeNull();
    const reads = admin.sent(`GET ${PATH}`).length;

    await userEvent.click(within(dialog).getByRole('button', { name: 'Check status' }));
    expect(
      await within(dialog).findByText('Checked: no change is visible on the record'),
    ).toBeInTheDocument();
    expect(admin.sent(`GET ${PATH}`).length).toBe(reads + 1);
    expect(admin.sent(`PATCH ${PATH}`)).toHaveLength(1);

    admin.on(`PATCH ${PATH}`, () => ok(customerDetailDto(7, { phone: '+972500000999' })));
    await userEvent.click(within(dialog).getByRole('button', { name: 'Send again' }));
    expect(await screen.findByText('Customer updated')).toBeInTheDocument();
    expect(admin.sent(`PATCH ${PATH}`)).toHaveLength(2);
    // The record had not changed: the same request on the same version.
    expect(admin.sent(`PATCH ${PATH}`)[1]?.body).toEqual(admin.sent(`PATCH ${PATH}`)[0]?.body);
  });

  it('after an unknown outcome, a newer record is reviewed, not resent (P6-03)', async () => {
    const admin = editApi();
    admin.on(`PATCH ${PATH}`, () => refusal(503, 'TRANSACTION_OUTCOME_UNKNOWN'));
    renderCustomers(PATH, admin);
    const dialog = await openEdit();
    await fillCustomerForm(dialog, { phone: '+972500000999' });
    await userEvent.click(within(dialog).getByRole('button', { name: 'Save changes' }));
    await within(dialog).findByText('We could not confirm whether the change was saved');

    admin.on(`GET ${PATH}`, () =>
      ok(customerDetailDto(7, { lastName: 'Newer', updatedAt: NEWER })),
    );
    await userEvent.click(within(dialog).getByRole('button', { name: 'Check status' }));

    expect(
      await within(dialog).findByText('Someone else changed this customer'),
    ).toBeInTheDocument();
    // The earlier request may have been applied: no failure is claimed (I-09, R-F1).
    expect(
      within(dialog).getByText(/It is not known whether your earlier request was saved/),
    ).toBeInTheDocument();
    expect(within(dialog).queryByText(/Nothing was saved/)).toBeNull();
    expect(within(dialog).queryByRole('button', { name: 'Send again' })).toBeNull();
    await waitFor(() => {
      expect(within(dialog).getByLabelText('Last name')).toHaveValue('Newer');
    });
    expect(within(dialog).getByLabelText('Phone')).toHaveValue('+972500000999');
    expect(admin.sent(`PATCH ${PATH}`)).toHaveLength(1);
  });

  it('closes with a neutral message when the record already shows the values', async () => {
    const admin = editApi();
    admin.on(`PATCH ${PATH}`, () => refusal(503, 'TRANSACTION_OUTCOME_UNKNOWN'));
    renderCustomers(PATH, admin);
    const dialog = await openEdit();
    await fillCustomerForm(dialog, { phone: '+972500000999' });
    await userEvent.click(within(dialog).getByRole('button', { name: 'Save changes' }));
    await within(dialog).findByText('We could not confirm whether the change was saved');

    admin.on(`GET ${PATH}`, () => ok(customerDetailDto(7, { phone: '+972500000999' })));
    await userEvent.click(within(dialog).getByRole('button', { name: 'Check status' }));

    expect(
      await screen.findByText(
        'The customer record already shows these values. Nothing more to save.',
      ),
    ).toBeInTheDocument();
    expect(screen.queryByText('Customer updated')).not.toBeInTheDocument();
    expect(screen.queryByRole('dialog', { name: 'Edit customer' })).not.toBeInTheDocument();
    expect(admin.sent(`PATCH ${PATH}`)).toHaveLength(1);
  });

  describe('a stale form (P6-03)', () => {
    async function conflict(newer: Record<string, unknown>, typed: Record<string, string>) {
      const admin = editApi();
      admin.on(`PATCH ${PATH}`, () => refusal(409, 'CONCURRENT_MODIFICATION'));
      renderCustomers(PATH, admin);
      const dialog = await openEdit();
      const reads = admin.sent(`GET ${PATH}`).length;
      // Another employee saved first.
      admin.on(`GET ${PATH}`, () => ok(customerDetailDto(7, { ...newer, updatedAt: NEWER })));
      await fillCustomerForm(dialog, typed);
      await userEvent.click(within(dialog).getByRole('button', { name: 'Save changes' }));
      await within(dialog).findByText('Someone else changed this customer');
      expect(admin.sent(`GET ${PATH}`).length).toBe(reads + 1);
      return { admin, dialog };
    }

    it('keeps the typed values, shows the newer record, and sends nothing by itself', async () => {
      const { admin, dialog } = await conflict({ lastName: 'Newer' }, { phone: '+972500000999' });

      expect(within(dialog).getByText(/Nothing was saved/)).toBeInTheDocument();
      // The untouched field shows the newer value; the typed one is kept.
      await waitFor(() => {
        expect(within(dialog).getByLabelText('Last name')).toHaveValue('Newer');
      });
      expect(within(dialog).getByLabelText('Phone')).toHaveValue('+972500000999');
      expect(within(dialog).queryByRole('list')).toBeNull();
      expect(admin.sent(`PATCH ${PATH}`)).toHaveLength(1);

      // Sending again is an explicit choice: only the typed change, on the newer version.
      admin.on(`PATCH ${PATH}`, () =>
        ok(customerDetailDto(7, { lastName: 'Newer', phone: '+972500000999' })),
      );
      await userEvent.click(within(dialog).getByRole('button', { name: 'Save after review' }));
      expect(await screen.findByText('Customer updated')).toBeInTheDocument();
      expect(admin.sent(`PATCH ${PATH}`)[1]?.body).toEqual({
        phone: '+972500000999',
        expectedUpdatedAt: NEWER,
      });
    });

    it('moves focus to the notice, and answers a save that is left with no change', async () => {
      const { admin, dialog } = await conflict(
        { phone: '+972500000555' },
        { phone: '+972500000999' },
      );
      await waitFor(() => {
        expect(
          within(dialog).getByText('Someone else changed this customer').closest('[tabindex="-1"]'),
        ).toHaveFocus();
      });

      // The user accepts the newer value: nothing is left to send, and that is said.
      await fillCustomerForm(dialog, { phone: '+972500000555' });
      await userEvent.click(within(dialog).getByRole('button', { name: 'Save after review' }));
      expect(await within(dialog).findByRole('alert')).toHaveTextContent(
        'There are no changes to save.',
      );
      expect(admin.sent(`PATCH ${PATH}`)).toHaveLength(1);
    });

    it('moves forward again after a second conflict', async () => {
      const NEWEST = '2026-11-13T08:00:00.000Z';
      const { admin, dialog } = await conflict({ lastName: 'Newer' }, { phone: '+972500000999' });
      admin.on(`GET ${PATH}`, () =>
        ok(
          customerDetailDto(7, {
            lastName: 'Newer',
            email: 'next@example.test',
            updatedAt: NEWEST,
          }),
        ),
      );
      await userEvent.click(within(dialog).getByRole('button', { name: 'Save after review' }));
      await waitFor(() => {
        expect(within(dialog).getByLabelText('Email')).toHaveValue('next@example.test');
      });
      expect(within(dialog).getByLabelText('Last name')).toHaveValue('Newer');
      expect(within(dialog).getByLabelText('Phone')).toHaveValue('+972500000999');
      expect(admin.sent(`PATCH ${PATH}`)[1]?.body).toEqual({
        phone: '+972500000999',
        expectedUpdatedAt: NEWER,
      });

      admin.on(`PATCH ${PATH}`, () => ok(customerDetailDto(7, { updatedAt: NEWEST })));
      await userEvent.click(within(dialog).getByRole('button', { name: 'Save after review' }));
      expect(await screen.findByText('Customer updated')).toBeInTheDocument();
      expect(admin.sent(`PATCH ${PATH}`)[2]?.body).toEqual({
        phone: '+972500000999',
        expectedUpdatedAt: NEWEST,
      });
    });

    it('lists a field that both changes changed, with the newer value, and keeps the typed one', async () => {
      const { admin, dialog } = await conflict(
        { phone: '+972500000555' },
        { phone: '+972500000999' },
      );

      const review = within(dialog).getByRole('list');
      expect(
        within(review).getByText(/Phone: the latest record has “\+972500000555”/),
      ).toBeVisible();
      expect(within(dialog).getByLabelText('Phone')).toHaveValue('+972500000999');
      expect(admin.sent(`PATCH ${PATH}`)).toHaveLength(1);

      await userEvent.click(within(dialog).getByRole('button', { name: 'Save after review' }));
      await waitFor(() => {
        expect(admin.sent(`PATCH ${PATH}`)).toHaveLength(2);
      });
      expect(admin.sent(`PATCH ${PATH}`)[1]?.body).toEqual({
        phone: '+972500000999',
        expectedUpdatedAt: NEWER,
      });
    });

    it('closes with a neutral message when the newer record already shows the values', async () => {
      const admin = editApi();
      admin.on(`PATCH ${PATH}`, () => refusal(409, 'CONCURRENT_MODIFICATION'));
      renderCustomers(PATH, admin);
      const dialog = await openEdit();
      admin.on(`GET ${PATH}`, () =>
        ok(customerDetailDto(7, { phone: '+972500000999', updatedAt: NEWER })),
      );
      await fillCustomerForm(dialog, { phone: '+972500000999' });
      await userEvent.click(within(dialog).getByRole('button', { name: 'Save changes' }));

      expect(
        await screen.findByText(
          'The customer record already shows these values. Nothing more to save.',
        ),
      ).toBeInTheDocument();
      expect(screen.queryByText('Customer updated')).not.toBeInTheDocument();
      expect(admin.sent(`PATCH ${PATH}`)).toHaveLength(1);
    });

    it('says when the newer record cannot be read, and sends nothing', async () => {
      const admin = editApi();
      admin.on(`PATCH ${PATH}`, () => refusal(409, 'CONCURRENT_MODIFICATION'));
      renderCustomers(PATH, admin);
      const dialog = await openEdit();
      admin.on(`GET ${PATH}`, () => refusal(429, 'RATE_LIMITED'));
      await fillCustomerForm(dialog, { phone: '+972500000999' });
      await userEvent.click(within(dialog).getByRole('button', { name: 'Save changes' }));

      expect(
        await within(dialog).findByText('The record could not be checked'),
      ).toBeInTheDocument();
      expect(
        within(dialog).getByText(/Nothing was saved, but the latest record could not be loaded/),
      ).toBeInTheDocument();
      expect(within(dialog).queryByRole('button', { name: /Save/ })).toBeNull();
      expect(within(dialog).getByLabelText('Phone')).toHaveValue('+972500000999');
      expect(admin.sent(`PATCH ${PATH}`)).toHaveLength(1);
    });
  });

  it('asks before a changed form is discarded (G3-QA-5)', async () => {
    renderCustomers(PATH, editApi());
    const dialog = await openEdit();
    await fillCustomerForm(dialog, { phone: '+972500000999' });

    await userEvent.click(within(dialog).getByRole('button', { name: 'Cancel' }));

    expect(await screen.findByRole('alertdialog')).toBeInTheDocument();
    expect(screen.getByRole('dialog', { name: 'Edit customer' })).toBeInTheDocument();
  });

  it('cannot be dismissed or sent twice while saving (G3-QA-5)', async () => {
    const admin = editApi();
    admin.on(`PATCH ${PATH}`, pending);
    renderCustomers(PATH, admin);
    const dialog = await openEdit();
    await fillCustomerForm(dialog, { phone: '+972500000999' });
    await userEvent.click(within(dialog).getByRole('button', { name: 'Save changes' }));

    const submit = within(dialog).getByRole('button', { name: 'Saving…' });
    expect(submit).toHaveAttribute('aria-busy', 'true');
    expect(within(dialog).getByRole('button', { name: 'Cancel' })).toBeDisabled();
    await userEvent.keyboard('{Escape}');
    await userEvent.click(submit);
    expect(screen.getByRole('dialog', { name: 'Edit customer' })).toBeInTheDocument();
    expect(admin.sent(`PATCH ${PATH}`)).toHaveLength(1);
  });

  it('shows the validation summary and sends nothing invalid (G3-QA-5)', async () => {
    const admin = editApi();
    renderCustomers(PATH, admin);
    const dialog = await openEdit();
    await fillCustomerForm(dialog, { nationalId: '12', email: 'name@', address: '' });
    await userEvent.click(within(dialog).getByRole('button', { name: 'Save changes' }));

    expect(await within(dialog).findByText('3 fields need attention')).toBeInTheDocument();
    expect(within(dialog).getByLabelText('National ID')).toHaveAccessibleDescription(
      /The national ID must be exactly 9 digits\./,
    );
    expect(within(dialog).getByLabelText('National ID')).toHaveFocus();
    expect(admin.sent(`PATCH ${PATH}`)).toHaveLength(0);
  });

  it.each([
    ['a refusal', 429, 'RATE_LIMITED', 'Too many requests'],
    ['a server error', 404, 'ROUTE_NOT_FOUND', 'The request could not be completed'],
  ])('keeps the input after %s (G3-QA-5)', async (_, status, code, title) => {
    const admin = editApi();
    admin.on(`PATCH ${PATH}`, () => refusal(status, code));
    renderCustomers(PATH, admin);
    const dialog = await openEdit();
    await fillCustomerForm(dialog, { phone: '+972500000999', address: '1 New Street' });
    await userEvent.click(within(dialog).getByRole('button', { name: 'Save changes' }));

    expect(await within(dialog).findByRole('alert')).toHaveTextContent(title);
    expect(within(dialog).getByLabelText('Phone')).toHaveValue('+972500000999');
    expect(within(dialog).getByLabelText('Address')).toHaveValue('1 New Street');
    expect(within(dialog).getByRole('button', { name: 'Save changes' })).toBeInTheDocument();
  });
});

describe('CUS-D3 to CUS-D5 status changes', () => {
  const PATH = `/customers/${id(7)}`;

  function statusApi(status = 'active') {
    return adminApi(undefined, {
      [`GET ${PATH}`]: () => ok(customerDetailDto(7, { status })),
      'GET /accounts': () => list([]),
    });
  }

  async function open(action: string, title: string) {
    await screen.findByRole('heading', { level: 1, name: 'Given7 Family7' });
    const opener = screen.getByRole('button', { name: action });
    await userEvent.click(opener);
    const dialog = await screen.findByRole('alertdialog', { name: title });
    return { dialog, opener };
  }

  it('suspends with the target status only, then announces it', async () => {
    const admin = statusApi();
    admin.on(`PATCH ${PATH}/status`, () => ok(customerDetailDto(7, { status: 'suspended' })));
    renderCustomers(PATH, admin);
    const { dialog } = await open('Suspend', 'Suspend customer');

    expect(within(dialog).getByText('Given7 Family7')).toBeInTheDocument();
    expect(within(dialog).getByText('CUS-TEST0007')).toBeInTheDocument();
    expect(within(dialog).getByText(/Account statuses and balances do not change\./)).toBeVisible();
    await userEvent.click(within(dialog).getByRole('button', { name: 'Suspend customer' }));

    expect(await screen.findByText('Customer suspended')).toBeInTheDocument();
    expect(admin.sent(`PATCH ${PATH}/status`)[0]?.body).toEqual({ status: 'suspended' });
  });

  it('closes on Escape and returns focus to the opener', async () => {
    renderCustomers(PATH, statusApi());
    const { opener } = await open('Deactivate', 'Deactivate customer');

    await userEvent.keyboard('{Escape}');

    await waitFor(() => {
      expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument();
    });
    expect(opener).toHaveFocus();
  });

  it('accepts an acknowledgement answer (P6-04)', async () => {
    const admin = statusApi();
    admin.on(`PATCH ${PATH}/status`, () =>
      ok(customerAcknowledgementDto(7, { status: 'suspended' })),
    );
    renderCustomers(PATH, admin);
    const { dialog } = await open('Suspend', 'Suspend customer');
    await userEvent.click(within(dialog).getByRole('button', { name: 'Suspend customer' }));

    expect(await screen.findByText('Customer suspended')).toBeInTheDocument();
  });

  it('reactivates a suspended customer', async () => {
    const admin = statusApi('suspended');
    admin.on(`PATCH ${PATH}/status`, () => ok(customerDetailDto(7, { status: 'active' })));
    renderCustomers(PATH, admin);
    const { dialog } = await open('Reactivate', 'Reactivate customer');

    await userEvent.click(within(dialog).getByRole('button', { name: 'Reactivate customer' }));

    expect(await screen.findByText('Customer reactivated')).toBeInTheDocument();
    expect(admin.sent(`PATCH ${PATH}/status`)[0]?.body).toEqual({ status: 'active' });
  });

  it('cannot be dismissed while the request runs', async () => {
    const admin = statusApi();
    admin.on(`PATCH ${PATH}/status`, pending);
    renderCustomers(PATH, admin);
    const { dialog } = await open('Deactivate', 'Deactivate customer');

    await userEvent.click(within(dialog).getByRole('button', { name: 'Deactivate customer' }));
    await userEvent.keyboard('{Escape}');

    expect(within(dialog).getByRole('button', { name: 'Deactivating…' })).toHaveAttribute(
      'aria-busy',
      'true',
    );
    expect(within(dialog).getByRole('button', { name: 'Cancel' })).toBeDisabled();
    expect(screen.getByRole('alertdialog')).toBeInTheDocument();
  });

  it('shows the blocked view without any account request when accounts.view is missing', async () => {
    // With accounts.view the open accounts are listed (CUS-D5, Stage 07; see the accounts tests).
    const admin = adminApi(
      PERMISSION_KEYS.filter((key) => key !== 'accounts.view'),
      { [`GET ${PATH}`]: () => ok(customerDetailDto(7)) },
    );
    admin.on(`PATCH ${PATH}/status`, () => refusal(409, 'CUSTOMER_HAS_OPEN_ACCOUNTS'));
    renderCustomers(PATH, admin);
    const { dialog } = await open('Deactivate', 'Deactivate customer');

    await userEvent.click(within(dialog).getByRole('button', { name: 'Deactivate customer' }));

    expect(
      await screen.findByRole('alertdialog', { name: 'Deactivation is blocked' }),
    ).toBeInTheDocument();
    expect(within(dialog).getByText('This customer has open accounts')).toBeInTheDocument();
    expect(
      within(dialog).queryByRole('button', { name: 'Deactivate customer' }),
    ).not.toBeInTheDocument();
    expect(within(dialog).getByRole('button', { name: 'Close' })).toBeInTheDocument();
    expect(admin.sent('GET /accounts')).toHaveLength(0);
    expect(admin.requests.some(({ path }) => path.startsWith('/accounts'))).toBe(false);
  });

  it('explains INVALID_STATUS_TRANSITION from a suspended customer without a submit', async () => {
    const admin = statusApi();
    renderCustomers(PATH, admin);
    const { dialog } = await open('Deactivate', 'Deactivate customer');

    // Someone suspended the customer meanwhile.
    admin.on(`PATCH ${PATH}/status`, () => refusal(409, 'INVALID_STATUS_TRANSITION'));
    admin.on(`GET ${PATH}`, () => ok(customerDetailDto(7, { status: 'suspended' })));
    await userEvent.click(within(dialog).getByRole('button', { name: 'Deactivate customer' }));

    expect(
      await screen.findByRole('alertdialog', { name: 'This status change is not available' }),
    ).toBeInTheDocument();
    expect(within(dialog).getByText('Current status: Suspended')).toBeInTheDocument();
    expect(
      within(dialog).getByText(/Reactivate the customer, then deactivate\./),
    ).toBeInTheDocument();
    expect(within(dialog).queryByRole('button', { name: /Deactivate/ })).not.toBeInTheDocument();
  });

  it('explains a suspend refused as an invalid transition when already suspended (G3-QA-9)', async () => {
    const admin = statusApi();
    renderCustomers(PATH, admin);
    const { dialog } = await open('Suspend', 'Suspend customer');

    admin.on(`PATCH ${PATH}/status`, () => refusal(409, 'INVALID_STATUS_TRANSITION'));
    admin.on(`GET ${PATH}`, () => ok(customerDetailDto(7, { status: 'suspended' })));
    await userEvent.click(within(dialog).getByRole('button', { name: 'Suspend customer' }));

    expect(
      await screen.findByRole('alertdialog', { name: 'This status change is not available' }),
    ).toBeInTheDocument();
    expect(within(dialog).getByText('Current status: Suspended')).toBeInTheDocument();
    expect(
      within(dialog).getByText('The customer is already suspended, so there is nothing to change.'),
    ).toBeInTheDocument();
    expect(within(dialog).queryByRole('button', { name: /Suspend/ })).not.toBeInTheDocument();
    expect(within(dialog).getByRole('button', { name: 'Close' })).toBeInTheDocument();
    expect(admin.sent(`PATCH ${PATH}/status`)).toHaveLength(1);
  });

  it('after an unknown outcome, checks the status and closes when it already changed', async () => {
    const admin = statusApi();
    admin.on(`PATCH ${PATH}/status`, () => refusal(503, 'TRANSACTION_OUTCOME_UNKNOWN'));
    renderCustomers(PATH, admin);
    const { dialog } = await open('Suspend', 'Suspend customer');
    await userEvent.click(within(dialog).getByRole('button', { name: 'Suspend customer' }));

    expect(
      await within(dialog).findByText('We could not confirm whether the change was saved'),
    ).toBeInTheDocument();
    expect(within(dialog).queryByRole('button', { name: 'Suspend customer' })).toBeNull();

    admin.on(`GET ${PATH}`, () => ok(customerDetailDto(7, { status: 'suspended' })));
    await userEvent.click(within(dialog).getByRole('button', { name: 'Check status' }));

    expect(await screen.findByText('The customer is already suspended.')).toBeInTheDocument();
    expect(screen.queryByText('Customer suspended')).not.toBeInTheDocument();
    expect(admin.sent(`PATCH ${PATH}/status`)).toHaveLength(1);
  });

  it('after an unknown outcome and no visible change, offers to send again', async () => {
    const admin = statusApi();
    admin.on(`PATCH ${PATH}/status`, () => refusal(503, 'TRANSACTION_OUTCOME_UNKNOWN'));
    renderCustomers(PATH, admin);
    const { dialog } = await open('Suspend', 'Suspend customer');
    await userEvent.click(within(dialog).getByRole('button', { name: 'Suspend customer' }));
    await userEvent.click(await within(dialog).findByRole('button', { name: 'Check status' }));

    expect(
      await within(dialog).findByText('Checked: no change is visible on the record'),
    ).toBeInTheDocument();
    expect(admin.sent(`PATCH ${PATH}/status`)).toHaveLength(1);
    expect(within(dialog).getByRole('button', { name: 'Send again' })).toBeInTheDocument();
  });

  it('after CONCURRENT_MODIFICATION, reads the customer and offers to try again', async () => {
    const admin = statusApi();
    admin.on(`PATCH ${PATH}/status`, () => refusal(409, 'CONCURRENT_MODIFICATION'));
    renderCustomers(PATH, admin);
    const { dialog } = await open('Suspend', 'Suspend customer');
    const reads = admin.sent(`GET ${PATH}`).length;
    await userEvent.click(within(dialog).getByRole('button', { name: 'Suspend customer' }));

    expect(
      await within(dialog).findByText('Another change happened at the same time'),
    ).toBeInTheDocument();
    expect(admin.sent(`GET ${PATH}`).length).toBe(reads + 1);
    expect(within(dialog).getByRole('button', { name: 'Try again' })).toBeInTheDocument();
  });
});
