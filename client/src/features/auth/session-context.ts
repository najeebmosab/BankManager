/** The hooks of the session. Pages and features use these, never the controller itself. */
import { createContext, useContext, useEffect, useMemo, useSyncExternalStore } from 'react';
import type { ApiClient } from '@/lib/api-client';
import type {
  RecoveryApi,
  SessionController,
  SessionState,
  SignedInState,
} from './session-controller';

/** Provided by `SessionProvider`. Without it there is no session: the hooks throw. */
export const SessionContext = createContext<SessionController | null>(null);

/** Provided by `RequireSession`, so it exists only where an employee is signed in. */
export const SignedInContext = createContext<SignedInState | null>(null);

export function useSessionController(): SessionController {
  const controller = useContext(SessionContext);
  if (!controller) throw new Error('SessionProvider is missing.');
  return controller;
}

export interface Session {
  state: SessionState;
  signIn: SessionController['signIn'];
  enterDemo: SessionController['enterDemo'];
  demoPersonas: SessionController['demoPersonas'];
  signOut: SessionController['signOut'];
  retry: SessionController['retry'];
}

export function useSession(): Session {
  const controller = useSessionController();
  const state = useSyncExternalStore(controller.subscribe, controller.getState);
  return useMemo(
    () => ({
      state,
      signIn: controller.signIn,
      enterDemo: controller.enterDemo,
      demoPersonas: controller.demoPersonas,
      signOut: controller.signOut,
      retry: controller.retry,
    }),
    [controller, state],
  );
}

/** `useSession` for a route that needs the session: restores it on first use. */
export function useStartedSession(): Session {
  const controller = useSessionController();
  // Idempotent, so StrictMode running effects twice sends one refresh.
  useEffect(() => {
    controller.start();
  }, [controller]);
  return useSession();
}

export function useSignedIn(): SignedInState {
  const signedIn = useContext(SignedInContext);
  if (!signedIn) throw new Error('This component needs a signed-in employee.');
  return signedIn;
}

/** For every request of a feature: it carries the session and its renewal. */
export function useApiClient(): ApiClient {
  return useSessionController().api;
}

/** API-06 and API-07 for the public recovery pages. */
export function useRecoveryApi(): RecoveryApi {
  return useSessionController().recovery;
}
