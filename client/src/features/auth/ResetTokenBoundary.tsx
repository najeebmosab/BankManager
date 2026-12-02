import { type ReactNode, useEffect, useState } from 'react';
import { useLocation, useNavigate } from 'react-router';
import { ResetTokenContext } from './reset-token';

const parameters = (hash: string) => new URLSearchParams(hash.slice(1));

/**
 * Takes `#token=` from the address and removes it at once, replacing the history entry.
 * The page needs no session. Its children render only once the address is clean.
 */
export function ResetTokenBoundary({ children }: { children: ReactNode }) {
  const location = useLocation();
  const { pathname, search, hash } = location;
  const state: unknown = location.state;
  const navigate = useNavigate();
  const inAddress = parameters(hash).has('token');
  const found = parameters(hash).get('token') || null;
  const [token, setToken] = useState(found);
  // A second link opened in the same tab replaces the first.
  if (inAddress && found !== token) setToken(found);

  useEffect(() => {
    if (inAddress) void navigate({ pathname, search }, { replace: true, state });
  }, [inAddress, navigate, pathname, search, state]);

  return inAddress ? null : <ResetTokenContext value={token}>{children}</ResetTokenContext>;
}
