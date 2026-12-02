/**
 * What each route requires (11, section 8). Every route declares its access, so that a
 * test can walk the router and fail on any route without a declaration (T-SEC-08).
 */
import type { RequestHandler } from 'express';

export type RouteAccess<Permission extends string = string> =
  /** No credential. `csrf` marks the session-creating route, sign-in (11, section 10). */
  | { readonly kind: 'public'; readonly csrf: boolean }
  /** The refresh cookie, always with the CSRF and Origin check. */
  | { readonly kind: 'cookie' }
  /** A Bearer access token with a usable session. */
  | { readonly kind: 'authenticated' }
  /** A Bearer access token and every listed permission key. */
  | { readonly kind: 'permissions'; readonly permissions: readonly [Permission, ...Permission[]] };

export const PUBLIC_ACCESS: RouteAccess<never> = { kind: 'public', csrf: false };

const declarations = new WeakMap<object, RouteAccess>();
const middlewares = new WeakSet<object>();

/** The first handler of every route: it records the declaration and does nothing else. */
export function declareAccess(access: RouteAccess): RequestHandler {
  const declaration: RequestHandler = (_req, _res, next) => {
    next();
  };
  declarations.set(declaration, access);
  return declaration;
}

export function declaredAccess(handler: unknown): RouteAccess | undefined {
  return typeof handler === 'function' ? declarations.get(handler) : undefined;
}

/**
 * Marks a handler mounted with `use`, which is not a route. Only such marked handlers
 * pass the router walk, so that nothing can answer requests outside a declared route.
 */
export function allowMiddleware<Handler extends RequestHandler>(handler: Handler): Handler {
  middlewares.add(handler);
  return handler;
}

export function isAllowedMiddleware(handler: unknown): boolean {
  return typeof handler === 'function' && middlewares.has(handler);
}
