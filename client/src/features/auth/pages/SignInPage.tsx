/**
 * AUTH-01 (sign in) and AUTH-05 (session expired). A successful sign-in leaves the
 * page through `PublicOnlyRoute`, so nothing here navigates.
 */
import { useId, useState } from 'react';
import { CheckboxField } from '@/components/forms/CheckboxField';
import { Form } from '@/components/forms/Form';
import { FormSubmitButton } from '@/components/forms/FormSubmitButton';
import { PasswordField } from '@/components/forms/PasswordField';
import type { SubmitFailure } from '@/components/forms/submit-failure';
import { TextField } from '@/components/forms/TextField';
import { useFormSubmission } from '@/components/forms/use-form-submission';
import { useZodForm } from '@/components/forms/use-zod-form';
import { Alert } from '@/components/ui/alert';
import { TextLink } from '@/components/ui/link';
import { AuthHeading, AuthLayout } from '@/layouts/AuthLayout';
import { useDocumentTitle } from '@/layouts/use-document-title';
import { ApiError } from '@/lib/api-error';
import { commonFailure, type FailureCopy } from '../auth-form-failure';
import { signInSchema } from '../auth-form-schemas';
import { authFailureOf } from '../auth-failure';
import { useSession } from '../session-context';
import { type SignInContextValue, useSignInContext } from '../use-sign-in-context';
import { DemoSignIn } from './DemoSignIn';
import { isDemoBuild } from './demo-mode';

const COPY: FailureCopy = {
  rateLimited: {
    title: 'Too many attempts',
    message: 'Sign-in is temporarily limited. Wait a while, then try again.',
  },
  unavailable: {
    title: 'Sign-in could not be completed',
    message: 'The server did not respond. Check your connection and try again.',
  },
  unexpected: {
    title: 'Sign-in could not be completed',
    message: 'Something went wrong. Try again.',
  },
};

/** A password the server will not even look at (too long) is a credential failure too. */
const isUnusablePassword = (error: unknown) =>
  error instanceof ApiError &&
  error.code === 'VALIDATION_ERROR' &&
  error.details?.some((detail) => detail.field === 'password') === true;

/** One generic message for every credential failure. */
function signInFailure(error: unknown): SubmitFailure {
  if (authFailureOf(error) === 'invalid-credentials' || isUnusablePassword(error)) {
    return {
      title: 'Sign-in failed',
      message: 'The email or password is not correct, or this account cannot sign in.',
    };
  }
  return commonFailure(error, COPY);
}

/** Why the visitor is here. The same text for expiry, revocation, and reuse. */
function Notice({ id, notice, returnPageTitle }: SignInContextValue & { id: string }) {
  switch (notice) {
    case 'signed-out':
      return <Alert id={id} tone="success" title="You are signed out" live />;
    case 'password-changed':
      return (
        <Alert id={id} tone="success" title="Your password was changed" live>
          <p>Sign in with your new password. You were signed out on every device.</p>
        </Alert>
      );
    case 'session-expired':
      return (
        <Alert id={id} tone="info" title="Your session ended" live>
          <p>
            {returnPageTitle === null
              ? 'Sign in again to continue.'
              : `Sign in again to return to ${returnPageTitle}.`}
          </p>
        </Alert>
      );
    case 'none':
      return null;
  }
}

function PasswordSignIn() {
  useDocumentTitle('Sign in');
  const { signIn } = useSession();
  const context = useSignInContext();
  const form = useZodForm(signInSchema, {
    defaultValues: { email: '', password: '', rememberMe: false },
  });
  // After a first refusal the reason for the visit is no longer news.
  const [refused, setRefused] = useState(false);
  const submission = useFormSubmission({
    form,
    onSubmit: async (input) => {
      try {
        await signIn(input);
        return undefined;
      } catch (error) {
        // After any failure the email is kept and the password is typed again.
        form.resetField('password');
        setRefused(true);
        return { ...signInFailure(error), focusField: 'password' };
      }
    },
  });

  // A failure takes the place of the notice: one status message at a time.
  const showsNotice = !submission.failure && !refused && context.notice !== 'none';
  const noticeId = useId();

  return (
    <AuthLayout>
      {/* A live region that appears already filled may stay silent, so the heading,
          which takes focus on arrival, also carries the notice. */}
      <AuthHeading
        title="Sign in"
        description="Use your employee account."
        describedBy={showsNotice ? noticeId : undefined}
      />
      {showsNotice ? <Notice id={noticeId} {...context} /> : null}
      <Form submission={submission} aria-label="Sign in">
        <TextField
          control={form.control}
          name="email"
          label="Email"
          type="email"
          autoComplete="username"
          autoCapitalize="none"
          spellCheck={false}
        />
        <PasswordField
          control={form.control}
          name="password"
          label="Password"
          autoComplete="current-password"
        />
        <CheckboxField
          control={form.control}
          name="rememberMe"
          label="Remember Me"
          hint="Keeps you signed in for up to 7 days. Without it, the session ends when the browser session ends, after 24 hours at most."
        />
        <FormSubmitButton block loadingText="Signing in…">
          Sign in
        </FormSubmitButton>
      </Form>
      <div className="text-center">
        <TextLink to="/forgot-password">Forgot your password?</TextLink>
      </div>
    </AuthLayout>
  );
}

/** The hosted portfolio demo replaces the password form with a role chooser. */
export function SignInPage() {
  return isDemoBuild() ? <DemoSignIn /> : <PasswordSignIn />;
}
