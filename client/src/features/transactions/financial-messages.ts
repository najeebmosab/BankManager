/**
 * Fixed wording for the answers of the financial requests (design delta §2). Messages
 * carry no balance, figure, or ownership detail. An answer without a result never says
 * that the operation failed or that no money moved, except where the server proved it
 * (a refusal at registration, a stored rejection, or a confirmed cancellation).
 */
import { type ApiError, SESSION_CHANGED } from '@/lib/api-error';

/** Shown beside an unknown or refused answer; it never says that the request failed. */
export interface Notice {
  tone: 'warning' | 'danger';
  title: string;
  text: string;
  requestId?: string | undefined;
}

const NOT_SENT = 'Nothing was registered, so no money moved.';

/** A registration refused before anything was stored: back to Details with this message. */
export function registrationRefusal(error: ApiError): {
  notice: Notice;
  field?: { name: 'amount' | 'destination'; message: string };
} {
  const requestId = error.requestId;
  switch (error.code) {
    case 'AMOUNT_EXCEEDS_LIMIT':
      return {
        notice: {
          tone: 'danger',
          title: 'Amount above the limit',
          text: `A single operation can be at most ₪1,000,000.00. ${NOT_SENT}`,
          requestId,
        },
        field: { name: 'amount', message: 'The maximum amount is ₪1,000,000.00.' },
      };
    case 'SAME_ACCOUNT_TRANSFER':
      return {
        notice: {
          tone: 'danger',
          title: 'Choose two different accounts',
          text: `The source and destination are the same account. ${NOT_SENT}`,
          requestId,
        },
        field: { name: 'destination', message: 'Choose a different account from the source.' },
      };
    case 'RATE_LIMITED':
      return {
        notice: {
          tone: 'danger',
          title: 'Too many requests',
          text: `Wait a few minutes before trying again. ${NOT_SENT}`,
          requestId,
        },
      };
    case 'IDEMPOTENCY_KEY_CONFLICT':
      return {
        notice: {
          tone: 'danger',
          title: 'This request does not match the original',
          text: `The server holds a different operation under this request. ${NOT_SENT} Review the values and confirm again.`,
          requestId,
        },
      };
    case 'VALIDATION_ERROR':
      return {
        notice: {
          tone: 'danger',
          title: 'The request is not valid',
          text: `Check every value, then review it again. ${NOT_SENT}`,
          requestId,
        },
      };
    default:
      if (error.status === 403) {
        return {
          notice: {
            tone: 'danger',
            title: 'Your role does not allow this operation',
            text: NOT_SENT,
            requestId,
          },
        };
      }
      return {
        notice: {
          tone: 'danger',
          title: 'The request was refused',
          text: `The server refused it (${error.code}). ${NOT_SENT}`,
          requestId,
        },
      };
  }
}

/**
 * A retry, or an execution, answered without a result: the operation stays unresolved.
 * Amber, never "failed" (financial flows rule 6). `retry`: this answer came to a retry,
 * not to the first attempt. `registration`: whether the server registered the request is
 * itself unknown, so nothing is said to be kept on the server (G2-03).
 */
export function refusalNotice(
  error: ApiError | undefined,
  noun: string,
  { retry = true, registration = false }: { retry?: boolean; registration?: boolean } = {},
): Notice {
  const requestId = error?.requestId;
  const still = registration
    ? `Whether the server registered the ${noun} is still not known; it was not performed.`
    : `The ${noun} is still unresolved and kept on the server.`;
  const unanswered = retry
    ? 'The retry was not answered with a result'
    : 'The request was not answered with a result';
  const attempt = retry ? 'the retry' : 'the request';
  if (error === undefined || error.code === SESSION_CHANGED || error.status === 0) {
    return {
      tone: 'warning',
      title: 'Still no confirmation',
      text: `No answer arrived. ${still}`,
      requestId,
    };
  }
  if (error.status === 401) {
    return {
      tone: 'warning',
      title: 'Your session ended',
      text: registration
        ? 'Whether the request was registered is not known; after you sign in, check “Resolve it”.'
        : 'The operation is kept on the server; after you sign in, resolve it from “Resolve it”.',
      requestId,
    };
  }
  if (error.status === 403) {
    return {
      tone: 'warning',
      title: 'Your role no longer allows this operation',
      text: `It cannot be retried. ${still} You can cancel it.`,
      requestId,
    };
  }
  switch (error.code) {
    case 'RATE_LIMITED':
      return {
        tone: 'warning',
        title: unanswered,
        text: `The server refused ${attempt} (too many requests). ${still} Wait, then retry.`,
        requestId,
      };
    case 'CONCURRENT_MODIFICATION':
      return {
        tone: 'warning',
        title: unanswered,
        text: `The server replied “the account changed while processing”. This does not tell whether it was performed. ${still}`,
        requestId,
      };
    default:
      return {
        tone: 'warning',
        title: unanswered,
        text: `The server answered ${error.code}. This does not tell whether it was performed. ${still}`,
        requestId,
      };
  }
}
