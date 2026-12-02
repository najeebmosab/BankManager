/**
 * For the cookie-authenticated and session-creating routes (11, section 10): the
 * `Origin` must be exactly the client origin and the custom header must be present.
 */
import type { RequestHandler } from 'express';
import { AppError } from '../shared/errors.js';

export const CSRF_HEADER = 'X-BankManager-CSRF';
export const CSRF_HEADER_VALUE = '1';

export function csrfRejection(): AppError {
  return new AppError(403, 'CSRF_REJECTED', 'The request was rejected.');
}

export function csrfProtection(clientOrigin: string): RequestHandler {
  const header = CSRF_HEADER.toLowerCase();
  return (req, _res, next) => {
    // A repeated header arrives joined by commas, so it matches neither value.
    if (req.headers.origin !== clientOrigin || req.headers[header] !== CSRF_HEADER_VALUE) {
      throw csrfRejection();
    }
    next();
  };
}
