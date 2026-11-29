import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeAll, describe, expect, it, vi } from 'vitest';
import { z } from 'zod';
import { REPORT_LABEL } from '@/lib/error-reporting';
import { CheckboxField } from './CheckboxField';
import { Form } from './Form';
import { FormSubmitButton } from './FormSubmitButton';
import { amountSchema } from './money-schema';
import { MoneyField } from './MoneyField';
import { RadioGroupField } from './RadioGroupField';
import { SelectField } from './SelectField';
import type { SubmitFailure } from './submit-failure';
import { TextAreaField } from './TextAreaField';
import { TextField } from './TextField';
import { useFormSubmission } from './use-form-submission';
import { useZodForm } from './use-zod-form';

beforeAll(() => {
  // jsdom lacks these; Radix Checkbox and RadioGroup use them.
  window.ResizeObserver = class {
    observe() {}
    unobserve() {}
    disconnect() {}
  };
  Element.prototype.scrollIntoView = () => {};
  Element.prototype.hasPointerCapture = () => false;
  Element.prototype.releasePointerCapture = () => {};
});

const schema = z.object({
  name: z.string().trim().min(1, 'First name is required.'),
  email: z.email('Enter an email address.'),
  note: z.string().max(10, 'Note can have at most 10 characters.'),
});

interface HarnessProps {
  onSubmit?: (values: z.output<typeof schema>) => Promise<SubmitFailure | undefined>;
  onSuccess?: () => void;
}

function Harness({ onSubmit = () => Promise.resolve(undefined), onSuccess }: HarnessProps) {
  const form = useZodForm(schema, { defaultValues: { name: '', email: '', note: '' } });
  const submission = useFormSubmission({ form, onSubmit, onSuccess });
  return (
    <Form submission={submission} aria-label="Customer">
      <TextField control={form.control} name="name" label="First name" />
      <TextField name="email" label="Email" hint="Used for notices." />
      <TextAreaField name="note" label="Note" optional />
      <output>{form.formState.isDirty ? 'dirty' : 'clean'}</output>
      <FormSubmitButton>Save</FormSubmitButton>
    </Form>
  );
}

const name = () => screen.getByRole('textbox', { name: 'First name' });
const email = () => screen.getByRole('textbox', { name: 'Email' });
const note = () => screen.getByRole('textbox', { name: 'Note (optional)' });
const save = () => screen.getByRole('button', { name: 'Save' });

async function fillValid() {
  await userEvent.type(name(), 'Layla');
  await userEvent.type(email(), 'layla@example.com');
}

describe('Form validation', () => {
  it('does not validate before the first submit', async () => {
    render(<Harness />);

    await userEvent.type(email(), 'wrong');
    await userEvent.tab();

    expect(email()).not.toHaveAttribute('aria-invalid');
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });

  it('shows a summary for two problems and focuses the first field in reading order', async () => {
    const onSubmit = vi.fn(() => Promise.resolve(undefined));
    render(<Harness onSubmit={onSubmit} />);

    await userEvent.click(save());

    const summary = await screen.findByRole('alert');
    expect(summary).toHaveTextContent('2 fields need attention');
    const links = within(summary).getAllByRole('link');
    expect(links.map((link) => link.textContent)).toEqual([
      'First name is required.',
      'Enter an email address.',
    ]);
    expect(name()).toHaveFocus();
    expect(name()).toHaveAttribute('aria-invalid', 'true');
    expect(name()).toHaveAccessibleDescription('First name is required.');
    expect(email()).toHaveAccessibleDescription('Used for notices. Enter an email address.');
    expect(onSubmit).not.toHaveBeenCalled();

    await userEvent.click(within(summary).getByRole('link', { name: 'Enter an email address.' }));
    expect(email()).toHaveFocus();
  });

  it('has marked and described the field by the time it takes focus', async () => {
    render(<Harness />);
    await userEvent.type(email(), 'layla@example.com');
    const atFocus: (string | null)[] = [];
    name().addEventListener('focus', () => {
      const id = name().getAttribute('aria-describedby');
      atFocus.push(name().getAttribute('aria-invalid'));
      atFocus.push(id ? (document.getElementById(id)?.textContent ?? null) : null);
    });

    await userEvent.click(save());

    await waitFor(() => {
      expect(name()).toHaveFocus();
    });
    expect(atFocus).toEqual(['true', 'First name is required.']);
  });

  it('shows no summary for a single problem', async () => {
    render(<Harness />);
    await userEvent.type(name(), 'Layla');

    await userEvent.click(save());

    await waitFor(() => {
      expect(email()).toHaveFocus();
    });
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    expect(email()).toHaveAttribute('aria-invalid', 'true');
  });

  it('clears an error as soon as the value is valid and never changes the value', async () => {
    render(<Harness />);
    await userEvent.type(note(), '  far too long  ');
    await userEvent.click(save());
    await screen.findByRole('alert');

    await userEvent.type(name(), 'L');

    await waitFor(() => {
      expect(name()).not.toHaveAttribute('aria-invalid');
    });
    expect(screen.queryByText('First name is required.')).not.toBeInTheDocument();
    expect(note()).toHaveValue('  far too long  ');
    expect(note()).toHaveAttribute('aria-invalid', 'true');
  });
});

