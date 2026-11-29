import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createMemoryRouter, Link, useNavigate } from 'react-router';
import { RouterProvider } from 'react-router/dom';
import { describe, expect, it, vi } from 'vitest';
import { z } from 'zod';
import { Form } from './Form';
import { FormSubmitButton } from './FormSubmitButton';
import { TextField } from './TextField';
import { UnsavedChangesGuard } from './UnsavedChangesGuard';
import { useFormSubmission } from './use-form-submission';
import { useZodForm } from './use-zod-form';

const schema = z.object({ name: z.string().min(1, 'Name is required.') });

function EditPage() {
  const navigate = useNavigate();
  const form = useZodForm(schema, { defaultValues: { name: 'Layla' } });
  const submission = useFormSubmission({
    form,
    onSubmit: () => Promise.resolve(undefined),
    // Navigating in the same tick must not trigger the guard.
    onSuccess: () => void navigate('/list'),
  });
  return (
    <>
      <h1>Edit</h1>
      <Link to="/list">Back to list</Link>
      <Form submission={submission}>
        <TextField name="name" label="Name" />
        <FormSubmitButton>Save</FormSubmitButton>
      </Form>
      <UnsavedChangesGuard when={form.formState.isDirty} />
    </>
  );
}

function setup() {
  const router = createMemoryRouter(
    [
      { path: '/edit', element: <EditPage /> },
      { path: '/list', element: <h1>List</h1> },
    ],
    { initialEntries: ['/edit'] },
  );
  render(<RouterProvider router={router} />);
  return router;
}

const nameBox = () => screen.getByRole('textbox', { name: 'Name' });
const leave = () => userEvent.click(screen.getByRole('link', { name: 'Back to list' }));
const question = () => screen.queryByRole('alertdialog', { name: 'Discard unsaved changes?' });

describe('UnsavedChangesGuard', () => {
  it('lets a clean form be left without a question', async () => {
    const router = setup();

    await leave();

    expect(router.state.location.pathname).toBe('/list');
    expect(question()).not.toBeInTheDocument();
  });

  it('asks before leaving a dirty form, and keeps editing with focus returned', async () => {
    const router = setup();
    await userEvent.type(nameBox(), ' H');

    await leave();

    expect(question()).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Keep editing' })).toHaveFocus();
    await userEvent.click(screen.getByRole('button', { name: 'Keep editing' }));

    await waitFor(() => {
      expect(screen.getByRole('link', { name: 'Back to list' })).toHaveFocus();
    });
    expect(question()).not.toBeInTheDocument();
    expect(router.state.location.pathname).toBe('/edit');
    expect(nameBox()).toHaveValue('Layla H');
  });

  it('leaves after Discard changes', async () => {
    const router = setup();
    await userEvent.type(nameBox(), 'x');
    await leave();

    await userEvent.click(screen.getByRole('button', { name: 'Discard changes' }));

    expect(await screen.findByRole('heading', { name: 'List' })).toBeInTheDocument();
    expect(router.state.location.pathname).toBe('/list');
  });

  it('does not ask when navigation follows a successful save', async () => {
    const router = setup();
    await userEvent.type(nameBox(), 'x');

    await userEvent.click(screen.getByRole('button', { name: 'Save' }));

    await waitFor(() => {
      expect(router.state.location.pathname).toBe('/list');
    });
    expect(question()).not.toBeInTheDocument();
  });

  it('warns before the tab is closed only while dirty', async () => {
    setup();
    const unload = () => {
      const event = new Event('beforeunload', { cancelable: true });
      window.dispatchEvent(event);
      return event.defaultPrevented;
    };
    expect(unload()).toBe(false);

    await userEvent.type(nameBox(), 'x');
    expect(unload()).toBe(true);

    await userEvent.type(nameBox(), '{Backspace}');
    expect(unload()).toBe(false);
    expect(vi.isFakeTimers()).toBe(false);
  });
});
