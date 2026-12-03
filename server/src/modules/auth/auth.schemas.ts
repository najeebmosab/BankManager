/** Strict request schemas (10, section 3): unknown fields and operator objects fail. */
import { z } from 'zod';
import { EMAIL_MAX_LENGTH, PHONE_PATTERN } from '../../shared/model-support.js';
import { findAuditChangeViolations } from '../audit-logs/audit-changes.js';
import { EMPLOYEE_NAME_MAX_LENGTH } from '../employees/employee.model.js';
import { MAX_PASSWORD_INPUT_CHARACTERS } from './password-policy.js';

export const LOGIN_PASSWORD_MAX_CHARACTERS = MAX_PASSWORD_INPUT_CHARACTERS;
/** Longer than any issued token; anything else is simply not a token. */
export const CREDENTIAL_TOKEN_MAX_LENGTH = 256;

/** The stored form of a sign-in email. The sign-in limit is keyed on the same form. */
export function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}

// `meta` only documents what the transforms and refinements already enforce.
/** Also the email of a new employee (API-30). */
export const emailInput = z
  .string()
  .meta({ format: 'email', maxLength: EMAIL_MAX_LENGTH })
  .transform(normalizeEmail)
  // The length first: an oversized value reaches no pattern.
  .pipe(z.string().max(EMAIL_MAX_LENGTH).pipe(z.email()));

/** A password to verify. A new password is judged by the policy alone. */
const presentedPassword = z
  .string()
  .min(1)
  .refine((value) => Array.from(value).length <= LOGIN_PASSWORD_MAX_CHARACTERS)
  .meta({ maxLength: LOGIN_PASSWORD_MAX_CHARACTERS });

export const loginBodySchema = z.strictObject({
  email: emailInput,
  // Not shortened or normalized here; the password service refuses what bcrypt would cut.
  password: presentedPassword,
  rememberMe: z.boolean().default(false),
});

export const forgotPasswordBodySchema = z.strictObject({ email: emailInput });

export const resetPasswordBodySchema = z.strictObject({
  token: z.string().min(1).max(CREDENTIAL_TOKEN_MAX_LENGTH),
  newPassword: z.string(),
});

export const changePasswordBodySchema = z.strictObject({
  currentPassword: presentedPassword,
  newPassword: z.string(),
});

/** What the audit writer would refuse to record is refused here, as invalid input. */
export const recordable = (value: string) =>
  findAuditChangeViolations({ name: { to: value } }).length === 0;

/** A first or last name; shared with the employee schemas (Stage 05). */
export const employeeNameInput = z
  .string()
  .trim()
  // `abort`: nothing else looks at a value of the wrong length.
  .refine((value) => value !== '' && Array.from(value).length <= EMPLOYEE_NAME_MAX_LENGTH, {
    abort: true,
  })
  .refine(recordable)
  .meta({ minLength: 1, maxLength: EMPLOYEE_NAME_MAX_LENGTH });

export const phoneInput = z.string().trim().regex(PHONE_PATTERN);

/** API-05: own name and phone. Every other field, `email` included, is refused. */
export const profileBodySchema = z
  .strictObject({
    firstName: employeeNameInput.optional(),
    lastName: employeeNameInput.optional(),
    phone: phoneInput.optional(),
  })
  .refine((body) => Object.keys(body).length > 0)
  .meta({ minProperties: 1 });

export type ProfileChanges = z.output<typeof profileBodySchema>;

/** For endpoints documented with no body: nothing, or an empty object. */
export const emptyBodySchema = z.strictObject({}).optional();

export const emptyQuerySchema = z.strictObject({});
