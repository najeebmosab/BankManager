/** The Settings shape of 10 §2 (API-48, API-49). Update metadata needs `settings.manage`. */
import { z } from 'zod';

export const BANK_NAME_MIN_LENGTH = 2;
export const BANK_NAME_MAX_LENGTH = 100;

export const settingsSchema = z.object({
  bankName: z.string(),
  currency: z.string(),
  timezone: z.string(),
  updatedBy: z
    .object({
      id: z.string(),
      employeeNumber: z.string(),
      firstName: z.string(),
      lastName: z.string(),
    })
    .nullable()
    .optional(),
  updatedAt: z.string().optional(),
});

export type Settings = z.output<typeof settingsSchema>;

/** SET-01: required, 2 to 100 characters, one line; trimmed as the server does. */
export const bankNameFormSchema = z.object({
  bankName: z
    .string()
    .trim()
    .refine((value) => Array.from(value).length >= BANK_NAME_MIN_LENGTH, {
      message: `Enter at least ${String(BANK_NAME_MIN_LENGTH)} characters.`,
      abort: true,
    })
    .refine((value) => Array.from(value).length <= BANK_NAME_MAX_LENGTH, {
      message: `Use at most ${String(BANK_NAME_MAX_LENGTH)} characters.`,
      abort: true,
    })
    .refine((value) => !/[\r\n]/.test(value), { message: 'Use a single line.' }),
});

export type BankNameInput = z.input<typeof bankNameFormSchema>;
