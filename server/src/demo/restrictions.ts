/**
 * What the hosted demo refuses (docs/demo/DEMO_SECURITY_REVIEW.md, section 4). It is a
 * deny list in front of the router and it only exists when the demo profile is on. It
 * adds to authentication and authorization and never replaces them.
 */
import type { RequestHandler } from 'express';
import { AppError } from '../shared/errors.js';

export const DEMO_RESTRICTED_MESSAGE = 'This action is not available in the public demo.';

/** Whole path families whose every change is refused. Reads stay available. */
const READ_ONLY_PREFIXES = ['/employees', '/roles', '/settings'] as const;

/** Credential flows: no visitor sets, resets, or changes a password in the demo. */
const REFUSED_ROUTES: readonly (readonly [method: string, path: string])[] = [
  ['POST', '/auth/login'],
  ['POST', '/auth/forgot-password'],
  ['POST', '/auth/reset-password'],
  ['POST', '/auth/change-password'],
  ['PATCH', '/auth/me'],
];

const READ_METHODS = new Set(['GET', 'HEAD', 'OPTIONS']);

function isRestricted(method: string, path: string): boolean {
  // Express matches routes without regard to case, so the deny list must not either.
  const lower = path.toLowerCase();
  const normalized = lower.length > 1 && lower.endsWith('/') ? lower.slice(0, -1) : lower;
  if (REFUSED_ROUTES.some(([m, p]) => m === method && p === normalized)) return true;
  if (READ_METHODS.has(method)) return false;
  return READ_ONLY_PREFIXES.some(
    (prefix) => normalized === prefix || normalized.startsWith(`${prefix}/`),
  );
}

/** Mount it on the API base path, before the routes. */
export function demoRestrictions(): RequestHandler {
  return (req, _res, next) => {
    if (isRestricted(req.method.toUpperCase(), req.path)) {
      throw new AppError(403, 'DEMO_RESTRICTED', DEMO_RESTRICTED_MESSAGE);
    }
    next();
  };
}

export { isRestricted as isRestrictedInDemo };
