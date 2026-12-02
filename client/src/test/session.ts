/**
 * Test doubles for the session: a scripted API behind the real transport, and the tabs
 * of one browser behind the real tab coordinator. All data is synthetic.
 */
import {
  createSessionController,
  type SessionController,
} from '@/features/auth/session-controller';
import {
  type ChannelLike,
  createTabCoordinator,
  type LockProvider,
  type TabCoordinator,
} from '@/features/auth/tab-coordination';
import { createApiClient } from '@/lib/api-client';
import { PERMISSION_KEYS, type PermissionKey } from '@/lib/permissions';

export function syntheticUser(
  overrides: { id?: string; permissions?: readonly PermissionKey[] } = {},
) {
  return {
    id: overrides.id ?? 'employee-one',
    employeeNumber: 'EMP-000001',
    firstName: 'Rami',
    lastName: 'Khoury',
    email: 'rami.khoury@bank.example',
    phone: '+972500000000',
    role: { id: 'role-one', name: 'System Administrator' },
    permissions: [...(overrides.permissions ?? PERMISSION_KEYS)],
    lastLoginAt: null,
  };
}

export const ok = (data: unknown, status = 200) =>
  new Response(JSON.stringify({ success: true, data }), { status });

export const refusal = (
  status: number,
  code: string,
  details?: { field: string; message: string }[],
) =>
  new Response(
    JSON.stringify({
      success: false,
      error: {
        code,
        message: 'Synthetic refusal.',
        requestId: 'req_00000000-0000-4000-8000-000000000000',
        ...(details ? { details } : {}),
      },
    }),
    { status },
  );

export const credentials = (token = 'access-1', user = syntheticUser()) =>
  ok({ accessToken: token, expiresInSeconds: 900, user });

export interface SentRequest {
  method: string;
  path: string;
  headers: Record<string, string>;
  body: string | undefined;
  credentials: RequestCredentials | undefined;
}

type Handler = (request: SentRequest) => Response | Promise<Response>;

/** Answers by `METHOD /path`; an unscripted call fails the test with a 404. */
export function fakeApi(initial: Record<string, Handler> = {}) {
  const handlers = new Map(Object.entries(initial));
  const sent: SentRequest[] = [];

  const fetchImpl: typeof fetch = async (input, init) => {
    if (typeof input !== 'string') throw new Error('The transport sends string addresses.');
    const request: SentRequest = {
      method: init?.method ?? 'GET',
      path: input.replace('/api/v1', ''),
      headers: Object.fromEntries(new Headers(init?.headers)),
      body: typeof init?.body === 'string' ? init.body : undefined,
      credentials: init?.credentials,
    };
    sent.push(request);
    const handler = handlers.get(`${request.method} ${request.path}`);
    return handler ? handler(request) : refusal(404, 'ROUTE_NOT_FOUND');
  };

  return {
    fetch: fetchImpl,
    sent,
    on(route: string, handler: Handler) {
      handlers.set(route, handler);
    },
    count: (route: string) =>
      sent.filter(({ method, path }) => `${method} ${path}` === route).length,
  };
}

export type FakeApi = ReturnType<typeof fakeApi>;

/** A response that the test releases when it chooses. */
export function held() {
  let release: (response: Response) => void = () => undefined;
  const promise = new Promise<Response>((resolve) => {
    release = resolve;
  });
  return { promise, release };
}

/** One browser: a lock shared by its tabs and channels that reach the other tabs. */
export function fakeBrowser() {
  let tail: Promise<unknown> = Promise.resolve();
  const channels = new Set<Set<(event: { data: unknown }) => void>>();
  const messages: unknown[] = [];

  const locks: LockProvider = {
    request(_name, _options, callback) {
      const result = tail.then(callback);
      tail = result.catch(() => undefined);
      return result;
    },
  };

  const openChannel = (): ChannelLike => {
    const listeners = new Set<(event: { data: unknown }) => void>();
    channels.add(listeners);
    return {
      postMessage(data) {
        messages.push(data);
        for (const other of channels) {
          if (other === listeners) continue;
          queueMicrotask(() => {
            for (const listener of other) listener({ data });
          });
        }
      },
      addEventListener: (_type, listener) => {
        listeners.add(listener);
      },
      removeEventListener: (_type, listener) => {
        listeners.delete(listener);
      },
    };
  };

  return {
    locks,
    openChannel,
    messages,
    tab: (): TabCoordinator => createTabCoordinator({ locks, openChannel }),
  };
}

export function createTestSession(
  api: FakeApi,
  options: { tabs?: TabCoordinator; onUserBoundary?: () => void } = {},
): SessionController {
  return createSessionController({
    transport: createApiClient('/api/v1', api.fetch),
    tabs: options.tabs ?? fakeBrowser().tab(),
    onUserBoundary: options.onUserBoundary ?? (() => undefined),
    wait: () => Promise.resolve(),
  });
}

/** A session that restores as the synthetic employee. */
export const signedInApi = (user = syntheticUser()) =>
  fakeApi({ 'POST /auth/refresh': () => credentials('access-1', user) });
