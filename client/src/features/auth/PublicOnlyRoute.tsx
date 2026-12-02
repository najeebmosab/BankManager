/**
 * Sign-in and forgot password: only for visitors without a session. This is
 * also where a successful sign-in leaves the page, so the pages never navigate for it.
 * A visitor who came from the reset page is never moved into a session silently.
 */
import type { ReactNode } from 'react';
import { Navigate, useLocation } from 'react-router';
import { isFromResetLink } from './from-reset-link';
import { RestoreScreen } from './RestoreScreen';
import { ARRIVED_FROM_SIGN_IN } from '@/layouts/use-route-focus';
import { readReturnTo, resolveReturnPath } from './return-path';
import { useStartedSession } from './session-context';
import { SignedInElsewhere } from './SignedInElsewhere';

export function PublicOnlyRoute({ children }: { children: ReactNode }) {
  const { state, retry } = useStartedSession();
  const location = useLocation();

  switch (state.status) {
    case 'restoring':
      return <RestoreScreen />;
    case 'unavailable':
      return (
        <RestoreScreen failure={{ error: state.error, retrying: state.retrying, onRetry: retry }} />
      );
    case 'signed-in': {
      if (isFromResetLink(location.state)) return <SignedInElsewhere user={state.user} />;
      const granted = new Set(state.user.permissions);
      const to = resolveReturnPath(readReturnTo(location.state), (key) => granted.has(key));
      return <Navigate to={to} replace state={ARRIVED_FROM_SIGN_IN} />;
    }
    case 'signed-out':
      // The mark ends here: a sign-in on this page leaves it as usual.
      if (isFromResetLink(location.state)) {
        return <Navigate to={location.pathname} replace />;
      }
      return children;
  }
}
