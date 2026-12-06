/** Strict request schemas of API-48 and API-49 (10 §12). Only `bankName` is accepted. */
import { z } from 'zod';
import { recordable } from '../auth/auth.schemas.js';
import { BANK_NAME_MAX_LENGTH, BANK_NAME_MIN_LENGTH } from './settings.model.js';

const bankName = z
  .string()
  .trim()
  .refine(
    (value) => {
      const length = Array.from(value).length;
      return length >= BANK_NAME_MIN_LENGTH && length <= BANK_NAME_MAX_LENGTH;
    },
    { abort: true },
  )
  .refine((value) => !/[\r\n]/.test(value))
  .refine(recordable)
  .meta({ minLength: BANK_NAME_MIN_LENGTH, maxLength: BANK_NAME_MAX_LENGTH });

/** API-49: `currency` and `timezone` are unknown fields and fail with 400 (BR-SET-01). */
export const updateSettingsBodySchema = z.strictObject({ bankName });

export type UpdateSettingsInput = z.infer<typeof updateSettingsBodySchema>;
