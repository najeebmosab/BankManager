/** Stable error codes. See docs/specifications/10_API_CONTRACTS.md, section 1.3. */
export type ErrorCode =
  | 'VALIDATION_ERROR'
  | 'MALFORMED_REQUEST'
  | 'PAYLOAD_TOO_LARGE'
  | 'ROUTE_NOT_FOUND'
  | 'DEMO_RESTRICTED'
  | 'DEMO_UNAVAILABLE'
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
  | 'EMPLOYEE_NOT_FOUND'
  | 'ROLE_NOT_FOUND'
  | 'PRIVILEGE_ESCALATION_DENIED'
  | 'SELF_OPERATION_FORBIDDEN'
  | 'LAST_ADMINISTRATOR'
  | 'INVALID_STATUS_TRANSITION'
  | 'PROTECTED_ROLE'
  | 'ROLE_IN_USE'
  | 'DUPLICATE_ROLE_NAME'
  | 'DUPLICATE_EMAIL'
  | 'CUSTOMER_NOT_FOUND'
  | 'DUPLICATE_NATIONAL_ID'
  | 'CUSTOMER_HAS_OPEN_ACCOUNTS'
  | 'CUSTOMER_NOT_ACTIVE'
  | 'ACCOUNT_NOT_FOUND'
  | 'ACCOUNT_BALANCE_NOT_ZERO'
  | 'ACCOUNT_NOT_ACTIVE'
  | 'TRANSACTION_NOT_FOUND'
  | 'INSUFFICIENT_BALANCE'
  | 'SAME_ACCOUNT_TRANSFER'
  | 'AMOUNT_EXCEEDS_LIMIT'
  | 'BALANCE_LIMIT_EXCEEDED'
  | 'AGGREGATE_OUT_OF_RANGE'
  | 'IDEMPOTENCY_KEY_REQUIRED'
  | 'IDEMPOTENCY_KEY_CONFLICT'
  | 'OPERATION_NOT_FOUND'
  | 'OPERATION_NOT_REGISTERED'
  | 'OPERATION_CANCELLED'
  | 'UNRESOLVED_OPERATION_EXISTS'
  | 'IDENTIFIER_GENERATION_FAILED'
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

export const forbidden = () => new AppError(403, 'FORBIDDEN', 'You are not allowed to do this.');
