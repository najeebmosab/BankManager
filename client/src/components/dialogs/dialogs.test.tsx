import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { type ReactNode, StrictMode, useState } from 'react';
import { createMemoryRouter } from 'react-router';
import { RouterProvider } from 'react-router/dom';
import { beforeAll, describe, expect, it, vi } from 'vitest';
import { z } from 'zod';
import type { SubmitFailure } from '@/components/forms/submit-failure';
import { TextField } from '@/components/forms/TextField';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogHeader } from '@/components/ui/dialog';
import { DialogBody } from '@/components/ui/dialog-layout';
import { ActionMenu } from '@/components/ui/dropdown-menu';
import { Sheet, SheetContent, SheetTitle, SheetTrigger } from '@/components/ui/sheet';
import { REPORT_LABEL } from '@/lib/error-reporting';
import { ConfirmDialog, type ConfirmDialogProps } from './ConfirmDialog';
import { FormDialog } from './FormDialog';

beforeAll(() => {
  window.ResizeObserver = class {
    observe() {}
    unobserve() {}
    disconnect() {}
  };
});

/** The dialogs guard navigation, so they need a data router, as in the application. */
function renderInRouter(ui: ReactNode) {
  const router = createMemoryRouter(
    [
      { path: '/', element: ui },
      { path: '/elsewhere', element: <h1>Elsewhere</h1> },
    ],
    { initialEntries: ['/'] },
  );
  render(<RouterProvider router={router} />);
  return router;
}

function deferred() {
  let resolve: (value: SubmitFailure | undefined) => void = () => {};
  const promise = new Promise<SubmitFailure | undefined>((done) => {
    resolve = done;
  });
  return {
    promise,
    resolve: (value?: SubmitFailure) => {
      resolve(value);
    },
  };
}

const schema = z.object({
  first: z.string().min(1, 'First name is required.'),
  last: z.string().min(1, 'Last name is required.'),
});

interface FormHarnessProps {
  onSubmit?: () => Promise<SubmitFailure | undefined>;
  onSuccess?: (values: z.output<typeof schema>) => void;
  hideTriggerWhenOpen?: boolean;
}

function FormHarness({
  onSubmit = () => Promise.resolve(undefined),
  onSuccess,
  hideTriggerWhenOpen = false,
}: FormHarnessProps) {
  const [open, setOpen] = useState(false);
  const [used, setUsed] = useState(false);
  return (
    <>
      <h1>Customers</h1>
      {hideTriggerWhenOpen && used ? null : (
        <Button
          onClick={() => {
            setOpen(true);
            setUsed(true);
          }}
        >
          Add customer
        </Button>
      )}
      <FormDialog
        open={open}
        onOpenChange={setOpen}
        title="Add customer"
        description="All fields are required."
        schema={schema}
        defaultValues={{ first: '', last: '' }}
        submitLabel="Save customer"
        onSubmit={onSubmit}
        onSuccess={onSuccess}
      >
        <TextField name="first" label="First name" />
        <TextField name="last" label="Last name" />
      </FormDialog>
    </>
  );
}

const opener = () => screen.getByRole('button', { name: 'Add customer', hidden: true });
const dialog = () => screen.queryByRole('dialog', { name: 'Add customer' });
const discard = () => screen.queryByRole('alertdialog', { name: 'Discard unsaved changes?' });
const first = () => screen.getByRole('textbox', { name: 'First name' });
const button = (name: string) => screen.getByRole('button', { name });
/** The page and the scrim: everything outside the dialog box. */
const clickOutside = () => {
  const overlay = document.querySelector('[role$="dialog"]')?.parentElement;
  if (!overlay) throw new Error('No dialog overlay.');
  return userEvent.click(overlay);
};

async function open(props: FormHarnessProps = {}) {
  renderInRouter(<FormHarness {...props} />);
  await userEvent.click(opener());
}

async function fill() {
  await userEvent.type(first(), 'Layla');
  await userEvent.type(screen.getByRole('textbox', { name: 'Last name' }), 'Haddad');
}

