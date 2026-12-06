/**
 * The public and cookie routes under `/auth` (API-01 to 03, 06, 07). Each call is sent
 * once: nothing here retries. The server is the contract (server/src/modules/auth).
 */
import { z } from 'zod';
import type { ApiClient, RequestOptions } from '@/lib/api-client';
import { ApiError } from '@/lib/api-error';
import { type Credentials, credentialsSchema } from './me';

/** Required, with the browser's own `Origin`, on login, refresh, and logout. */
export const CSRF_HEADERS = { 'X-BankManager-CSRF': '1' } as const;

/** An unanswered call must not hold the cross-tab lock for ever. */
export const AUTH_TIMEOUT_MS = 20_000;

export interface SignInInput {
  email: string;
  password: string;
  rememberMe: boolean;
}

/** The public demo roles (docs/demo/DEMO_ARCHITECTURE.md). Hosted demo builds only. */
export const demoPersonaSchema = z.object({
  key: z.string(),
  title: z.string(),
  summary: z.string(),
});
export type DemoPersona = z.infer<typeof demoPersonaSchema>;
const demoConfigSchema = z.object({
  enabled: z.literal(true),
  personas: z.array(demoPersonaSchema),
});

export interface AuthApi {
  login(input: SignInInput): Promise<Credentials>;
  /** Hosted demo only: the roles a visitor may enter as. */
  demoPersonas(): Promise<DemoPersona[]>;
  /** Hosted demo only: a session for one seeded role, without a password. */
  enterDemo(persona: string): Promise<Credentials>;
  refresh(): Promise<Credentials>;
  logout(): Promise<void>;
  /** Resolves for every well-formed request, whether or not the account exists. */
  forgotPassword(email: string): Promise<void>;
  /** Reset and activation. Success never signs anyone in. */
  resetPassword(token: string, newPassword: string): Promise<void>;
}

const emptySchema = z.object({});

export function createAuthApi(transport: ApiClient, timeoutMs = AUTH_TIMEOUT_MS): AuthApi {
  async function post<T>(path: `/auth/${string}`, options: RequestOptions<T>): Promise<T> {
    const abort = new AbortController();
    const timer = setTimeout(() => {
      abort.abort();
    }, timeoutMs);
    try {
      return await transport.request(path, { ...options, method: 'POST', signal: abort.signal });
    } catch (error) {
      if (!abort.signal.aborted) throw error;
      throw new ApiError(0, 'NETWORK_ERROR', 'The server did not answer in time.');
    } finally {
      clearTimeout(timer);
    }
  }

  /** The routes that read or set the refresh cookie and require the CSRF header. */
  const cookieRoute = <T>(schema: z.ZodType<T>) => ({
    schema,
    headers: CSRF_HEADERS,
    credentials: 'include' as const,
  });

  return {
    login: ({ email, password, rememberMe }) =>
      post('/auth/login', {
        ...cookieRoute(credentialsSchema),
        body: { email, password, rememberMe },
      }),
    demoPersonas: async () => {
      const config = await transport.request('/demo/config', {
        schema: demoConfigSchema,
        credentials: 'omit',
      });
      return config.personas;
    },
    enterDemo: (persona) =>
      transport.request('/demo/session', {
        ...cookieRoute(credentialsSchema),
        method: 'POST',
        body: { persona },
      }),
    refresh: () => post('/auth/refresh', cookieRoute(credentialsSchema)),
    logout: async () => {
      await post('/auth/logout', cookieRoute(emptySchema));
    },
    forgotPassword: async (email) => {
      await post('/auth/forgot-password', {
        schema: emptySchema,
        body: { email },
        credentials: 'omit',
      });
    },
    resetPassword: async (token, newPassword) => {
      await post('/auth/reset-password', {
        schema: emptySchema,
        body: { token, newPassword },
        credentials: 'omit',
      });
    },
  };
}
