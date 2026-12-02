/**
 * The destination after sign-in (S4-4): the intended page when it is an internal
 * application page that the employee may open, otherwise the first permitted page. The
 * value travels in the router's navigation state, never in the address, and is checked
 * here all the same.
 */
import { matchPath } from 'react-router';
import { APP_PAGES, type AppPage } from '@/layouts/app-pages';
import { landingPath } from '@/layouts/navigation';
import type { PermissionKey } from '@/lib/permissions';

export interface ReturnTarget {
  /** Normalized path with its query and fragment. */
  path: string;
  page: AppPage;
}

export interface SignInLocationState {
  returnTo: string;
}

/** Any origin would do: a result with another one left the application. */
const BASE = 'http://application.invalid';
const CONTROL_CHARACTER = /\p{Cc}/u;

export function findReturnTarget(value: unknown): ReturnTarget | null {
  if (typeof value !== 'string' || !value.startsWith('/')) return null;
  if (value.includes('//') || value.includes('\\') || CONTROL_CHARACTER.test(value)) return null;
  const url = new URL(value, BASE);
  if (url.origin !== BASE) return null;
  const page = APP_PAGES.find((candidate) => matchPath(candidate.path, url.pathname) !== null);
  return page ? { path: `${url.pathname}${url.search}${url.hash}`, page } : null;
}

export function resolveReturnPath(value: unknown, can: (key: PermissionKey) => boolean): string {
  const target = findReturnTarget(value);
  if (!target) return landingPath(can);
  const { permission } = target.page.handle;
  return permission === undefined || can(permission) ? target.path : landingPath(can);
}

/** The unchecked `returnTo` of a location state. */
export function readReturnTo(state: unknown): unknown {
  return typeof state === 'object' && state !== null && 'returnTo' in state
    ? state.returnTo
    : undefined;
}
