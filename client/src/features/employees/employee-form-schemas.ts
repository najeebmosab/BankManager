/**
 * Checks before a request is sent. They repeat the server rules of API-30, 31, and 33
 * (server/src/modules/employees); the server stays the authority.
 */
import { z } from 'zod';

const NAME_MAX_LENGTH = 50;
const EMAIL_MAX_LENGTH = 254;
const PHONE_PATTERN = /^\+?[0-9]{7,15}$/;

export const PHONE_HINT = '7 to 15 digits, with an optional leading +.';
const NOT_AN_EMAIL = 'Enter an email address, such as name@example.com.';

const name = (label: string) =>
  z
    .string()
    .trim()
    .min(1, `${label} is required.`)
    .refine((value) => Array.from(value).length <= NAME_MAX_LENGTH, {
      message: `${label} can have at most ${String(NAME_MAX_LENGTH)} characters.`,
    });

const phone = z
  .string()
  .trim()
  .min(1, 'Phone is required.')
  .regex(PHONE_PATTERN, 'Use 7 to 15 digits, with an optional leading +.');

export const addEmployeeSchema = z.object({
  firstName: name('First name'),
  lastName: name('Last name'),
  email: z
    .string()
    .trim()
    .min(1, 'Email is required.')
    .max(EMAIL_MAX_LENGTH, NOT_AN_EMAIL)
    .pipe(z.email(NOT_AN_EMAIL)),
  phone,
  roleId: z.string().min(1, 'Choose a role.'),
});

export type AddEmployeeInput = z.input<typeof addEmployeeSchema>;

/** API-31: name and phone only. Email is never part of this form (OI-27). */
export const editEmployeeSchema = z.object({
  firstName: name('First name'),
  lastName: name('Last name'),
  phone,
});

export type EditEmployeeInput = z.input<typeof editEmployeeSchema>;
export type EditEmployeeValues = z.output<typeof editEmployeeSchema>;

/** A role other than the current one (EMP-D3). */
export function assignRoleSchema(currentRoleId: string) {
  return z.object({
    roleId: z
      .string()
      .min(1, 'Choose a role.')
      .refine((roleId) => roleId !== currentRoleId, {
        message: 'Choose a role other than the current one.',
      }),
  });
}

export type AssignRoleInput = z.input<ReturnType<typeof assignRoleSchema>>;

/** Only changed fields are sent (EMP-D2). */
export function changedFields(
  before: EditEmployeeValues,
  after: EditEmployeeValues,
): Partial<EditEmployeeValues> {
  const changes: Partial<EditEmployeeValues> = {};
  if (after.firstName !== before.firstName) changes.firstName = after.firstName;
  if (after.lastName !== before.lastName) changes.lastName = after.lastName;
  if (after.phone !== before.phone) changes.phone = after.phone;
  return changes;
}
