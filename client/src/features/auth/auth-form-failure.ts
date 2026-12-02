/** What a form shows when its authentication request was refused or got no answer. */
import type { SubmitFailure } from '@/components/forms/submit-failure';
import { ApiError } from '@/lib/api-error';
import { authFailureOf } from './auth-failure';

export interface FailureCopy {
  rateLimited: { title: string; message: string };
  /** No answer, or a server failure. */
  unavailable: { title: string; message: string };
  /** Any other answer: nothing is claimed about the server or the connection. */
  unexpected: { title: string; message: string };
}

/**
 * The failures every authentication form has in common. The error was already reported
 * by the session; nothing of it is shown but the request ID of an unexpected answer.
 */
export function commonFailure(error: unknown, copy: FailureCopy): SubmitFailure {
  switch (authFailureOf(error)) {
    case 'rate-limited':
      // No countdown, as designed.
      return { ...copy.rateLimited, tone: 'warning' };
    case 'unavailable':
      return { ...copy.unavailable };
    default: {
      const requestId = error instanceof ApiError ? error.requestId : undefined;
      return { ...copy.unexpected, ...(requestId === undefined ? {} : { requestId }) };
    }
  }
}
