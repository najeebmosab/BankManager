/**
 * The only place in the client that may write to the console.
 *
 * A thrown value can carry passwords, tokens, request payloads, personal or banking
 * data, and server responses in any of its properties, so none of it is passed on. A
 * report is a new object built from allowlisted values only. Messages, causes, and
 * stack traces are never read: a stack starts with the message and its frames can
 * contain page URLs. To debug, pause on exceptions in the browser developer tools.
 */
import { ApiError, SESSION_CHANGED } from '@/lib/api-error';

/** Where the error was caught. Always a literal from our own code. */
export type ErrorSource =
  | 'form-submission'
  | 'confirm-dialog'
  | 'query'
  | 'mutation'
  | 'session'
  | 'route'
  | 'react-uncaught'
  | 'react-caught'
  | 'react-recoverable'
  | 'window-error'
  | 'unhandled-rejection';

interface ErrorReport {
  source: ErrorSource;
  /** `error` for an `Error` instance, otherwise the type of the thrown value. */
  kind: string;
  name?: string;
  status?: number;
  code?: string;
  requestId?: string;
}

export const REPORT_LABEL = '[BankManager] Error report';

// Exact lists, not patterns: a pattern loose enough for a name or a code would also
// accept a person's name or an account number.
const KNOWN_NAMES: ReadonlySet<string> = new Set([
  'AbortError',
  'AggregateError',
  'ApiError',
  'DataCloneError',
  'Error',
  'EvalError',
  'InvalidStateError',
  'NetworkError',
  'NotAllowedError',
  'NotFoundError',
  'QuotaExceededError',
  'RangeError',
  'ReferenceError',
  'SecurityError',
  'SyntaxError',
  'TimeoutError',
  'TypeError',
  'URIError',
  'ZodError',
]);

/**
 * docs/specifications/10_API_CONTRACTS.md, and the two codes of the API client. A code
 * that is not listed here is left out of the report.
 */
const KNOWN_CODES: ReadonlySet<string> = new Set([
  'ACCOUNT_BALANCE_NOT_ZERO',
  'ACCOUNT_NOT_ACTIVE',
  'ACCOUNT_NOT_FOUND',
  'AGGREGATE_OUT_OF_RANGE',
  'AMOUNT_EXCEEDS_LIMIT',
  'BALANCE_LIMIT_EXCEEDED',
  'CONCURRENT_MODIFICATION',
  'CSRF_REJECTED',
  'CURRENT_PASSWORD_INCORRECT',
  'CUSTOMER_HAS_OPEN_ACCOUNTS',
  'CUSTOMER_NOT_ACTIVE',
  'CUSTOMER_NOT_FOUND',
  'DUPLICATE_EMAIL',
  'DUPLICATE_NATIONAL_ID',
  'DUPLICATE_ROLE_NAME',
  'EMPLOYEE_NOT_FOUND',
  'FORBIDDEN',
  'IDEMPOTENCY_KEY_CONFLICT',
  'IDEMPOTENCY_KEY_REQUIRED',
  'IDENTIFIER_GENERATION_FAILED',
  'INSUFFICIENT_BALANCE',
  'INTERNAL_ERROR',
  'INVALID_CREDENTIALS',
  'INVALID_OR_EXPIRED_TOKEN',
  'INVALID_RESPONSE',
  'INVALID_STATUS_TRANSITION',
  'LAST_ADMINISTRATOR',
  'MALFORMED_REQUEST',
  'NETWORK_ERROR',
  'PASSWORD_POLICY_VIOLATION',
  'PAYLOAD_TOO_LARGE',
  'PRIVILEGE_ESCALATION_DENIED',
  'PROTECTED_ROLE',
  'RATE_LIMITED',
  'REFRESH_CONFLICT_RETRY',
  'REFRESH_REUSE_DETECTED',
  'ROLE_IN_USE',
  'ROLE_NOT_FOUND',
  'ROUTE_NOT_FOUND',
  'SAME_ACCOUNT_TRANSFER',
  'SELF_OPERATION_FORBIDDEN',
  'SERVICE_UNAVAILABLE',
  'SESSION_REVOKED',
  'TOKEN_EXPIRED',
  'TRANSACTION_NOT_FOUND',
  'TRANSACTION_OUTCOME_UNKNOWN',
  'UNAUTHENTICATED',
  'VALIDATION_ERROR',
]);

