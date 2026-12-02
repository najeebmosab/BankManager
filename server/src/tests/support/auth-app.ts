/**
 * Synthetic authentication dependencies for tests: generated secrets, the isolated
 * bcrypt cost, a mail sender that only collects, an adjustable clock, and requests that
 * look like the client's.
 */
import { parseAuthEnv } from '../../config/auth-env.js';
import type { RateLimitSettings } from '../../middlewares/rate-limit.js';
import { createAuthDependencies } from '../../modules/auth/dependencies.js';
import type { CredentialMail } from '../../modules/auth/mail.js';
import { authTestEnv } from './auth-env.js';

/** Starts at the real time, so that TTL removal cannot interfere with a database test. */
export function createClock() {
  let offset = 0;
  let fixed: number | undefined;
  return {
    now: () => new Date(fixed ?? Date.now() + offset),
    /** Stops the clock, so that a boundary can be tested to the millisecond. */
    freeze(): void {
      fixed ??= Date.now() + offset;
    },
    advance(milliseconds: number): void {
      if (fixed === undefined) offset += milliseconds;
      else fixed += milliseconds;
    },
    reset(): void {
      offset = 0;
      fixed = undefined;
    },
  };
}

export async function buildTestAuth({
  env = {},
  now,
  rateLimits,
}: {
  readonly env?: Record<string, string>;
  readonly now?: () => Date;
  readonly rateLimits?: RateLimitSettings;
} = {}) {
  const sentMail: CredentialMail[] = [];
  const auth = await createAuthDependencies(parseAuthEnv({ ...authTestEnv(), ...env }, 'test'), {
    mail: {
      send: (message) => {
        sentMail.push(message);
        return Promise.resolve();
      },
    },
    ...(now === undefined ? {} : { now }),
    ...(rateLimits === undefined ? {} : { rateLimits }),
  });
  return { auth, sentMail };
}
