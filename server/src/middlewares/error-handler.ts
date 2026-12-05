import type { ErrorRequestHandler, RequestHandler } from 'express';
import { isDatabaseUnavailable } from '../shared/database-errors.js';
import type { ErrorResponse } from '../shared/envelope.js';
import { AppError, concurrentModification } from '../shared/errors.js';
import type { Logger } from '../shared/logger.js';
import { MoneyError } from '../shared/money.js';
import { TransactionError } from '../shared/transaction-runner.js';

export const routeNotFound: RequestHandler = () => {
  throw new AppError(404, 'ROUTE_NOT_FOUND', 'The requested resource does not exist.');
};

/**
 * The 4xx status of an error raised by Express or its body parser. Those mark
 * themselves with `expose`, or are a `URIError` from path decoding. Any other
 * object carrying a status is treated as an unexpected failure.
 */
function frameworkErrorStatus(error: unknown): number | undefined {
  if (typeof error !== 'object' || error === null || !('status' in error)) return undefined;
  const isFrameworkError =
    error instanceof URIError || ('expose' in error && error.expose === true);
  const { status } = error;
  return isFrameworkError && typeof status === 'number' && status >= 400 && status < 500
    ? status
    : undefined;
}

const serviceUnavailable = () =>
  new AppError(503, 'SERVICE_UNAVAILABLE', 'The service is temporarily unavailable.');

/** Converts a thrown value to a safe, expected failure, or `undefined` if unexpected. */
export function toAppError(error: unknown): AppError | undefined {
  if (error instanceof AppError) return error;
  // BR-LIM-03, BR-RPT-06: a sum that no safe integer holds is refused, never approximated.
  // Every other money error is handled where it arises; an escaped one stays unexpected.
  if (error instanceof MoneyError && error.code === 'AGGREGATE_OUT_OF_RANGE') {
    return new AppError(
      422,
      'AGGREGATE_OUT_OF_RANGE',
      'A total is outside the supported range and cannot be shown exactly.',
    );
  }
  if (error instanceof TransactionError) {
    // Attempts can be used up because the database is unreachable, not by a conflict.
    if (error.code === 'CONCURRENT_MODIFICATION' && isDatabaseUnavailable(error.cause)) {
      return serviceUnavailable();
    }
    return error.code === 'CONCURRENT_MODIFICATION'
      ? concurrentModification()
      : new AppError(
          503,
          'TRANSACTION_OUTCOME_UNKNOWN',
          'The outcome of the operation is unknown.',
        );
  }
  if (isDatabaseUnavailable(error)) return serviceUnavailable();

  const status = frameworkErrorStatus(error);
  if (status === undefined) return undefined;
  if (status === 413) {
    return new AppError(413, 'PAYLOAD_TOO_LARGE', 'The request body is too large.');
  }
  return new AppError(400, 'MALFORMED_REQUEST', 'The request could not be processed.');
}

/** A stack frame ends with `:line:column`. Message text starting with "at " does not. */
const STACK_FRAME = /^\s+at .*:\d+:\d+\)?$/;

/** Stack frames only: an error message, even a multi-line one, may echo request data. */
function stackFrames(error: unknown): string | undefined {
  if (!(error instanceof Error) || typeof error.stack !== 'string') return undefined;
  const messageStart = error.stack.indexOf(error.message);
  // If the message changed after the stack was captured, it cannot be removed safely.
  if (messageStart < 0) return undefined;
  return error.stack
    .slice(messageStart + error.message.length)
    .split('\n')
    .filter((line) => STACK_FRAME.test(line))
    .join('\n');
}

export function errorHandler(logger: Logger): ErrorRequestHandler {
  return (error: unknown, _req, res, _next) => {
    const { requestId } = res.locals;
    const expected = toAppError(error);

    // A 5xx is logged also when it is expected: an operator needs to see it.
    if (expected === undefined || expected.status >= 500 || res.headersSent) {
      const description = res.headersSent ? 'error after response started' : 'request failed';
      logger.error(expected === undefined ? 'unhandled error' : description, {
        requestId,
        errorName: error instanceof Error ? error.name : typeof error,
        stack: stackFrames(error),
      });
    }

    // A partially sent response cannot be replaced. The error is not forwarded:
    // Express's final handler would print its raw message to stderr.
    if (res.headersSent) {
      res.destroy();
      return;
    }

    const failure =
      expected ?? new AppError(500, 'INTERNAL_ERROR', 'An unexpected error occurred.');
    const body: ErrorResponse = {
      success: false,
      error: {
        code: failure.code,
        message: failure.message,
        requestId,
        ...(failure.details === undefined ? {} : { details: [...failure.details] }),
      },
    };
    res.status(failure.status).json(body);
  };
}