describe('FormDialog', () => {
  it('is labelled and described, and focuses the first field', async () => {
    await open();

    expect(dialog()).toHaveAttribute('aria-modal', 'true');
    expect(dialog()).toHaveAccessibleDescription('All fields are required.');
    expect(first()).toHaveFocus();
  });

  it('keeps Tab inside the dialog', async () => {
    await open();

    for (let step = 0; step < 8; step += 1) {
      await userEvent.tab();
      expect(dialog()).toContainElement(document.activeElement as HTMLElement | null);
    }
  });

  it.each([
    ['Cancel', () => userEvent.click(button('Cancel'))],
    ['the close button', () => userEvent.click(button('Close dialog'))],
    ['Escape', () => userEvent.keyboard('{Escape}')],
    ['an outside click', clickOutside],
  ])('closes a clean dialog with %s and returns focus', async (_name, close) => {
    await open();

    await close();

    expect(dialog()).not.toBeInTheDocument();
    expect(discard()).not.toBeInTheDocument();
    await waitFor(() => {
      expect(opener()).toHaveFocus();
    });
  });

  it('focuses the page heading when the opener is gone', async () => {
    await open({ hideTriggerWhenOpen: true });

    await userEvent.keyboard('{Escape}');

    await waitFor(() => {
      expect(screen.getByRole('heading', { name: 'Customers' })).toHaveFocus();
    });
  });

  it.each([
    ['Cancel', () => userEvent.click(button('Cancel'))],
    ['the close button', () => userEvent.click(button('Close dialog'))],
    ['Escape', () => userEvent.keyboard('{Escape}')],
    ['an outside click', clickOutside],
  ])('asks before discarding changes on %s', async (_name, close) => {
    await open();
    await userEvent.type(first(), 'Lay');

    await close();

    expect(discard()).toBeInTheDocument();
    expect(discard()).toHaveAccessibleDescription(
      'Your changes have not been saved and will be lost.',
    );
    expect(button('Keep editing')).toHaveFocus();
  });

  it('keeps the values on Keep editing and on Escape of the question', async () => {
    await open();
    await userEvent.type(first(), 'Lay');
    await userEvent.keyboard('{Escape}');

    await userEvent.click(button('Keep editing'));

    expect(discard()).not.toBeInTheDocument();
    await waitFor(() => {
      expect(first()).toHaveFocus();
    });
    expect(first()).toHaveValue('Lay');

    await userEvent.keyboard('{Escape}');
    await userEvent.keyboard('{Escape}');
    expect(discard()).not.toBeInTheDocument();
    expect(dialog()).toBeInTheDocument();
  });

  it('discards, returns focus to the opener, and opens fresh next time', async () => {
    await open();
    await userEvent.type(first(), 'Lay');
    await userEvent.click(button('Cancel'));

    await userEvent.click(button('Discard changes'));

    expect(dialog()).not.toBeInTheDocument();
    expect(discard()).not.toBeInTheDocument();
    await waitFor(() => {
      expect(opener()).toHaveFocus();
    });

    await userEvent.click(opener());
    expect(first()).toHaveValue('');
  });

  it('ignores every close control and a second submit while submitting', async () => {
    const request = deferred();
    const onSubmit = vi.fn(() => request.promise);
    const onSuccess = vi.fn();
    await open({ onSubmit, onSuccess });
    const region = screen.getByRole('status');
    expect(region).toBeEmptyDOMElement();
    await fill();
    const form = first().closest('form');
    if (!form) throw new Error('No form.');

    fireEvent.submit(form);
    fireEvent.submit(form);
    await screen.findByRole('button', { name: 'Working…' });

    expect(screen.getByRole('status')).toBe(region);
    expect(region).toHaveTextContent('Working…');
    expect(screen.queryByRole('button', { name: 'Close dialog' })).not.toBeInTheDocument();
    expect(button('Cancel')).toBeDisabled();
    await userEvent.click(button('Working…'));
    await userEvent.keyboard('{Escape}');
    await clickOutside();
    expect(dialog()).toBeInTheDocument();
    expect(discard()).not.toBeInTheDocument();
    expect(onSubmit).toHaveBeenCalledOnce();

    request.resolve();

    await waitFor(() => {
      expect(dialog()).not.toBeInTheDocument();
    });
    expect(onSuccess).toHaveBeenCalledExactlyOnceWith({ first: 'Layla', last: 'Haddad' });
    await waitFor(() => {
      expect(opener()).toHaveFocus();
    });
  });

  it('shows a server error inside, keeps the values, and stays dirty', async () => {
    const onSuccess = vi.fn();
    await open({
      onSubmit: () =>
        Promise.resolve({ message: 'The server returned an error.', requestId: 'req_test2' }),
      onSuccess,
    });
    await fill();

    await userEvent.click(button('Save customer'));

    const alert = await screen.findByRole('alert');
    expect(dialog()).toContainElement(alert);
    expect(alert).toHaveTextContent('The server returned an error.');
    expect(first()).toHaveValue('Layla');
    expect(onSuccess).not.toHaveBeenCalled();

    await userEvent.keyboard('{Escape}');
    expect(discard()).toBeInTheDocument();
  });

  it('shows validation problems inside and focuses the first field', async () => {
    const onSubmit = vi.fn(() => Promise.resolve(undefined));
    await open({ onSubmit });

    await userEvent.click(button('Save customer'));

    expect(await screen.findByRole('alert')).toHaveTextContent('2 fields need attention');
    expect(first()).toHaveFocus();
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it('survives the development double mount', async () => {
    renderInRouter(
      <StrictMode>
        <FormHarness />
      </StrictMode>,
    );
    await userEvent.click(opener());
    await new Promise((resolve) => setTimeout(resolve, 10));

    expect(first()).toHaveFocus();
    await userEvent.keyboard('{Escape}');
    await waitFor(() => {
      expect(opener()).toHaveFocus();
    });
  });
});

function ConfirmHarness(
  props: Partial<Pick<ConfirmDialogProps, 'onConfirm' | 'onSuccess' | 'destructive'>>,
) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <h1>Customer</h1>
      <Button
        onClick={() => {
          setOpen(true);
        }}
      >
        Suspend
      </Button>
      <ConfirmDialog
        open={open}
        onOpenChange={setOpen}
        title="Suspend customer"
        description="You can reactivate the customer later."
        subject={{ title: 'Test Person', meta: 'CUS-TEST0001', status: <span>Active</span> }}
        confirmLabel="Suspend customer"
        onConfirm={() => Promise.resolve(undefined)}
        {...props}
      >
        <p>No operation will be possible for this customer.</p>
      </ConfirmDialog>
    </>
  );
}

