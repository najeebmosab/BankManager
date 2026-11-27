import { z } from 'zod';

// The URL parser silently drops tabs and newlines, so "/\t/host" would mean "//host".
// A query or fragment would swallow the appended request path.
const UNSAFE_CHARACTERS = /[\s\p{Cc}\\?#]/u;

function isApiBaseUrl(value: string): boolean {
  if (UNSAFE_CHARACTERS.test(value)) return false;
  // A same-origin path; "//host" would point at another origin.
  if (value.startsWith('/')) return !value.startsWith('//');
  if (!URL.canParse(value)) return false;
  const { protocol, username, password } = new URL(value);
  return (protocol === 'http:' || protocol === 'https:') && username === '' && password === '';
}

const clientEnvSchema = z.object({
  VITE_API_BASE_URL: z
    .string()
    .trim()
    .refine(isApiBaseUrl, 'must be a same-origin path or an http(s) URL')
    .transform((value) => value.replace(/\/+$/, ''))
    .default('/api/v1'),
});

export interface ClientEnv {
  apiBaseUrl: string;
}

export function parseClientEnv(source: object): ClientEnv {
  const result = clientEnvSchema.safeParse(source);
  if (!result.success) {
    const details = result.error.issues
      .map((issue) => `${issue.path.join('.')}: ${issue.message}`)
      .join('; ');
    throw new Error(`Invalid client configuration. ${details}`);
  }
  return { apiBaseUrl: result.data.VITE_API_BASE_URL };
}
