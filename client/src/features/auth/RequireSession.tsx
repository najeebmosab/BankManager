/**
 * The gate of every signed-in route. It is presentation: the server authorizes every
 * request. A session that ends produces exactly one redirect, because the protected
 * tree is replaced by it.
 */
import { Fragment, type ReactNode } from 'react';
import { Navigate, useLocation, useMatches } from 'react-router';
import { isRouteHandle } from '@/layouts/route-handle';
import { RestoreScreen } from './RestoreScreen';
import type { SignInLocationState } from './return-path';
import { SignedInContext, useStartedSession } from './session-context';

export interface RequireSessionProps {
  children: ReactNode;
  /** Shown to a visitor on a route marked `anonymous`. */
  anonymous: ReactNode;
}

export function RequireSession({ children, anonymous }: RequireSessionProps) {
  const { state, retry } = useStartedSession();
  const { pathname, search, hash } = useLocation();
  const isAnonymousRoute = useMatches()
    .map((match) => match.handle)
    .findLast(isRouteHandle)?.anonymous;

  switch (state.status) {
    case 'restoring':
      return <RestoreScreen />;
    case 'unavailable':
      return (
        <RestoreScreen failure={{ error: state.error, retrying: state.retrying, onRetry: retry }} />
      );
    case 'signed-out': {
      // A deliberate sign-out opens sign-in, also from an unknown address (SHL-04).
      if (isAnonymousRoute && state.reason !== 'signed-out') return anonymous;
      // After a deliberate sign-out the next employee starts at their own first page.
      const intended: SignInLocationState | null =
        state.reason === 'signed-out' ? null : { returnTo: `${pathname}${search}${hash}` };
      return <Navigate to="/login" replace state={intended} />;
    }
    case 'signed-in':
      return (
        <SignedInContext value={state}>
          {/* Another employee gets a new tree: no state of the earlier one survives. */}
          <Fragment key={state.user.id}>{children}</Fragment>
        </SignedInContext>
      );
  }
}
