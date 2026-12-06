import { useEffect, useMemo, useRef, useState } from 'react';
import { useLocation } from 'react-router';
import { Banner } from '@/components/feedback/Banner';
import { PermissionsChangedBanner } from '@/components/feedback/PermissionsChangedBanner';
import { useSessionController, useSignedIn } from '@/features/auth/session-context';
import { useSettings } from '@/features/settings/settings-api';
import { PendingOperationWarning } from '@/features/transactions/PendingOperationWarning';
import { useOptionalToast } from '@/hooks/use-toast';
import { PRODUCT_NAME } from '@/layouts/shell-session';
import { ShellFrame } from './ShellFrame';

export const SIGN_OUT_FAILED =
  'You are still signed in: sign-out could not be confirmed. Check your connection and try again.';

/** The shell of the signed-in employee, filled from `/auth/me`. */
export function AppShell() {
  const { user, permissionsChanged } = useSignedIn();
  // API-48: any active employee may read it; until it arrives, or if it fails, the
  // product name is shown.
  const settings = useSettings();
  const controller = useSessionController();
  const toast = useOptionalToast();
  const { pathname } = useLocation();
  const permissions = useMemo(() => new Set(user.permissions), [user.permissions]);

  // The shell exists for one signed-in employee: its messages leave with it.
  const clearToasts = toast?.clear;
  useEffect(() => clearToasts, [clearToasts]);

  const [signingOut, setSigningOut] = useState(false);
  const failureToast = useRef<string | null>(null);
  const signOut = () => {
    // One attempt at a time: a repeated choice would report one failure twice.
    if (signingOut) return;
    if (failureToast.current !== null) toast?.dismiss(failureToast.current);
    failureToast.current = null;
    setSigningOut(true);
    void controller.signOut().then((result) => {
      setSigningOut(false);
      // The session may have ended meanwhile, or belong to someone else by now.
      const now = controller.getState();
      if (!result.ok && now.status === 'signed-in' && now.user.id === user.id) {
        failureToast.current = toast?.toast({ tone: 'danger', message: SIGN_OUT_FAILED }) ?? null;
      }
    });
  };

  // The notice belongs to the page it appeared on.
  const shownOn = useRef(pathname);
  useEffect(() => {
    if (shownOn.current === pathname) return;
    shownOn.current = pathname;
    controller.dismissPermissionsNotice();
  }, [controller, pathname]);

  return (
    <ShellFrame
      session={{
        firstName: user.firstName,
        lastName: user.lastName,
        email: user.email,
        roleName: user.role.name,
        bankName: settings.data?.bankName ?? PRODUCT_NAME,
      }}
      permissions={permissions}
      banner={
        <>
          {signingOut ? (
            <Banner tone="info" title="Signing out…" />
          ) : permissionsChanged ? (
            <PermissionsChangedBanner />
          ) : null}
          {/* Stage 08: on every page while an operation has no confirmed outcome. */}
          <PendingOperationWarning />
        </>
      }
      onSignOut={signOut}
    />
  );
}