describe('Form submission', () => {
  it('refuses a second submit while one is running, even before a re-render', async () => {
    let finish: (value: undefined) => void = () => {};
    const onSubmit = vi.fn(
      () =>
        new Promise<undefined>((resolve) => {
          finish = resolve;
        }),
    );
    const onSuccess = vi.fn();
    render(<Harness onSubmit={onSubmit} onSuccess={onSuccess} />);
    await fillValid();
    const form = screen.getByRole('form', { name: 'Customer' });

    // Two synchronous submit events, with no chance to re-render in between.
    fireEvent.submit(form);
    fireEvent.submit(form);

    const busy = await screen.findByRole('button', { name: 'Working…' });
    expect(busy).toHaveAttribute('aria-busy', 'true');
    expect(name()).toHaveAttribute('readonly');
    await userEvent.click(busy);
    fireEvent.submit(form);
    expect(onSubmit).toHaveBeenCalledOnce();

    finish(undefined);

    await waitFor(() => {
      expect(onSuccess).toHaveBeenCalledOnce();
    });
    expect(save()).toBeEnabled();
    expect(name()).not.toHaveAttribute('readonly');
    expect(name()).toHaveValue('Layla');
    expect(screen.getByRole('status')).toHaveTextContent('clean');
  });

  it('tracks unsaved changes', async () => {
    render(<Harness />);
    expect(screen.getByRole('status')).toHaveTextContent('clean');

    await userEvent.type(name(), 'a');
    expect(screen.getByRole('status')).toHaveTextContent('dirty');

    await userEvent.clear(name());
    expect(screen.getByRole('status')).toHaveTextContent('clean');
  });

  it('puts server field errors at their fields, keeps values, and allows another try', async () => {
    const onSubmit = vi
      .fn<() => Promise<SubmitFailure | undefined>>()
      .mockResolvedValueOnce({
        fieldErrors: [
          { field: 'email', message: 'This email address is already used.' },
          { field: 'name', message: 'This name was refused.' },
        ],
      })
      .mockResolvedValue(undefined);
    const onSuccess = vi.fn();
    render(<Harness onSubmit={onSubmit} onSuccess={onSuccess} />);
    await fillValid();

    await userEvent.click(save());

    const summary = await screen.findByRole('alert');
    expect(
      within(summary)
        .getAllByRole('link')
        .map((link) => link.textContent),
    ).toEqual(['This name was refused.', 'This email address is already used.']);
    expect(name()).toHaveFocus();
    expect(name()).toHaveValue('Layla');
    expect(email()).toHaveValue('layla@example.com');
    expect(screen.getByRole('status')).toHaveTextContent('dirty');
    expect(onSuccess).not.toHaveBeenCalled();

    // The server message leaves as soon as the value changes to a valid one.
    await userEvent.type(email(), 'x');
    await waitFor(() => {
      expect(email()).not.toHaveAttribute('aria-invalid');
    });

    await userEvent.click(save());
    await waitFor(() => {
      expect(onSuccess).toHaveBeenCalledOnce();
    });
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });

  it('shows a general refusal and unmatched field problems in an alert', async () => {
    render(
      <Harness
        onSubmit={() =>
          Promise.resolve({
            title: 'Nothing was saved',
            message: 'The record changed meanwhile.',
            requestId: 'req_test1',
            fieldErrors: [{ field: 'unknownField', message: 'A hidden value was refused.' }],
          })
        }
      />,
    );
    await fillValid();

    await userEvent.click(save());

    const alert = await screen.findByRole('alert');
    expect(alert).toHaveTextContent('Nothing was saved');
    expect(alert).toHaveTextContent('The record changed meanwhile.');
    expect(alert).toHaveTextContent('A hidden value was refused.');
    expect(alert).toHaveTextContent('Request ID req_test1');
    expect(email()).toHaveValue('layla@example.com');
  });

  it('reports a thrown error safely and shows that the outcome must be checked', async () => {
    const reported = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    render(<Harness onSubmit={() => Promise.reject(new Error('network'))} />);
    await fillValid();

    await userEvent.click(save());

    expect(await screen.findByRole('alert')).toHaveTextContent('Check the current record');
    expect(reported.mock.calls).toStrictEqual([
      [REPORT_LABEL, { source: 'form-submission', kind: 'error', name: 'Error' }],
    ]);
    expect(name()).toHaveValue('Layla');
    expect(save()).not.toHaveAttribute('aria-busy');
  });
});

