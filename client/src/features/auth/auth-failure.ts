/** What a failed authentication call means for the page that made it. */
import { ApiError } from '@/lib/api-error';

export type AuthFailure =
  /** One generic message for every credential failure (AUTH-01). */
  | 'invalid-credentials'
  /** Reset or activation: unknown, expired, or used token (AUTH-03, 04). */
  | 'invalid-link'
  /** Show `policyMessage` at the new password. */
  | 'password-policy'
  | 'rate-limited'
  /** No answer, or a server failure. The outcome of a change may be unknown. */
  | 'unavailable'
  | 'unexpected';

const BY_CODE: Readonly<Record<string, AuthFailure>> = {
  INVALID_CREDENTIALS: 'invalid-credentials',
  INVALID_OR_EXPIRED_TOKEN: 'invalid-link',
  PASSWORD_POLICY_VIOLATION: 'password-policy',
  RATE_LIMITED: 'rate-limited',
};

export function authFailureOf(error: unknown): AuthFailure {
  if (!(error instanceof ApiError)) return 'unexpected';
  const known = BY_CODE[error.code];
  if (known) return known;
  return error.status === 0 || error.status >= 500 ? 'unavailable' : 'unexpected';
}

/** The server's fixed refusal text for a new password; never the submitted value. */
export function policyMessage(error: unknown): string | undefined {
  if (!(error instanceof ApiError)) return undefined;
  return error.details?.find((detail) => detail.field === 'newPassword')?.message;
}
