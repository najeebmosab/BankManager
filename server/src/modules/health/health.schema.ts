import { z } from 'zod';

export const healthResponseSchema = z.strictObject({
  success: z.literal(true),
  data: z.strictObject({ status: z.literal('ok') }),
});

export type HealthStatus = z.infer<typeof healthResponseSchema>['data'];
