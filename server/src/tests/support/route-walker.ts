/**
 * Walks the application's Express router and reports everything that could answer a
 * request without a declared access (T-SEC-08). It reads the router's layers, so it
 * fails loudly if their shape ever changes.
 */
import type { Express } from 'express';
import {
  declaredAccess,
  isAllowedMiddleware,
  type RouteAccess,
} from '../../shared/route-access.js';

export interface DeclaredRoute {
  readonly method: string;
  readonly path: string;
  readonly access: RouteAccess;
}

export interface RouterInventory {
  readonly routes: readonly DeclaredRoute[];
  /** Empty when every route is declared and nothing else can answer. */
  readonly undeclared: readonly string[];
}

function read(value: unknown, key: string): unknown {
  if (value === null || (typeof value !== 'object' && typeof value !== 'function')) {
    return undefined;
  }
  return Reflect.get(value, key) as unknown;
}

function listOf(value: unknown): readonly unknown[] {
  if (!Array.isArray(value)) throw new Error('The router has an unexpected shape.');
  return value;
}

/** The mount path is not stored by Express, so a route is named by its own path. */
export function inspectRoutes(app: Express): RouterInventory {
  const routes: DeclaredRoute[] = [];
  const undeclared: string[] = [];

  const visitRoute = (route: unknown): void => {
    const path = String(read(route, 'path'));
    const seen = new Set<string>();
    for (const layer of listOf(read(route, 'stack'))) {
      // `undefined` marks a handler for every method (`route.all`).
      const declared = read(layer, 'method');
      const method = typeof declared === 'string' ? declared : 'all';
      if (seen.has(method)) continue;
      seen.add(method);
      // The first handler of each method must be the declaration.
      const access = declaredAccess(read(layer, 'handle'));
      if (access === undefined) undeclared.push(`${method} ${path}`);
      else routes.push({ method, path, access });
    }
  };

  const visit = (stack: readonly unknown[]): void => {
    for (const layer of stack) {
      const route = read(layer, 'route');
      const handle = read(layer, 'handle');
      if (route !== undefined) visitRoute(route);
      else if (Array.isArray(read(handle, 'stack'))) visit(listOf(read(handle, 'stack')));
      // Four parameters: an error handler, which only runs after a failure.
      else if (read(handle, 'length') !== 4 && !isAllowedMiddleware(handle)) {
        undeclared.push(`middleware ${String(read(layer, 'name'))}`);
      }
    }
  };

  visit(listOf(read(read(app, 'router'), 'stack')));
  return { routes, undeclared };
}