/** The server's format: `req_` and a version 4 UUID (server/src/middlewares/request-id.ts). */
const REQUEST_ID = /^req_[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;

/** Reading a thrown value can itself throw (a getter or a Proxy). */
function attempt<T>(read: () => T): T | undefined {
  try {
    return read();
  } catch {
    return undefined;
  }
}

function kindOf(thrown: unknown): string {
  if (thrown === null) return 'null';
  return attempt(() => thrown instanceof Error) ? 'error' : typeof thrown;
}

function listed(value: unknown, list: ReadonlySet<string>): string | undefined {
  return typeof value === 'string' && list.has(value) ? value : undefined;
}

function buildReport(source: ErrorSource, thrown: unknown): ErrorReport {
  const report: ErrorReport = { source, kind: kindOf(thrown) };
  if (typeof thrown !== 'object' || thrown === null) return report;

  const name = listed(
    attempt((): unknown => ('name' in thrown ? thrown.name : undefined)),
    KNOWN_NAMES,
  );
  if (name !== undefined) report.name = name;

  // Status, code, and request ID are taken from our own API errors only.
  const api = attempt(() => (thrown instanceof ApiError ? thrown : undefined));
  if (!api) return report;

  // Each property is read once, so the checked value is the reported value.
  const status: unknown = attempt(() => api.status);
  if (typeof status === 'number' && Number.isInteger(status)) {
    if (status === 0 || (status >= 100 && status <= 599)) report.status = status;
  }
  const code = listed(
    attempt(() => api.code),
    KNOWN_CODES,
  );
  if (code !== undefined) report.code = code;
  const requestId: unknown = attempt(() => api.requestId);
  if (typeof requestId === 'string' && REQUEST_ID.test(requestId)) report.requestId = requestId;

  return report;
}

/**
 * Refusals that mean the client itself is wrong (S4-7), and a response without the API
 * envelope, which is a contract or configuration fault.
 */
const CLIENT_DEFECT_CODES: ReadonlySet<string> = new Set([
  'CSRF_REJECTED',
  'INVALID_RESPONSE',
  'MALFORMED_REQUEST',
  'ROUTE_NOT_FOUND',
]);

/**
 * Whether a failed request is worth a report. Any other refusal (4xx) is an expected
 * answer that the caller handles, and so is a result discarded with its session.
 */
export function isUnexpectedFailure(error: unknown): boolean {
  if (!(error instanceof ApiError)) return true;
  if (error.code === SESSION_CHANGED) return false;
  if (CLIENT_DEFECT_CODES.has(error.code)) return true;
  return !(error.status >= 400 && error.status < 500);
}

/** Writes a safe report of an unexpected error. Never throws. */
export function reportUnexpectedError(source: ErrorSource, thrown: unknown): void {
  try {
    console.error(REPORT_LABEL, buildReport(source, thrown));
  } catch {
    // Reporting must never cause a second failure.
  }
}

/** For `createRoot`: each one replaces React's default, which prints the thrown value. */
export const rootErrorHandlers = {
  onUncaughtError: (error: unknown): void => {
    reportUnexpectedError('react-uncaught', error);
  },
  onCaughtError: (error: unknown): void => {
    reportUnexpectedError('react-caught', error);
  },
  onRecoverableError: (error: unknown): void => {
    reportUnexpectedError('react-recoverable', error);
  },
};

/** For `RouterProvider`: replaces React Router's default, which prints the thrown value. */
export function reportRouteError(error: unknown): void {
  reportUnexpectedError('route', error);
}

/**
 * Reports errors nothing else caught, and cancels the event, which asks the browser
 * not to print the thrown value itself. Returns the function that removes it.
 */
export function installGlobalErrorReporting(target: Window): () => void {
  const onError = (event: ErrorEvent) => {
    event.preventDefault();
    reportUnexpectedError(
      'window-error',
      attempt((): unknown => event.error),
    );
  };
  const onRejection = (event: PromiseRejectionEvent) => {
    event.preventDefault();
    reportUnexpectedError(
      'unhandled-rejection',
      attempt((): unknown => event.reason),
    );
  };
  target.addEventListener('error', onError);
  target.addEventListener('unhandledrejection', onRejection);
  return () => {
    target.removeEventListener('error', onError);
    target.removeEventListener('unhandledrejection', onRejection);
  };
}