const confirmDialog = () => screen.queryByRole('alertdialog', { name: 'Suspend customer' });

async function openConfirm(props: Parameters<typeof ConfirmHarness>[0] = {}) {
  renderInRouter(<ConfirmHarness {...props} />);
  await userEvent.click(button('Suspend'));
}

describe('ConfirmDialog', () => {
  it('names the record and focuses the title, as it has no field', async () => {
    await openConfirm();

    expect(confirmDialog()).toHaveTextContent('Test Person');
    expect(confirmDialog()).toHaveTextContent('CUS-TEST0001');
    expect(screen.getByRole('heading', { name: 'Suspend customer' })).toHaveFocus();
  });

  it.each([
    ['Cancel', () => userEvent.click(button('Cancel'))],
    ['the close button', () => userEvent.click(button('Close dialog'))],
    ['Escape', () => userEvent.keyboard('{Escape}')],
    ['an outside click', clickOutside],
  ])('closes with %s without confirming', async (_name, close) => {
    const onConfirm = vi.fn(() => Promise.resolve(undefined));
    await openConfirm({ onConfirm });

    await close();

    expect(confirmDialog()).not.toBeInTheDocument();
    expect(onConfirm).not.toHaveBeenCalled();
    await waitFor(() => {
      expect(button('Suspend')).toHaveFocus();
    });
  });

  it('runs the action once, cannot be dismissed while busy, then closes', async () => {
    const request = deferred();
    const onConfirm = vi.fn(() => request.promise);
    const onSuccess = vi.fn();
    await openConfirm({ onConfirm, onSuccess, destructive: true });
    const confirm = button('Suspend customer');

    // Two synchronous activations, before any re-render.
    fireEvent.click(confirm);
    fireEvent.click(confirm);

    expect(confirm).toHaveAttribute('aria-busy', 'true');
    expect(screen.getByRole('status')).toHaveTextContent('Working…');
    expect(button('Cancel')).toBeDisabled();
    expect(screen.queryByRole('button', { name: 'Close dialog' })).not.toBeInTheDocument();
    await userEvent.keyboard('{Escape}');
    await clickOutside();
    expect(confirmDialog()).toBeInTheDocument();
    expect(onConfirm).toHaveBeenCalledOnce();

    request.resolve();

    await waitFor(() => {
      expect(confirmDialog()).not.toBeInTheDocument();
    });
    expect(onSuccess).toHaveBeenCalledOnce();
  });

  it('shows a refusal inside, allows another try, and forgets it on reopening', async () => {
    const onConfirm = vi.fn(() =>
      Promise.resolve({ message: 'The record changed meanwhile. Nothing was saved.' }),
    );
    await openConfirm({ onConfirm });

    await userEvent.click(button('Suspend customer'));

    expect(await screen.findByRole('alert')).toHaveTextContent('Nothing was saved.');
    await userEvent.click(button('Suspend customer'));
    expect(onConfirm).toHaveBeenCalledTimes(2);

    await userEvent.click(button('Cancel'));
    await userEvent.click(button('Suspend'));
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });

  it('reports a thrown error without claiming success', async () => {
    const reported = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const onSuccess = vi.fn();
    await openConfirm({
      onConfirm: () => Promise.reject(new Error('network')),
      onSuccess,
    });

    await userEvent.click(button('Suspend customer'));

    expect(await screen.findByRole('alert')).toHaveTextContent('Check the current record');
    expect(reported.mock.calls).toStrictEqual([
      [REPORT_LABEL, { source: 'confirm-dialog', kind: 'error', name: 'Error' }],
    ]);
    expect(onSuccess).not.toHaveBeenCalled();
  });
});

