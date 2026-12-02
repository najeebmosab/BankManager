/** Stable error codes. See docs/specifications/10_API_CONTRACTS.md, section 1.3. */
export type ErrorCode =
  | 'VALIDATION_ERROR'
  | 'MALFORMED_REQUEST'
  | 'PAYLOAD_TOO_LARGE'
  | 'ROUTE_NOT_FOUND'
  | 'RATE_LIMITED'
  | 'INVALID_CREDENTIALS'
  | 'UNAUTHENTICATED'
  | 'TOKEN_EXPIRED'
  | 'SESSION_REVOKED'
  | 'REFRESH_REUSE_DETECTED'
  | 'REFRESH_CONFLICT_RETRY'
  | 'FORBIDDEN'
  | 'CSRF_REJECTED'
  | 'INVALID_OR_EXPIRED_TOKEN'
  | 'PASSWORD_POLICY_VIOLATION'
  | 'CURRENT_PASSWORD_INCORRECT'
  | 'CONCURRENT_MODIFICATION'
  | 'TRANSACTION_OUTCOME_UNKNOWN'
  | 'INTERNAL_ERROR'
  | 'SERVICE_UNAVAILABLE';

/** A field and a fixed message; never a submitted value (OI-24). */
export interface ErrorDetail {
  readonly field: string;
  readonly message: string;
}

/** An expected failure whose message is safe to return to the client. */
export class AppError extends Error {
  override readonly name = 'AppError';

  constructor(
    readonly status: number,
    readonly code: ErrorCode,
    message: string,
    readonly details?: readonly ErrorDetail[],
  ) {
    super(message);
  }
}

// Failures raised in more than one place, so that each has one wording.
export const unauthenticated = () =>
  new AppError(401, 'UNAUTHENTICATED', 'Authentication is required.');

export const sessionRevoked = () =>
  new AppError(401, 'SESSION_REVOKED', 'The session has ended. Sign in again.');

export const concurrentModification = () =>
  new AppError(409, 'CONCURRENT_MODIFICATION', 'The operation conflicted with concurrent changes.');
