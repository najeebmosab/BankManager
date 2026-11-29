import { useState } from 'react';
import { z } from 'zod';
import { CheckboxField } from '@/components/forms/CheckboxField';
import { Form } from '@/components/forms/Form';
import { FormActions } from '@/components/forms/FormActions';
import { FormGrid } from '@/components/forms/FormGrid';
import { FormSubmitButton } from '@/components/forms/FormSubmitButton';
import { amountSchema } from '@/components/forms/money-schema';
import { MoneyField } from '@/components/forms/MoneyField';
import { RadioGroupField } from '@/components/forms/RadioGroupField';
import { SelectField } from '@/components/forms/SelectField';
import { TextAreaField } from '@/components/forms/TextAreaField';
import { TextField } from '@/components/forms/TextField';
import { UnsavedChangesGuard } from '@/components/forms/UnsavedChangesGuard';
import { useFormSubmission } from '@/components/forms/use-form-submission';
import { useZodForm } from '@/components/forms/use-zod-form';
import { Button } from '@/components/ui/button';
import { Demo } from '../Demo';

const schema = z.object({
  name: z.string().trim().min(1, 'Name is required.'),
  email: z.email('Enter an email address, such as name@example.com.'),
  role: z.string().min(1, 'Choose a role.'),
  kind: z.string().min(1, 'Choose a contact method.'),
  limit: amountSchema,
  note: z.string().max(100, 'Note can have at most 100 characters.'),
  confirmed: z.boolean().refine((value) => value, 'Confirm: the details were checked.'),
});

const wait = () => new Promise<void>((resolve) => window.setTimeout(resolve, 900));

export default function FormValidationSection() {
  const [result, setResult] = useState('');
  const form = useZodForm(schema, {
    defaultValues: {
      name: '',
      email: '',
      role: '',
      kind: '',
      limit: '',
      note: '',
      confirmed: false,
    },
  });
  const submission = useFormSubmission({
    form,
    onSubmit: async (values) => {
      await wait();
      return values.email.startsWith('taken')
        ? { fieldErrors: [{ field: 'email', message: 'This email address is already used.' }] }
        : undefined;
    },
    onSuccess: () => {
      setResult('Saved (simulated).');
    },
  });

  return (
    <Demo title="Validated page form with unsaved-change guard">
      <p className="text-sm text-fg-muted">
        Submit empty for the error summary. An email starting with “taken” is refused by the
        simulated server. Change a value, then open another section to see the guard.
      </p>
      <Form submission={submission} aria-label="Example form">
        <FormGrid>
          <TextField control={form.control} name="name" label="Name" />
          <TextField control={form.control} name="email" label="Email" type="email" />
          <SelectField
            control={form.control}
            name="role"
            label="Role"
            placeholder="Choose a role"
            options={[
              { value: 'teller', label: 'Teller' },
              { value: 'auditor', label: 'Auditor' },
            ]}
          />
          <MoneyField control={form.control} name="limit" label="Example amount" />
          <RadioGroupField
            control={form.control}
            name="kind"
            label="Contact method"
            variant="cards"
            wide
            options={[
              { value: 'email', label: 'Email' },
              { value: 'phone', label: 'Phone' },
            ]}
          />
          <TextAreaField control={form.control} name="note" label="Note" optional wide />
          <CheckboxField
            control={form.control}
            name="confirmed"
            label="The details were checked"
            wide
          />
        </FormGrid>
        <FormActions>
          <Button
            onClick={() => {
              form.reset();
              setResult('');
            }}
          >
            Reset
          </Button>
          <FormSubmitButton loadingText="Saving…">Save</FormSubmitButton>
        </FormActions>
      </Form>
      <p role="status" className="text-sm">
        {result}
      </p>
      <UnsavedChangesGuard when={form.formState.isDirty} />
    </Demo>
  );
}
