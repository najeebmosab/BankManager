/**
 * The session of this tab (06, section 6; 11, sections 3 and 4). Plain TypeScript, so
 * that it exists once whatever React renders, including twice under StrictMode.
 *
 * The access token lives only in this closure: never in storage, in React state, in a
 * message to another tab, or in an error report.
 *
 * `epoch` counts changes of session. Work started in an earlier one is discarded: it can
 * neither restore a session that ended nor hand its result to the next employee.
 */
import type { ApiClient, RequestOptions } from '@/lib/api-client';
import { ApiError, sessionChangedError } from '@/lib/api-error';
import { isUnexpectedFailure, reportUnexpectedError } from '@/lib/error-reporting';
import { type AuthApi, createAuthApi, type DemoPersona, type SignInInput } from './auth-api';
import { type Credentials, type Me, meSchema } from './me';
import type { SessionMessage, TabCoordinator } from './tab-coordination';

/** Why the visitor is signed out; `none` is a visit without a session. */
/** `password-changed`: the employee changed their password; every session ended (AUTH-01). */
export type SignedOutReason = 'none' | 'signed-out' | 'session-expired' | 'password-changed';

export type SessionState =
  | { status: 'restoring' }
  /** Restoration got no definitive answer. Nobody was signed out. */
  | { status: 'unavailable'; error: ApiError; retrying: boolean }
  | { status: 'signed-in'; user: Me; permissionsChanged: boolean }
  | { status: 'signed-out'; reason: SignedOutReason };

export type SignedInState = Extract<SessionState, { status: 'signed-in' }>;

export type SignOutResult = { ok: true } | { ok: false; error: unknown };

export interface RecoveryApi {
  requestPasswordReset: (email: string) => Promise<void>;
  resetPassword: (token: string, newPassword: string) => Promise<void>;
}

export interface SessionController {
  getState: () => SessionState;
  subscribe: (listener: () => void) => () => void;
  /** Restores the session, once however often it is called. */
  start: () => void;
  /** Repeats a restoration that ended as `unavailable`. */
  retry: () => void;
  /** Rejects with the `ApiError` of the refusal; the state then stays as it was. */
  signIn: (input: SignInInput) => Promise<void>;
  /** Hosted demo only: signs in as one seeded role. */
  enterDemo: (persona: string) => Promise<void>;
  demoPersonas: () => Promise<DemoPersona[]>;
  /** Signed out only when the server confirmed it; otherwise nothing changes. */
  signOut: () => Promise<SignOutResult>;
  dismissPermissionsNotice: () => void;
  /** The server confirmed new profile data (API-05): the shell shows it at once. */
  updateUser: (user: Me) => void;
  /** API-08 revoked every session, this one included: continue at sign-in with a notice. */
  endAfterPasswordChange: () => void;
  /** For every Bearer request of a feature. */
  readonly api: ApiClient;
  readonly recovery: RecoveryApi;
  /** Stops listening to other tabs. */
  dispose: () => void;
}

export interface SessionControllerOptions {
  transport: ApiClient;
  tabs: TabCoordinator;
  /** The session ended, or another employee signed in: drop everything user-specific. */
  onUserBoundary: () => void;
  wait?: (milliseconds: number) => Promise<void>;
}

/** At most two retries after `REFRESH_CONFLICT_RETRY`, both inside the 10 s window. */
export const CONFLICT_RETRY_DELAYS_MS = [250, 750] as const;

/** The 401 codes that end a session. `TOKEN_EXPIRED` asks for renewal instead. */
const ENDED_CODES: ReadonlySet<string> = new Set([
  'UNAUTHENTICATED',
  'SESSION_REVOKED',
  'REFRESH_REUSE_DETECTED',
]);

type Renewal =
  | { kind: 'renewed' }
  | { kind: 'superseded' }
  | { kind: 'ended'; error: ApiError }
  | { kind: 'unavailable'; error: ApiError };

/**
 * Refusals after which the permissions held here may be stale (05 section 8). The Stage 05
 * administration codes are authority decisions that a permission change can cause too.
 */
const PERMISSION_REFUSALS = [
  'FORBIDDEN',
  'PRIVILEGE_ESCALATION_DENIED',
  'SELF_OPERATION_FORBIDDEN',
] as const;

const isRefusalOf = (error: unknown, status: number, code: string) =>
  error instanceof ApiError && error.status === status && error.code === code;

const isDefinitiveEnd = (error: unknown): error is ApiError =>
  error instanceof ApiError && error.status === 401 && ENDED_CODES.has(error.code);

function report(error: unknown): void {
  if (isUnexpectedFailure(error)) reportUnexpectedError('session', error);
}

/** The same role and the same permissions, whatever their order. */
function hasSameAccess(before: Me, after: Me): boolean {
  const granted = new Set<string>(before.permissions);
  return (
    before.role.id === after.role.id &&
    before.role.name === after.role.name &&
    after.permissions.length === granted.size &&
    after.permissions.every((permission) => granted.has(permission))
  );
}