const choiceSchema = z.object({
  role: z.string().min(1, 'Choose a role.'),
  kind: z.string().min(1, 'Choose a kind.'),
  confirmed: z.boolean().refine((value) => value, 'Confirm the details.'),
  amount: amountSchema,
});

function ChoiceHarness({ onSubmit }: { onSubmit: (values: unknown) => void }) {
  const form = useZodForm(choiceSchema, {
    defaultValues: { role: '', kind: '', confirmed: false, amount: '' },
  });
  const submission = useFormSubmission({
    form,
    onSubmit: (values) => {
      onSubmit(values);
      return Promise.resolve(undefined);
    },
  });
  return (
    <Form submission={submission}>
      <SelectField
        name="role"
        label="Role"
        placeholder="Choose a role"
        options={[
          { value: 'teller', label: 'Teller' },
          { value: 'auditor', label: 'Auditor' },
        ]}
      />
      <RadioGroupField
        name="kind"
        label="Account type"
        variant="cards"
        options={[
          { value: 'current', label: 'Current', hint: 'For daily use.' },
          { value: 'savings', label: 'Savings' },
        ]}
      />
      <CheckboxField name="confirmed" label="The details are correct" />
      <MoneyField name="amount" label="Amount" />
      <FormSubmitButton>Save</FormSubmitButton>
    </Form>
  );
}

describe('Choice and money fields', () => {
  it('reports every control in one pass and focuses the first one', async () => {
    render(<ChoiceHarness onSubmit={() => {}} />);

    await userEvent.click(save());

    const summary = await screen.findByRole('alert');
    expect(summary).toHaveTextContent('4 fields need attention');
    const role = screen.getByRole('combobox', { name: 'Role' });
    expect(role).toHaveFocus();
    expect(role).toHaveAttribute('aria-invalid', 'true');
    expect(screen.getByRole('radiogroup', { name: 'Account type' })).toHaveAccessibleDescription(
      'Choose a kind.',
    );

    await userEvent.click(within(summary).getByRole('link', { name: 'Confirm the details.' }));
    expect(screen.getByRole('checkbox', { name: 'The details are correct' })).toHaveFocus();
  });

  it('submits the chosen values with the amount parsed to agorot', async () => {
    const onSubmit = vi.fn();
    render(<ChoiceHarness onSubmit={onSubmit} />);

    await userEvent.selectOptions(screen.getByRole('combobox', { name: 'Role' }), 'Auditor');
    await userEvent.click(screen.getByRole('radio', { name: 'Savings' }));
    await userEvent.click(screen.getByText('The details are correct'));
    const amount = screen.getByRole('textbox', { name: 'Amount' });
    await userEvent.type(amount, '1,250.5');
    await userEvent.click(save());

    await waitFor(() => {
      expect(onSubmit).toHaveBeenCalledWith({
        role: 'auditor',
        kind: 'savings',
        confirmed: true,
        amount: 125_050,
      });
    });
    expect(amount).toHaveValue('1,250.5');
    expect(screen.getByRole('combobox', { name: 'Role' })).toHaveDisplayValue('Auditor');
  });

  it('types an amount as text without reformatting it and rejects a third decimal', async () => {
    render(<ChoiceHarness onSubmit={() => {}} />);
    const amount = screen.getByRole('textbox', { name: 'Amount' });

    await userEvent.type(amount, '001.005');
    await userEvent.tab();
    await userEvent.click(save());

    expect(amount).toHaveAttribute('type', 'text');
    expect(amount).toHaveAttribute('inputmode', 'decimal');
    expect(amount).toHaveValue('001.005');
    await waitFor(() => {
      expect(amount).toHaveAccessibleDescription('Use at most two decimal places.');
    });
  });
});
