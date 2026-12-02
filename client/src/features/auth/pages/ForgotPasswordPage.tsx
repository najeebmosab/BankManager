/** AUTH-02. The confirmation is the same for every email: it reveals no account. */
import { useState } from 'react';
import { Link } from 'react-router';
import { Form } from '@/components/forms/Form';
import { FormSubmitButton } from '@/components/forms/FormSubmitButton';
import { TextField } from '@/components/forms/TextField';
import { useFormSubmission } from '@/components/forms/use-form-submission';
import { useZodForm } from '@/components/forms/use-zod-form';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { AuthHeading, AuthLayout } from '@/layouts/AuthLayout';
import { useDocumentTitle } from '@/layouts/use-document-title';
import { commonFailure, type FailureCopy } from '../auth-form-failure';
import { forgotPasswordSchema } from '../auth-form-schemas';
import { BackToSignIn } from '../BackToSignIn';
import { useRecoveryApi } from '../session-context';

const COPY: FailureCopy = {
  rateLimited: { title: 'Too many requests', message: 'Wait a while, then try again.' },
  unavailable: {
    title: 'The request could not be completed',
    message: 'The server did not respond. Check your connection and try again.',
  },
  unexpected: {
    title: 'The request could not be completed',
    message: 'Something went wrong. Try again.',
  },
};

function RequestForm({ onSent }: { onSent: () => void }) {
  const { requestPasswordReset } = useRecoveryApi();
  const form = useZodForm(forgotPasswordSchema, { defaultValues: { email: '' } });
  const submission = useFormSubmission({
    form,
    onSubmit: async ({ email }) => {
      try {
        await requestPasswordReset(email);
        return undefined;
      } catch (error) {
        return commonFailure(error, COPY);
      }
    },
    onSuccess: onSent,
  });

  return (
    <>
      <AuthHeading
        title="Forgot your password?"
        description="Enter your work email. We will send instructions to set a new password."
      />
      <Form submission={submission} aria-label="Forgot your password?">
        <TextField
          control={form.control}
          name="email"
          label="Email"
          type="email"
          autoComplete="username"
          autoCapitalize="none"
          spellCheck={false}
        />
        <FormSubmitButton block loadingText="Sending…">
          Send instructions
        </FormSubmitButton>
      </Form>
      <BackToSignIn />
    </>
  );
}

function Sent() {
  return (
    <>
      <AuthHeading title="Check your email" takeFocus />
      {/* The message of API-06. */}
      <Alert tone="success" live>
        <p>If the account exists, instructions have been sent.</p>
      </Alert>
      <p className="text-fg-muted">
        Links expire and work only once. If nothing arrives, wait at least 5 minutes before asking
        again.
      </p>
      <Button asChild variant="primary" block>
        <Link to="/login">Back to sign in</Link>
      </Button>
    </>
  );
}

export function ForgotPasswordPage() {
  useDocumentTitle('Forgot password');
  const [sent, setSent] = useState(false);

  return (
    <AuthLayout>
      {sent ? (
        <Sent />
      ) : (
        <RequestForm
          onSent={() => {
            setSent(true);
          }}
        />
      )}
    </AuthLayout>
  );
}
