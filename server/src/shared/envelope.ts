import type { Response } from 'express';
import { z } from 'zod';

export const errorResponseSchema = z.strictObject({
  success: z.literal(false),
  error: z.strictObject({
    code: z.string(),
    message: z.string(),
    requestId: z.string(),
  }),
});

export type ErrorResponse = z.infer<typeof errorResponseSchema>;

export function sendSuccess(res: Response, data: object, status = 200): void {
  res.status(status).json({ success: true, data });
}
