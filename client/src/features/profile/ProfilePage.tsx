import { KeyRound } from 'lucide-react';
import { useContext, useState } from 'react';
import { DescriptionList } from '@/components/data-display/DescriptionList';
import { Form } from '@/components/forms/Form';
import { FormActions } from '@/components/forms/FormActions';
import { FormGrid } from '@/components/forms/FormGrid';
import { FormSubmitButton } from '@/components/forms/FormSubmitButton';
import { TextField } from '@/components/forms/TextField';
import { UnsavedChangesGuard } from '@/components/forms/UnsavedChangesGuard';
import { useFormSubmission } from '@/components/forms/use-form-submission';
import { useZodForm } from '@/components/forms/use-zod-form';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { SignedInContext } from '@/features/auth/session-context';
import { PlaceholderPage } from '@/features/system/PlaceholderPage';
import type { Me } from '@/features/auth/me';
import { adminFailureOf } from '@/features/employees/admin/admin-failure';
import {
  changedFields,
  type EditEmployeeInput,
  editEmployeeSchema,
  PHONE_HINT,
} from '@/features/employees/employee-form-schemas';
import { useToast } from '@/hooks/use-toast';
import { PageHeader } from '@/layouts/PageHeader';
import { formatDateTime } from '@/lib/dates';
import { ChangePasswordDialog } from './ChangePasswordDialog';
import { useUpdateProfile } from './profile-api';

/** PRF-01 at /profile: name and phone are editable; the account facts are not. */
export function ProfilePage() {
  // The development preview has no session: it shows no profile.
  const signedIn = useContext(SignedInContext);
  if (!signedIn) {
    return (
      <PlaceholderPage
        title="My profile"
        description="The development preview has no signed-in employee."
      />
    );
  }
  return <ProfileView user={signedIn.user} />;
}

function ProfileView({ user }: { user: Me }) {
  const update = useUpdateProfile();
  const { toast } = useToast();
  const [changingPassword, setChangingPassword] = useState(false);
  const before = { firstName: user.firstName, lastName: user.lastName, phone: user.phone };
  const form = useZodForm(editEmployeeSchema, { defaultValues: before });
  const { isDirty } = form.formState;
  const submission = useFormSubmission({
    form,
    onSubmit: async (values) => {
      const body = changedFields(before, values);
      if (Object.keys(body).length === 0) {
        return { message: 'Nothing has changed. Change a field first.', tone: 'warning' };
      }
      try {
        await update.mutateAsync(body);
        return undefined;
      } catch (error) {
        return adminFailureOf(error).failure;
      }
    },
    onSuccess: (values) => {
      // The saved values are the new clean state.
      form.reset(values);
      toast({ message: 'Profile saved' });
    },
  });

  return (
    <>
      <PageHeader
        title="My profile"
        subtitle="Your name and phone. Other details are managed by an administrator."
      />
      <UnsavedChangesGuard when={isDirty} busy={submission.submitting} />
      <div className="mx-auto flex w-full max-w-2xl flex-col gap-6">
        <Card title="Personal information">
          <Form submission={submission}>
            <FormGrid>
              <TextField<EditEmployeeInput>
                name="firstName"
                label="First name"
                maxLength={50}
                autoComplete="given-name"
              />
              <TextField<EditEmployeeInput>
                name="lastName"
                label="Last name"
                maxLength={50}
                autoComplete="family-name"
              />
              <TextField<EditEmployeeInput>
                name="phone"
                label="Phone"
                type="tel"
                hint={PHONE_HINT}
                autoComplete="tel"
              />
            </FormGrid>
            <FormActions>
              <FormSubmitButton loadingText="Saving…" disabled={!isDirty}>
                Save changes
              </FormSubmitButton>
            </FormActions>
          </Form>
        </Card>
        <Card title="Account">
          <DescriptionList
            items={[
              { label: 'Email', value: user.email },
              { label: 'Employee number', value: user.employeeNumber },
              { label: 'Role', value: user.role.name },
              { label: 'Last sign-in', value: formatDateTime(user.lastLoginAt) },
            ]}
          />
        </Card>
        <Card title="Password">
          <p className="mb-4 text-sm text-fg-muted">
            Changing your password signs you out on every device.
          </p>
          <Button
            variant="secondary"
            onClick={() => {
              setChangingPassword(true);
            }}
          >
            <KeyRound aria-hidden="true" />
            Change password
          </Button>
        </Card>
      </div>
      {changingPassword ? (
        <ChangePasswordDialog
          onOpenChange={(open) => {
            if (!open) setChangingPassword(false);
          }}
        />
      ) : null}
    </>
  );
}
