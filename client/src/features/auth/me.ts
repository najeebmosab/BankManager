/** The `Me` and credentials shapes of API-01, 03, and 04 (10, sections 2 and 3). */
import { z } from 'zod';
import { PERMISSION_KEYS } from '@/lib/permissions';

export const meSchema = z.object({
  id: z.string().min(1),
  employeeNumber: z.string(),
  firstName: z.string(),
  lastName: z.string(),
  email: z.string(),
  phone: z.string(),
  role: z.object({ id: z.string(), name: z.string() }),
  // A key this client does not know grants nothing here; the server decides anyway.
  permissions: z
    .array(z.string())
    .transform((granted) => PERMISSION_KEYS.filter((key) => granted.includes(key))),
  lastLoginAt: z.string().nullable(),
});

/** The signed-in employee. Held in memory only, never in the query cache or storage. */
export type Me = z.output<typeof meSchema>;

export const credentialsSchema = z.object({
  accessToken: z.string().min(1),
  expiresInSeconds: z.number().int().positive(),
  user: meSchema,
});

export type Credentials = z.output<typeof credentialsSchema>;
