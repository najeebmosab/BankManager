/**
 * Shown when someone leaves the reset page for a page without a session, but an
 * employee is signed in on this browser. Nothing of that session opens until the
 * person chooses it.
 */
import { useState } from 'react';
import { Link } from 'react-router';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { AuthHeading, AuthLayout } from '@/layouts/AuthLayout';
import { landingPath } from '@/layouts/navigation';
import { useDocumentTitle } from '@/layouts/use-document-title';
import { ARRIVED_FROM_SIGN_IN } from '@/layouts/use-route-focus';
import type { Me } from './me';
import { useSession } from './session-context';

export function SignedInElsewhere({ user }: { user: Me }) {
  useDocumentTitle('Already signed in');
  const { signOut } = useSession();
  const [signingOut, setSigningOut] = useState(false);
  const [failed, setFailed] = useState(false);
  // The page itself, not a redirect to it, which would lose the focus marker.
  const home = landingPath((key) => user.permissions.includes(key));

  const leave = () => {
    setSigningOut(true);
    setFailed(false);
    // On success the session ends and the requested page takes this place.
    void signOut().then((result) => {
      setSigningOut(false);
      setFailed(!result.ok);
    });
  };

  return (
    <AuthLayout>
      <AuthHeading
        title="Someone is signed in on this browser"
        description={`${user.firstName} ${user.lastName} is signed in. To use another account, sign out first. This also signs out the other tabs of this browser.`}
        takeFocus
      />
      {failed ? (
        <Alert tone="danger" title="Sign-out could not be confirmed" live>
          <p>That session is still signed in. Check your connection and try again.</p>
        </Alert>
      ) : null}
      <Button
        variant="primary"
        block
        loading={signingOut}
        loadingText="Signing out…"
        onClick={leave}
      >
        Sign out and continue
      </Button>
      <Button asChild block>
        {/* The marker moves focus to the page heading, as after a sign-in. */}
        <Link to={home} state={ARRIVED_FROM_SIGN_IN}>
          Go to the application
        </Link>
      </Button>
    </AuthLayout>
  );
}