const delay = (milliseconds: number) =>
  new Promise<void>((resolve) => {
    setTimeout(resolve, milliseconds);
  });

export function createSessionController({
  transport,
  tabs,
  onUserBoundary,
  wait = delay,
}: SessionControllerOptions): SessionController {
  const auth: AuthApi = createAuthApi(transport);
  const listeners = new Set<() => void>();
  let state: SessionState = { status: 'restoring' };
  let accessToken: string | null = null;
  /** The last employee signed in here; kept after the end, to recognise a change. */
  let employeeId: string | null = null;
  /** Whose refresh cookie the browser holds, as far as this tab knows. */
  let cookieOwner: string | null = null;
  let epoch = 0;
  let stopListening: (() => void) | null = null;
  let started = false;
  let renewal: { epoch: number; result: Promise<Renewal> } | null = null;
  let leaving: Promise<SignOutResult> | null = null;
  let identityReload: Promise<void> | null = null;

  const setState = (next: SessionState) => {
    state = next;
    for (const listener of listeners) listener();
  };

  const adopt = ({ accessToken: token, user }: Credentials) => {
    const changed = employeeId !== null && employeeId !== user.id;
    accessToken = token;
    employeeId = user.id;
    cookieOwner = user.id;
    if (changed) onUserBoundary();
    const permissionsChanged = !changed && state.status === 'signed-in' && state.permissionsChanged;
    setState({ status: 'signed-in', user, permissionsChanged });
  };

  /** Ends the session once; later calls do nothing. */
  const end = (reason: SignedOutReason) => {
    if (state.status === 'signed-out') return;
    epoch += 1;
    accessToken = null;
    onUserBoundary();
    // A 401 that arrives while the employee is signing out is that sign-out.
    setState({ status: 'signed-out', reason: leaving ? 'signed-out' : reason });
  };

  /** Runs under the lock, so tabs rotate the cookie one after another. */
  async function rotate(startedIn: number): Promise<Renewal> {
    for (let retries = 0; ; retries += 1) {
      if (startedIn !== epoch) return { kind: 'superseded' };
      try {
        const credentials = await auth.refresh();
        if (startedIn !== epoch) return { kind: 'superseded' };
        if (state.status === 'signed-in' && state.user.id !== credentials.user.id) {
          // Another employee signed in and no message said so. Whatever was waiting
          // for this renewal belongs to the earlier one.
          epoch += 1;
          adopt(credentials);
          return { kind: 'superseded' };
        }
        adopt(credentials);
        return { kind: 'renewed' };
      } catch (error) {
        if (startedIn !== epoch) return { kind: 'superseded' };
        const conflicted = isRefusalOf(error, 409, 'REFRESH_CONFLICT_RETRY');
        const pause = CONFLICT_RETRY_DELAYS_MS[retries];
        if (conflicted && pause !== undefined) {
          await wait(pause);
          continue;
        }
        if (isDefinitiveEnd(error)) {
          // Without a cookie, a first visit is not an expired session.
          const firstVisit = state.status !== 'signed-in' && error.code === 'UNAUTHENTICATED';
          end(firstVisit ? 'none' : 'session-expired');
          return { kind: 'ended', error };
        }
        report(error);
        const failure =
          error instanceof ApiError
            ? error
            : new ApiError(0, 'NETWORK_ERROR', 'The session could not be renewed.');
        if (state.status !== 'signed-in') {
          setState({ status: 'unavailable', error: failure, retrying: false });
        }
        return { kind: 'unavailable', error: failure };
      }
    }
  }

  /** One renewal at a time in this tab; callers share its result. */
  function renew(): Promise<Renewal> {
    if (renewal?.epoch === epoch) return renewal.result;
    const startedIn = epoch;
    const result = tabs
      .withLock(() => rotate(startedIn))
      .finally(() => {
        if (renewal?.result === result) renewal = null;
      });
    renewal = { epoch: startedIn, result };
    return result;
  }

  const onMessage = (message: SessionMessage) => {
    if (message.type === 'signed-out') {
      cookieOwner = null;
      end('signed-out');
      return;
    }
    // The cookie now belongs to a newer session, so the token held here is useless.
    epoch += 1;
    accessToken = null;
    cookieOwner = message.employeeId;
    if (state.status !== 'signed-in' || state.user.id !== message.employeeId) {
      // Another employee: nothing of the earlier one stays on screen or in memory.
      if (employeeId !== null && employeeId !== message.employeeId) onUserBoundary();
      setState({ status: 'restoring' });
    }
    void renew();
  };

  const listen = () => {
    stopListening ??= tabs.listen(onMessage);
  };

  async function ensureRenewed(startedIn: number): Promise<void> {
    const outcome = await renew();
    if (outcome.kind === 'ended' || outcome.kind === 'unavailable') throw outcome.error;
    if (outcome.kind === 'superseded' || startedIn !== epoch) throw sessionChangedError();
  }

  /** A Bearer request: retried once, after renewing an expired token. */
  async function authorized<T>(path: `/${string}`, options: RequestOptions<T>): Promise<T> {
    if (state.status !== 'signed-in') throw sessionChangedError();
    const startedIn = epoch;
    const assertSameSession = () => {
      if (startedIn !== epoch) throw sessionChangedError();
    };
    if (accessToken === null) await ensureRenewed(startedIn);

    for (let retried = false; ; retried = true) {
      const used = accessToken;
      if (used === null) throw sessionChangedError();
      try {
        const data = await transport.request(path, {
          ...options,
          headers: { ...options.headers, Authorization: `Bearer ${used}` },
        });
        assertSameSession();
        return data;
      } catch (error) {
        assertSameSession();
        if (!retried && isRefusalOf(error, 401, 'TOKEN_EXPIRED')) {
          // Another request may have renewed it already.
          if (accessToken === used) await ensureRenewed(startedIn);
          continue;
        }
        if (isDefinitiveEnd(error)) {
          if (!retried && accessToken !== used) continue;
          end('session-expired');
        } else if (PERMISSION_REFUSALS.some((code) => isRefusalOf(error, 403, code))) {
          void reloadIdentity();
        }
        throw error;
      }
    }
  }

  /** After a 403 the permissions held here may be stale (OI-20). */
  function reloadIdentity(): Promise<void> {
    if (identityReload) return identityReload;
    const startedIn = epoch;
    // Started in a later turn, so that a refusal of this very read finds it running.
    identityReload = Promise.resolve()
      .then(() => authorized('/auth/me', { schema: meSchema }))
      .then((user) => {
        if (startedIn !== epoch || state.status !== 'signed-in' || state.user.id !== user.id)
          return;
        const permissionsChanged = state.permissionsChanged || !hasSameAccess(state.user, user);
        setState({ status: 'signed-in', user, permissionsChanged });
      })
      .catch(report)
      .finally(() => {
        identityReload = null;
      });
    return identityReload;
  }

  async function reported<T>(call: Promise<T>): Promise<T> {
    try {
      return await call;
    } catch (error) {
      report(error);
      throw error;
    }
  }

  return {
    getState: () => state,
    subscribe(listener) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    start() {
      if (started) return;
      started = true;
      listen();
      if (state.status === 'restoring') void renew();
    },
    retry() {
      if (state.status !== 'unavailable' || state.retrying) return;
      setState({ ...state, retrying: true });
      void renew();
    },
    signIn(input) {
      listen();
      return reported(
        tabs.withLock(async () => {
          const credentials = await auth.login(input);
          epoch += 1;
          adopt(credentials);
          tabs.announce({ type: 'signed-in', employeeId: credentials.user.id });
        }),
      );
    },
    enterDemo(persona) {
      listen();
      return reported(
        tabs.withLock(async () => {
          const credentials = await auth.enterDemo(persona);
          epoch += 1;
          adopt(credentials);
          tabs.announce({ type: 'signed-in', employeeId: credentials.user.id });
        }),
      );
    },
    demoPersonas: () => auth.demoPersonas(),
    signOut() {
      if (leaving) return leaving;
      const owner = cookieOwner;
      const attempt = tabs
        .withLock(async (): Promise<SignOutResult> => {
          // Another employee signed in while this waited: that session is not ours.
          if (cookieOwner !== null && cookieOwner !== owner) return { ok: true };
          await auth.logout();
          end('signed-out');
          cookieOwner = null;
          tabs.announce({ type: 'signed-out' });
          return { ok: true };
        })
        .catch((error: unknown): SignOutResult => {
          report(error);
          return { ok: false, error };
        })
        .finally(() => {
          leaving = null;
        });
      leaving = attempt;
      return attempt;
    },
    updateUser(user) {
      if (state.status === 'signed-in' && state.user.id === user.id) setState({ ...state, user });
    },
    endAfterPasswordChange() {
      if (state.status !== 'signed-in') return;
      end('password-changed');
      cookieOwner = null;
      tabs.announce({ type: 'signed-out' });
    },
    dismissPermissionsNotice() {
      if (state.status === 'signed-in' && state.permissionsChanged) {
        setState({ ...state, permissionsChanged: false });
      }
    },
    api: { request: authorized },
    recovery: {
      requestPasswordReset: (email) => reported(auth.forgotPassword(email)),
      resetPassword: (token, newPassword) => reported(auth.resetPassword(token, newPassword)),
    },
    dispose() {
      stopListening?.();
      stopListening = null;
      started = false;
      listeners.clear();
    },
  };
}