describe('Dialog and Sheet', () => {
  it('returns focus to the menu button when opened from a menu item that closes', async () => {
    function MenuHarness() {
      const [menu, setMenu] = useState(true);
      const [open, setOpen] = useState(false);
      return (
        <>
          <h1>List</h1>
          <button type="button" id="row-menu">
            Row actions
          </button>
          {menu ? (
            <div role="menu" aria-labelledby="row-menu">
              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  setOpen(true);
                }}
              >
                Details
              </button>
            </div>
          ) : null}
          <Dialog open={open} onOpenChange={setOpen}>
            <DialogContent aria-describedby={undefined}>
              <DialogHeader title="Record details" />
              <DialogBody>
                <Button
                  onClick={() => {
                    setMenu(false);
                  }}
                >
                  Close menu
                </Button>
              </DialogBody>
            </DialogContent>
          </Dialog>
        </>
      );
    }
    renderInRouter(<MenuHarness />);
    await userEvent.click(screen.getByRole('menuitem', { name: 'Details' }));
    expect(screen.getByRole('heading', { name: 'Record details' })).toHaveFocus();
    await userEvent.click(button('Close menu'));

    await userEvent.keyboard('{Escape}');

    await waitFor(() => {
      expect(button('Row actions')).toHaveFocus();
    });
  });

  it('works with a real row menu and leaves the page usable afterwards', async () => {
    function RowHarness() {
      const [open, setOpen] = useState(false);
      return (
        <>
          <h1>List</h1>
          <ActionMenu
            label="Actions for Test Person"
            items={[
              {
                id: 'suspend',
                label: 'Suspend',
                onSelect: () => {
                  setOpen(true);
                },
              },
            ]}
          />
          <ConfirmDialog
            open={open}
            onOpenChange={setOpen}
            title="Suspend customer"
            confirmLabel="Suspend customer"
            onConfirm={() => Promise.resolve(undefined)}
          >
            <p>No operation will be possible.</p>
          </ConfirmDialog>
        </>
      );
    }
    renderInRouter(<RowHarness />);
    await userEvent.click(button('Actions for Test Person'));
    await userEvent.click(await screen.findByRole('menuitem', { name: 'Suspend' }));
    expect(confirmDialog()).toHaveAccessibleDescription('No operation will be possible.');

    await userEvent.keyboard('{Escape}');

    await waitFor(() => {
      expect(button('Actions for Test Person')).toHaveFocus();
    });
    await waitFor(() => {
      expect(document.body.style.pointerEvents).not.toBe('none');
    });
  });

  it('can refuse outside clicks while Escape still closes', async () => {
    const onOpenChange = vi.fn();
    renderInRouter(
      <Dialog open onOpenChange={onOpenChange}>
        <DialogContent dismissOnOutsideClick={false} aria-describedby={undefined}>
          <DialogHeader title="Receipt" />
        </DialogContent>
      </Dialog>,
    );

    await clickOutside();
    expect(onOpenChange).not.toHaveBeenCalled();

    await userEvent.keyboard('{Escape}');
    expect(onOpenChange).toHaveBeenCalledWith(false);
  });

  it('opens a sheet as a dialog and returns focus to its trigger', async () => {
    renderInRouter(
      <Sheet>
        <SheetTrigger>Open navigation</SheetTrigger>
        <SheetContent aria-describedby={undefined}>
          <SheetTitle>Navigation</SheetTitle>
        </SheetContent>
      </Sheet>,
    );

    await userEvent.click(button('Open navigation'));
    expect(screen.getByRole('heading', { name: 'Navigation' })).toHaveFocus();
    await userEvent.keyboard('{Escape}');

    await waitFor(() => {
      expect(button('Open navigation')).toHaveFocus();
    });
  });
});

