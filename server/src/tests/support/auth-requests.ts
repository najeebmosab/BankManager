/** Requests shaped like the client's, and readers for what comes back. */
import type { Response } from 'supertest';
import request from 'supertest';
import type { ApiRoute } from '../../middlewares/route-registry.js';
import { requireActor } from '../../modules/auth/identity.js';
import { errorResponseSchema } from '../../shared/envelope.js';
import { sendSuccess } from '../../shared/envelope.js';
import { TEST_ORIGIN } from '../test-app.js';

export const CSRF_HEADERS = { Origin: TEST_ORIGIN, 'X-BankManager-CSRF': '1' } as const;

type Target = Parameters<typeof request>[0];

export function authClient(target: Target) {
  const post = (path: string, cookie?: string) => {
    const call = request(target).post(`/api/v1/auth/${path}`).set(CSRF_HEADERS);
    return cookie === undefined ? call : call.set('Cookie', cookie);
  };
  return {
    login: (body?: object, cookie?: string) => {
      const call = post('login', cookie);
      return body === undefined ? call : call.send(body);
    },
    refresh: (cookie?: string) => post('refresh', cookie),
    logout: (cookie?: string) => post('logout', cookie),
    get: (path: string, accessToken?: string) => {
      const call = request(target).get(`/api/v1${path}`);
      return accessToken === undefined ? call : call.set('Authorization', `Bearer ${accessToken}`);
    },
  };
}

/** The `Set-Cookie` values of a response. */
export function setCookies(response: Response): string[] {
  const header: unknown = response.headers['set-cookie'];
  return Array.isArray(header) ? header.map(String) : [];
}

/** The `name=value` pair to send back, from the one cookie that a response sets. */
export function cookieOf(response: Response): string {
  const [cookie, ...others] = setCookies(response);
  const pair = cookie?.split(';')[0];
  if (pair === undefined || others.length > 0) throw new Error('Expected exactly one cookie.');
  return pair;
}

export function errorOf(response: Response) {
  return errorResponseSchema.parse(response.body).error;
}

/** Stand-ins for the protected surfaces that later work packages deliver. */
export const FIXTURE_ROUTES: readonly ApiRoute[] = [
  {
    method: 'get',
    path: '/fixture/signed-in',
    access: { kind: 'authenticated' },
    handlers: [
      (_req, res) => {
        const { sessionId, employee, permissions } = requireActor(res);
        sendSuccess(res, {
          sessionId,
          employeeId: employee._id.toString(),
          permissions: [...permissions],
        });
      },
    ],
  },
  {
    method: 'get',
    path: '/fixture/accounts',
    access: { kind: 'permissions', permissions: ['customers.view', 'accounts.view'] },
    handlers: [
      (_req, res) => {
        sendSuccess(res, {});
      },
    ],
  },
];
