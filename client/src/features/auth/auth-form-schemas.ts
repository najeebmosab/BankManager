/**
 * Checks before a request is sent. They repeat what the server decides
 * (server/src/modules/auth); the server stays the authority.
 */
import { z } from 'zod';

const EMAIL_MAX_LENGTH = 254;
const MIN_PASSWORD_CODE_POINTS = 15;
const MAX_PASSWORD_BYTES = 72;

const NOT_AN_EMAIL = 'Enter an email address, such as name@example.com.';

const email = z
  .string()
  .trim()
  .min(1, 'Email is required.')
  .max(EMAIL_MAX_LENGTH, NOT_AN_EMAIL)
  .pipe(z.email(NOT_AN_EMAIL));

/** Sign-in applies no password rule: the server alone judges the credentials. */
export const signInSchema = z.object({
  email,
  password: z.string().min(1, 'Password is required.'),
  rememberMe: z.boolean(),
});

export const forgotPasswordSchema = z.object({ email });

/** The approved hint (decision D4). It claims no check that is not made. */
export const NEW_PASSWORD_HINT =
  'At least 15 characters and at most 72 bytes: about 72 Latin characters, or about 36 Arabic or Hebrew characters. Do not build the password only from the bank name or your email address, or by repeating a short pattern. No symbols or digits are required.';

/**
 * The rules that need nothing but the password, counted after NFC and worded as the
 * server words them (D4). Context words and repetition are refused by the server.
 */
function passwordProblem(password: string): string | null {
  if (password === '') return 'New password is required.';
  const normalized = password.normalize('NFC');
  if (Array.from(normalized).length < MIN_PASSWORD_CODE_POINTS)
    return 'Use at least 15 characters.';
  if (new TextEncoder().encode(normalized).length > MAX_PASSWORD_BYTES) {
    return 'This password is too long: the limit is 72 bytes, and non-Latin characters use more than one.';
  }
  if (normalized.includes('\0')) return 'This password contains a character that is not allowed.';
  return null;
}

const newPasswordShape = z.object({
  // Never trimmed: surrounding spaces are part of a password.
  newPassword: z.string().superRefine((password, context) => {
    const problem = passwordProblem(password);
    if (problem !== null) context.addIssue({ code: 'custom', message: problem });
  }),
  confirmPassword: z.string().min(1, 'Confirm new password is required.'),
});

export const newPasswordSchema = newPasswordShape.refine(
  ({ newPassword, confirmPassword }) => confirmPassword === '' || confirmPassword === newPassword,
  {
    path: ['confirmPassword'],
    message: 'The two passwords do not match.',
    // Reported together with the other problems, not only once they are all solved.
    when: ({ value }) =>
      z.object({ newPassword: z.string(), confirmPassword: z.string() }).safeParse(value).success,
  },
);