describe('Leaving the page and stray pointer actions', () => {
  it('asks before in-app navigation discards a dirty dialog', async () => {
    const router = renderInRouter(<FormHarness />);
    await userEvent.click(opener());
    await userEvent.type(first(), 'Layla');

    await act(() => router.navigate('/elsewhere'));
    expect(discard()).toBeInTheDocument();
    await userEvent.click(button('Keep editing'));
    expect(router.state.location.pathname).toBe('/');
    expect(first()).toHaveValue('Layla');

    await act(() => router.navigate('/elsewhere'));
    await userEvent.click(button('Discard changes'));
    await waitFor(() => {
      expect(router.state.location.pathname).toBe('/elsewhere');
    });
  });

  it('refuses navigation while a confirmation is running', async () => {
    const request = deferred();
    const router = renderInRouter(<ConfirmHarness onConfirm={() => request.promise} />);
    await userEvent.click(button('Suspend'));
    await userEvent.click(button('Suspend customer'));

    await act(() => router.navigate('/elsewhere'));

    expect(router.state.location.pathname).toBe('/');
    expect(discard()).not.toBeInTheDocument();
    await act(async () => {
      request.resolve();
      await request.promise;
    });
    expect(confirmDialog()).not.toBeInTheDocument();
  });

  it('ignores a completion that arrives after the dialog is gone', async () => {
    const request = deferred();
    const onSuccess = vi.fn();
    const onOpenChange = vi.fn();
    const router = createMemoryRouter([
      {
        path: '/',
        element: (
          <ConfirmDialog
            open
            onOpenChange={onOpenChange}
            title="Suspend customer"
            confirmLabel="Suspend customer"
            onConfirm={() => request.promise}
            onSuccess={onSuccess}
          >
            <p>No operation will be possible.</p>
          </ConfirmDialog>
        ),
      },
    ]);
    const view = render(<RouterProvider router={router} />);
    await userEvent.click(button('Suspend customer'));

    view.unmount();
    request.resolve();
    await request.promise;

    expect(onOpenChange).not.toHaveBeenCalled();
    expect(onSuccess).not.toHaveBeenCalled();
  });

  it('keeps focus in the field after an outside click is turned down', async () => {
    await open();
    await userEvent.type(first(), 'Layla');

    await clickOutside();
    await userEvent.click(button('Keep editing'));

    await waitFor(() => {
      expect(first()).toHaveFocus();
    });
  });

  it('ignores a drag that starts inside a confirmation and ends on the scrim', async () => {
    await openConfirm();
    const overlay = confirmDialog()?.parentElement;
    if (!overlay) throw new Error('No dialog overlay.');

    fireEvent.pointerDown(screen.getByRole('heading', { name: 'Suspend customer' }));
    fireEvent.click(overlay);

    expect(confirmDialog()).toBeInTheDocument();
  });

  it('renders a disabled menu item without a link', async () => {
    renderInRouter(
      <ActionMenu
        label="Actions"
        items={[{ id: 'open', label: 'Open record', to: '/elsewhere', disabled: true }]}
      />,
    );

    await userEvent.click(button('Actions'));

    expect(screen.getByRole('menuitem', { name: 'Open record' })).not.toHaveAttribute('href');
  });
});
