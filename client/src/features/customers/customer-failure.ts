/**
 * What a customer dialog does when its request was refused or got no answer (10,
 * sections 1.3 and 4; 05, section 7). Messages are fixed text: nothing of the server
 * message and nothing submitted is shown, only the code and the request ID.
 */
import type { SubmitFailure } from '@/components/forms/submit-failure';
import { ApiError, SESSION_CHANGED } from '@/lib/api-error';

export type CustomerFailure =
  /** Belongs to form fields; every other value is kept. */
  | { kind: 'fields'; failure: SubmitFailure }
  /** No answer, or an answer that does not tell whether the change was made. */
  | { kind: 'unknown'; requestId: string | undefined }
  /** CONCURRENT_MODIFICATION: nothing was saved. */
  | { kind: 'concurrent'; requestId: string | undefined }
  | { kind: 'invalidTransition'; requestId: string | undefined }
  | { kind: 'openAccounts'; requestId: string | undefined }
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
    title: 'The customer was not added',
    message: 'A unique customer number could not be generated, so nothing was saved. Try again.',
    retry: true,
  },
  CUSTOMER_NOT_FOUND: {
    title: 'Customer not found',
    message: 'The record no longer exists. Return to the customer list.',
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

/** The form field a validation detail names: `address.0` belongs to `address`. */
const fieldOf = (detail: string) => detail.split('.')[0] ?? detail;

export function customerFailureOf(error: unknown): CustomerFailure {
  if (!(error instanceof ApiError)) return { kind: 'unknown', requestId: undefined };
  const { code, requestId, status } = error;

  switch (code) {
    case 'DUPLICATE_NATIONAL_ID':
      return {
        kind: 'fields',
        failure: {
          fieldErrors: [
            { field: 'nationalId', message: 'Another customer already uses this national ID.' },
          ],
          ...withRequestId(requestId),
        },
      };
    case 'VALIDATION_ERROR':
      return {
        kind: 'fields',
        failure: {
          title: 'Some values were not accepted',
          message: `Check the highlighted fields. (${code})`,
          fieldErrors: (error.details ?? []).map((detail) => ({
            field: fieldOf(detail.field),
            message: detail.message,
          })),
          ...withRequestId(requestId),
        },
      };
    case 'CONCURRENT_MODIFICATION':
      return { kind: 'concurrent', requestId };
    case 'INVALID_STATUS_TRANSITION':
      return { kind: 'invalidTransition', requestId };
    case 'CUSTOMER_HAS_OPEN_ACCOUNTS':
      return { kind: 'openAccounts', requestId };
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
