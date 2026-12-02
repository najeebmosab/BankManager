/**
 * AUTH-03 and AUTH-04: one route and one endpoint. The link says nothing about its
 * purpose, so activation uses the reset wording. The token stays in memory and goes
 * only into the request body; success never signs anyone in.
 */
import { useRef, useState } from 'react';
import { Link } from 'react-router';
import { SuccessMark } from '@/components/feedback/SuccessMark';
import { Form } from '@/components/forms/Form';
import { FormSubmitButton } from '@/components/forms/FormSubmitButton';
import { PasswordField } from '@/components/forms/PasswordField';
import { useFormSubmission } from '@/components/forms/use-form-submission';
import { useZodForm } from '@/components/forms/use-zod-form';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { AuthHeading, AuthLayout } from '@/layouts/AuthLayout';
import { useDocumentTitle } from '@/layouts/use-document-title';
import { commonFailure, type FailureCopy } from '../auth-form-failure';
import { NEW_PASSWORD_HINT, newPasswordSchema } from '../auth-form-schemas';
import { authFailureOf, policyMessage } from '../auth-failure';
import { BackToSignIn } from '../BackToSignIn';
import { FROM_RESET_LINK } from '../from-reset-link';
import { useResetToken } from '../reset-token';
import { useRecoveryApi } from '../session-context';

/** Longer than any issued token: the server answers such a value as invalid input. */
const TOKEN_MAX_LENGTH = 256;

/** The outcome of a change that got no usable answer is unknown, and the text says so. */
const UNCONFIRMED = 'We could not confirm the new password';

const COPY: FailureCopy = {
  rateLimited: { title: 'Too many attempts', message: 'Wait a while, then try again.' },
  unavailable: {
    title: UNCONFIRMED,
    message:
      'The server did not respond. Try again. If the link is then refused, try signing in with the new password.',
  },
  unexpected: {
    title: UNCONFIRMED,
    message:
      'Something went wrong. Try again. If the link is then refused, try signing in with the new password.',
  },
};

/** A final answer of the server about the link. */
type Outcome = 'saved' | 'invalid-link';

function NewPasswordForm({ token, onDone }: { token: string; onDone: (o: Outcome) => void }) {
  const { resetPassword } = useRecoveryApi();
  const outcome = useRef<Outcome>('saved');
  const form = useZodForm(newPasswordSchema, {
    defaultValues: { newPassword: '', confirmPassword: '' },
  });
  const submission = useFormSubmission({
    form,
    onSubmit: async ({ newPassword }) => {
      outcome.current = 'saved';
      try {
        await resetPassword(token, newPassword);
        return undefined;
      } catch (error) {
        switch (authFailureOf(error)) {
          case 'invalid-link':
            outcome.current = 'invalid-link';
            return undefined;
          case 'password-policy':
            return {
              fieldErrors: [
                {
                  field: 'newPassword',
                  message: policyMessage(error) ?? 'Choose a different password.',
                },
              ],
            };
          default:
            return commonFailure(error, COPY);
        }
      }
    },
    onSuccess: () => {
      onDone(outcome.current);
    },
  });

  return (
    <>
      <AuthHeading
        title="Set a new password"
        description="Saving ends every session of this account."
      />
      <Form submission={submission} aria-label="Set a new password">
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
        <FormSubmitButton block loadingText="Saving…">
          Save new password
        </FormSubmitButton>
      </Form>
      <BackToSignIn state={FROM_RESET_LINK} />
    </>
  );
}

/** One state for a missing, unknown, expired, or used link. */
function InvalidLink() {
  return (
    <>
      <AuthHeading title="This link cannot be used" takeFocus />
      <Alert tone="danger" live>
        <p>The link is invalid or has expired. Links work only once.</p>
      </Alert>
      <Button asChild variant="primary" block>
        <Link to="/forgot-password" state={FROM_RESET_LINK}>
          Request a new link
        </Link>
      </Button>
      <BackToSignIn state={FROM_RESET_LINK} />
    </>
  );
}

function Saved() {
  return (
    <>
      <SuccessMark />
      <AuthHeading
        title="Password saved"
        description="Sign in with your new password. You have not been signed in automatically."
        takeFocus
        className="items-center text-center"
      />
      <Button asChild variant="primary" block>
        <Link to="/login" state={FROM_RESET_LINK}>
          Go to sign in
        </Link>
      </Button>
    </>
  );
}

export function ResetPasswordPage() {
  useDocumentTitle('Reset password');
  const token = useResetToken();
  const [outcome, setOutcome] = useState<Outcome | null>(null);

  const content = () => {
    // The form, and with it the typed password, is dropped once there is an answer.
    if (outcome === 'saved') return <Saved />;
    if (outcome === 'invalid-link' || token === null || token.length > TOKEN_MAX_LENGTH) {
      return <InvalidLink />;
    }
    return <NewPasswordForm token={token} onDone={setOutcome} />;
  };

  return <AuthLayout>{content()}</AuthLayout>;
}
