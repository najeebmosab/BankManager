// Plain TypeScript on purpose: this runs before the first render, and a schema library
// here would be part of the initial download of every page.

// The URL parser silently drops tabs and newlines, so "/\t/host" would mean "//host".
// A query or fragment would swallow the appended request path.
const UNSAFE_CHARACTERS = /[\s\p{Cc}\\?#]/u;

const DEFAULT_API_BASE_URL = '/api/v1';

function isApiBaseUrl(value: string): boolean {
  if (UNSAFE_CHARACTERS.test(value)) return false;
  // A same-origin path; "//host" would point at another origin.
  if (value.startsWith('/')) return !value.startsWith('//');
  if (!URL.canParse(value)) return false;
  const { protocol, username, password } = new URL(value);
  return (protocol === 'http:' || protocol === 'https:') && username === '' && password === '';
}

export interface ClientEnv {
  apiBaseUrl: string;
}

// The message names the variable and the rule, never the rejected value.
function invalid(reason: string): Error {
  return new Error(`Invalid client configuration. VITE_API_BASE_URL: ${reason}`);
}

export function parseClientEnv(source: object): ClientEnv {
  const raw: unknown = 'VITE_API_BASE_URL' in source ? source.VITE_API_BASE_URL : undefined;
  if (raw === undefined) return { apiBaseUrl: DEFAULT_API_BASE_URL };
  if (typeof raw !== 'string') throw invalid('must be a string');
  const value = raw.trim();
  if (!isApiBaseUrl(value)) throw invalid('must be a same-origin path or an http(s) URL');
  return { apiBaseUrl: value.replace(/\/+$/, '') };
}
