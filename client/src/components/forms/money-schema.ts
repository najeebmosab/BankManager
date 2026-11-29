import { z } from 'zod';
import { parseAmount } from '@/lib/money';

/** Form schema for a typed amount: the input is the string, the output is agorot. */
export const amountSchema = z.string().transform((text, context) => {
  const parsed = parseAmount(text);
  if (parsed.ok) return parsed.minor;
  context.addIssue({ code: 'custom', message: parsed.error });
  return z.NEVER;
});
