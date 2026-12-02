import { useLocation } from 'react-router';
import { findReturnTarget, readReturnTo } from './return-path';
import type { SignedOutReason } from './session-controller';
import { useSession } from './session-context';

export interface SignInContextValue {
  /** Which message AUTH-01 or AUTH-05 shows; `none` shows the empty form. */
  notice: SignedOutReason;
  /**
   * AUTH-05: the name of the page to return to, never record data. `null` when there
   * is no usable intended route.
   */
  returnPageTitle: string | null;
}

export function useSignInContext(): SignInContextValue {
  const { state } = useSession();
  const location = useLocation();
  const target = findReturnTarget(readReturnTo(location.state));
  return {
    notice: state.status === 'signed-out' ? state.reason : 'none',
    returnPageTitle: target?.page.handle.title ?? null,
  };
}
