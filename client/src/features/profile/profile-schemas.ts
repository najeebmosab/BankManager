/** PRF-02: checks before sending; the server stays the authority (API-08). */
import { z } from 'zod';
import { newPasswordSchema } from '@/features/auth/auth-form-schemas';

export const changePasswordSchema = z
  .object({ currentPassword: z.string().min(1, 'Current password is required.') })
  .and(newPasswordSchema);

export type ChangePasswordInput = z.input<typeof changePasswordSchema>;
