/** The refresh cookie (11, section 5 and S4-12), as `Set-Cookie` header values. */
import { parseCookie, type SetCookie, stringifySetCookie } from 'cookie';
import type { AppConfig } from '../../config/env.js';

export const REFRESH_COOKIE_PATH = '/api/v1/auth';

const NAME = 'bm_refresh';

export interface RefreshCookie {
  readonly name: string;
  /** The unverified value from a `Cookie` header. Verify it before any use. */
  read(cookieHeader: string | undefined): string | undefined;
  /**
   * With Remember Me the cookie lasts for the remaining absolute session lifetime;
   * otherwise it is a browser-session cookie.
   */
  serialize(
    token: string,
    options: { readonly rememberMe: boolean; readonly expiresAt: Date; readonly now: Date },
  ): string;
  /** Clears the cookie, with identical attributes. */
  clear(): string;
}

export function createRefreshCookie({
  nodeEnv,
  secureCookies,
}: {
  readonly nodeEnv: AppConfig['nodeEnv'];
  readonly secureCookies: boolean;
}): RefreshCookie {
  const isProduction = nodeEnv === 'production';
  // A browser rejects a `__Secure-` cookie without `Secure`.
  if (isProduction && !secureCookies) {
    throw new Error('The refresh cookie must be secure in production.');
  }
  const name = isProduction ? `__Secure-${NAME}` : NAME;
  const header = (value: string, lifetime: Pick<SetCookie, 'maxAge'>) =>
    stringifySetCookie({
      name,
      value,
      ...lifetime,
      path: REFRESH_COOKIE_PATH,
      httpOnly: true,
      secure: secureCookies,
      sameSite: 'strict',
    });

  return {
    name,
    read: (cookieHeader) =>
      cookieHeader === undefined ? undefined : parseCookie(cookieHeader)[name],
    serialize(token, { rememberMe, expiresAt, now }) {
      if (!rememberMe) return header(token, {});
      const remaining = Math.floor((expiresAt.getTime() - now.getTime()) / 1000);
      return header(token, { maxAge: Math.max(0, remaining) });
    },
    clear: () => header('', { maxAge: 0 }),
  };
}
