import { RotateCcw } from 'lucide-react';
import { useEffect, useState } from 'react';
import { DescriptionList } from '@/components/data-display/DescriptionList';
import { ErrorState } from '@/components/feedback/ErrorState';
import { LoadingSkeleton } from '@/components/feedback/LoadingSkeleton';
import { Field } from '@/components/forms/Field';
import { Form } from '@/components/forms/Form';
import { FormActions } from '@/components/forms/FormActions';
import { FormSubmitButton } from '@/components/forms/FormSubmitButton';
import { TextField } from '@/components/forms/TextField';
import { UnsavedChangesGuard } from '@/components/forms/UnsavedChangesGuard';
import { useFormSubmission } from '@/components/forms/use-form-submission';
import { useZodForm } from '@/components/forms/use-zod-form';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { adminFailureOf } from '@/features/employees/admin/admin-failure';
import { useToast } from '@/hooks/use-toast';
import { PageHeader } from '@/layouts/PageHeader';
import { ApiError } from '@/lib/api-error';
import { formatDateTime } from '@/lib/dates';
import { useCan } from '@/lib/permissions';
import { useQueryClient } from '@tanstack/react-query';
import { refreshSettings, useSettings, useUpdateSettings } from './settings-api';
import {
  BANK_NAME_MAX_LENGTH,
  type BankNameInput,
  bankNameFormSchema,
  type Settings,
} from './settings-model';

/** SET-01 at /settings: the bank name is editable; currency and time zone are fixed. */
export function SettingsPage() {
  const query = useSettings();
  const requestId = query.error instanceof ApiError ? query.error.requestId : undefined;

  return (
    <>
      <PageHeader
        title="Settings"
        subtitle="The bank name shown in the application. Currency and time zone are fixed."
      />
      {query.isError ? (
        <ErrorState
          title="Settings could not be loaded"
          requestId={requestId}
          retrying={query.isFetching}
          onRetry={() => void query.refetch()}
        />
      ) : query.data ? (
        <SettingsForm settings={query.data} />
      ) : (
        <LoadingSkeleton shape="details" count={4} />
      )}
    </>
  );
}

function SettingsForm({ settings }: { settings: Settings }) {
  const can = useCan();
  const canManage = can('settings.manage');
  const update = useUpdateSettings();
  const queryClient = useQueryClient();
  const { toast } = useToast();
  const form = useZodForm(bankNameFormSchema, { defaultValues: { bankName: settings.bankName } });
  const [unknownOutcome, setUnknownOutcome] = useState(false);
  const { isDirty } = form.formState;

  // The saved value becomes the clean state, but never over what the person is typing:
  // a background refetch that brings another name leaves unsaved input untouched.
  useEffect(() => {
    if (!form.formState.isDirty) form.reset({ bankName: settings.bankName });
  }, [form, settings.bankName]);

  const submission = useFormSubmission({
    form,
    onSubmit: async ({ bankName }) => {
      setUnknownOutcome(false);
      try {
        await update.mutateAsync(bankName);
        return undefined;
      } catch (error) {
        const refusal = adminFailureOf(error);
        if (refusal.reload) setUnknownOutcome(true);
        return refusal.failure;
      }
    },
    onSuccess: () => {
      toast({ message: 'Settings saved' });
    },
  });

  return (
    <div className="mx-auto flex w-full max-w-2xl flex-col gap-6">
      <UnsavedChangesGuard when={isDirty} busy={submission.submitting} />
      <Card title="Bank information">
        {canManage ? (
          <Form submission={submission}>
            <TextField<BankNameInput>
              name="bankName"
              label="Bank name"
              maxLength={BANK_NAME_MAX_LENGTH + 20}
              hint="2 to 100 characters. Shown in the application header."
            />
            {unknownOutcome ? (
              <Alert tone="warning" title="Verify before saving again" live>
                <Button
                  variant="secondary"
                  onClick={() => {
                    setUnknownOutcome(false);
                    void refreshSettings(queryClient);
                  }}
                >
                  Reload settings
                </Button>
              </Alert>
            ) : null}
            <FormActions>
              <FormSubmitButton loadingText="Saving…" disabled={!isDirty}>
                Save changes
              </FormSubmitButton>
              <Button
                variant="secondary"
                disabled={!isDirty || submission.submitting}
                onClick={() => {
                  form.reset({ bankName: settings.bankName });
                }}
              >
                <RotateCcw aria-hidden="true" />
                Discard changes
              </Button>
            </FormActions>
          </Form>
        ) : (
          <DescriptionList items={[{ label: 'Bank name', value: settings.bankName }]} />
        )}
      </Card>
      <Card title="Fixed values">
        <div className="flex flex-col gap-4">
          <p className="text-sm text-fg-muted">
            These values are set for the whole application and cannot be changed.
          </p>
          <Field label="Currency" hint="Israeli new shekel. All amounts use it.">
            {(attributes) => <Input {...attributes} value={settings.currency} readOnly />}
          </Field>
          <Field label="Time zone" hint="Business dates and reports use this time zone.">
            {(attributes) => <Input {...attributes} value={settings.timezone} readOnly />}
          </Field>
        </div>
      </Card>
      {settings.updatedAt ? (
        <Card title="Last update">
          <DescriptionList
            items={[
              { label: 'Updated', value: formatDateTime(settings.updatedAt) },
              {
                label: 'Updated by',
                value: settings.updatedBy
                  ? `${settings.updatedBy.firstName} ${settings.updatedBy.lastName} (${settings.updatedBy.employeeNumber})`
                  : 'Initial setup',
              },
            ]}
          />
        </Card>
      ) : null}
    </div>
  );
}
