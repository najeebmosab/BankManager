import { FormDialog } from '@/components/dialogs/FormDialog';
import type { SubmitFailure } from '@/components/forms/submit-failure';
import { PasswordField } from '@/components/forms/PasswordField';
import { Alert } from '@/components/ui/alert';
import { NEW_PASSWORD_HINT } from '@/features/auth/auth-form-schemas';
import { authFailureOf, policyMessage } from '@/features/auth/auth-failure';
import { ApiError } from '@/lib/api-error';
import { useChangePassword } from './profile-api';
import { type ChangePasswordInput, changePasswordSchema } from './profile-schemas';

const UNCONFIRMED: SubmitFailure = {
  title: 'We could not confirm whether the password changed',
  message: 'Do not repeat it yet. Sign in again: the new password works only if it was saved.',
  tone: 'warning',
};

/** PRF-02: consequence first, then the fields. Success signs the employee out. */
export function ChangePasswordDialog({ onOpenChange }: { onOpenChange: (open: boolean) => void }) {
  const change = useChangePassword();

  return (
    <FormDialog<ChangePasswordInput, ChangePasswordInput>
      open
      onOpenChange={onOpenChange}
      title="Change password"
      size="sm"
      schema={changePasswordSchema}
      defaultValues={{ currentPassword: '', newPassword: '', confirmPassword: '' }}
      submitLabel="Change password"
      progressText="Changing…"
      dismissOnOutsideClick={false}
      onSubmit={async ({ currentPassword, newPassword }) => {
        try {
          await change.mutateAsync({ currentPassword, newPassword });
          return undefined;
        } catch (error) {
          if (error instanceof ApiError && error.code === 'CURRENT_PASSWORD_INCORRECT') {
            return {
              fieldErrors: [
                { field: 'currentPassword', message: 'The current password is not correct.' },
              ],
              focusField: 'currentPassword',
            };
          }
          if (error instanceof ApiError && error.code === 'DEMO_RESTRICTED') {
            return {
              title: 'Not available in the public demo',
              message: 'Passwords cannot be changed in this demo.',
              tone: 'warning',
            };
          }
          switch (authFailureOf(error)) {
            case 'password-policy':
              return {
                fieldErrors: [
                  {
                    field: 'newPassword',
                    message: policyMessage(error) ?? 'Choose a different password.',
                  },
                ],
              };
            case 'rate-limited':
              return {
                title: 'Too many attempts',
                message: 'Wait a while, then try again.',
                tone: 'warning',
              };
            default: {
              const requestId = error instanceof ApiError ? error.requestId : undefined;
              return { ...UNCONFIRMED, ...(requestId === undefined ? {} : { requestId }) };
            }
          }
        }
      }}
    >
      {(form) => (
        <>
          <Alert tone="warning" title="You will be signed out everywhere">
            Changing your password ends every session of this account, including this one.
          </Alert>
          <PasswordField
            control={form.control}
            name="currentPassword"
            label="Current password"
            autoComplete="current-password"
          />
          <PasswordField
            control={form.control}
            name="newPassword"
            label="New password"
            autoComplete="new-password"
            hint={NEW_PASSWORD_HINT}
          />
          <PasswordField
            control={form.control}
            name="confirmPassword"
            label="Confirm new password"
            autoComplete="new-password"
          />
        </>
      )}
    </FormDialog>
  );
}
