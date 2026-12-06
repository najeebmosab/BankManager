/**
 * The only way application routes are registered. The declared access decides which
 * guards run, so a declaration and its enforcement cannot differ. Order (06, section
 * 3): CSRF, authentication, employee limit, authorization, then the route's handlers.
 */
import { type RequestHandler, Router } from 'express';
import type { PermissionKey } from '../modules/roles/permission-catalog.js';
import { declareAccess, type RouteAccess } from '../shared/route-access.js';
import { requirePermissions } from './authorize.js';

export interface ApiRoute {
  readonly method: 'get' | 'post' | 'put' | 'patch' | 'delete';
  /** Relative to the API base path. */
  readonly path: string;
  readonly access: RouteAccess<PermissionKey>;
  /** Set only for a route with its own address limit in 11, section 11. */
  readonly ipLimit?:
    'login' | 'demoEntry' | 'refresh' | 'logout' | 'forgotPassword' | 'resetPassword';
  /** Further limits, validation, and the controller, in this order. */
  readonly handlers: readonly RequestHandler[];
}

export interface RouteGuards {
  readonly csrf: RequestHandler;
  readonly authenticate: RequestHandler;
  readonly employeeLimit: RequestHandler;
}

function guardsFor(access: RouteAccess<PermissionKey>, guards: RouteGuards): RequestHandler[] {
  const signedIn = [guards.authenticate, guards.employeeLimit];
  switch (access.kind) {
    case 'public':
      return access.csrf ? [guards.csrf] : [];
    case 'cookie':
      return [guards.csrf];
    case 'authenticated':
      return signedIn;
    case 'permissions':
      return [...signedIn, requirePermissions(...access.permissions)];
  }
}

export function buildRouter(routes: readonly ApiRoute[], guards: RouteGuards): Router {
  const router = Router();
  for (const { method, path, access, handlers } of routes) {
    router[method](path, declareAccess(access), ...guardsFor(access, guards), ...handlers);
  }
  return router;
}
