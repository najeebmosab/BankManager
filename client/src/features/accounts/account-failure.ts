/**
 * What an account dialog does when its request was refused or got no answer (10,
 * sections 1.3 and 5; 05, section 7). Messages are fixed text: nothing of the server
 * message is shown, only the code and the request ID.
 */
import type { SubmitFailure } from '@/components/forms/submit-failure';
import { ApiError, SESSION_CHANGED } from '@/lib/api-error';

export type AccountFailure =
  /** No answer, or an answer that does not tell whether the change was made. */
  | { kind: 'unknown'; requestId: string | undefined }
  /** CONCURRENT_MODIFICATION: nothing was saved. */
  | { kind: 'concurrent'; requestId: string | undefined }
  | { kind: 'invalidTransition'; requestId: string | undefined }
  /** ACCOUNT_BALANCE_NOT_ZERO (API-21). */
  | { kind: 'balanceNotZero'; requestId: string | undefined }
  /** CUSTOMER_NOT_ACTIVE (API-18): nothing was opened. */
  | { kind: 'customerNotActive'; requestId: string | undefined }
  /** CUSTOMER_NOT_FOUND (API-18): nothing was opened. */
  | { kind: 'customerNotFound'; requestId: string | undefined }
  /** A definite refusal. `retry`: sending the same request again may succeed. */
  | { kind: 'refused'; failure: SubmitFailure; retry: boolean };

interface Copy {
  title: string;
  message: string;
  tone?: 'danger' | 'warning';
  retry: boolean;
}

const REFUSALS: Readonly<Record<string, Copy>> = {
  // A definite failure: the transaction was aborted and nothing was saved.
  IDENTIFIER_GENERATION_FAILED: {
    title: 'The account was not opened',
    message: 'A unique account number could not be generated, so nothing was saved. Try again.',
    retry: true,
  },
  ACCOUNT_NOT_FOUND: {
    title: 'Account not found',
    message: 'The record no longer exists. Return to the account list.',
    retry: false,
  },
  FORBIDDEN: {
    title: 'You no longer have permission for this action',
    message:
      'Your permissions may have changed. Close this dialog; the page shows what you can do.',
    retry: false,
  },
  RATE_LIMITED: {
    title: 'Too many requests',
    message: 'Wait a moment, then try again.',
    tone: 'warning',
    retry: true,
  },
};

const OUTCOME_UNKNOWN_CODES: ReadonlySet<string> = new Set([
  'TRANSACTION_OUTCOME_UNKNOWN',
  // The session ended or changed while the request ran (R3-9): its answer was discarded.
  SESSION_CHANGED,
]);

const withRequestId = (requestId: string | undefined) =>
  requestId === undefined ? {} : { requestId };

export function accountFailureOf(error: unknown): AccountFailure {
  if (!(error instanceof ApiError)) return { kind: 'unknown', requestId: undefined };
  const { code, requestId, status } = error;

  switch (code) {
    case 'CONCURRENT_MODIFICATION':
      return { kind: 'concurrent', requestId };
    case 'INVALID_STATUS_TRANSITION':
      return { kind: 'invalidTransition', requestId };
    case 'ACCOUNT_BALANCE_NOT_ZERO':
      return { kind: 'balanceNotZero', requestId };
    case 'CUSTOMER_NOT_ACTIVE':
      return { kind: 'customerNotActive', requestId };
    case 'CUSTOMER_NOT_FOUND':
      return { kind: 'customerNotFound', requestId };
  }

  if (OUTCOME_UNKNOWN_CODES.has(code)) return { kind: 'unknown', requestId };

  const known = REFUSALS[code];
  if (known) {
    return {
      kind: 'refused',
      retry: known.retry,
      failure: {
        title: known.title,
        message: `${known.message} (${code})`,
        tone: known.tone ?? 'danger',
        ...withRequestId(requestId),
      },
    };
  }

  // No answer, a server failure, or a success answer that could not be read (for example
  // INVALID_RESPONSE on a 2xx): the change may have been made (G3-CS-1).
  if (status === 0 || status >= 500 || (status >= 200 && status < 300)) {
    return { kind: 'unknown', requestId };
  }

  return {
    kind: 'refused',
    retry: true,
    failure: {
      title: 'The request could not be completed',
      message: `The server returned an error. Check the current record before trying again. (${code})`,
      ...withRequestId(requestId),
    },
  };
}
