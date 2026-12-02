/** Deny by default, by permission keys only, never role names (BR-RBAC-01). */
import type { RequestHandler } from 'express';
import { requireActor } from '../modules/auth/identity.js';
import type { PermissionKey } from '../modules/roles/permission-catalog.js';
import { AppError } from '../shared/errors.js';

/** Every listed permission is required. */
export function requirePermissions(...required: readonly PermissionKey[]): RequestHandler {
  return (_req, res, next) => {
    const { permissions } = requireActor(res);
    // `every` is true for an empty list, so an empty requirement is refused too.
    if (required.length === 0 || !required.every((key) => permissions.has(key))) {
      throw new AppError(403, 'FORBIDDEN', 'You are not allowed to do this.');
    }
    next();
  };
}
