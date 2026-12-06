/**
 * The Settings shape of 10 §2 (BR-SET-02): `bankName`, `currency`, and `timezone` for
 * every active employee; `updatedBy` and `updatedAt` only with `settings.manage` (OI-24).
 */
import { z } from 'zod';
import { BUSINESS_TIME_ZONE } from '../../shared/business-date.js';
import { CURRENCY } from '../../shared/money.js';
import { employeeRefSchema } from '../transactions/transaction.dto.js';

export const settingsSchema = z.strictObject({
  bankName: z.string(),
  currency: z.literal(CURRENCY),
  timezone: z.literal(BUSINESS_TIME_ZONE),
  updatedBy: employeeRefSchema.nullable().optional(),
  updatedAt: z.iso.datetime().optional(),
});

export type SettingsDto = z.infer<typeof settingsSchema>;
