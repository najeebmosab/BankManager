/**
 * A listening application on the real replica set, with an adjustable clock, synthetic
 * employees and roles, and readers for the stored state.
 */
import { once } from 'node:events';
import type { Server } from 'node:http';
import { randomBytes } from 'node:crypto';
import { createApp } from '../../../app.js';
import { parseEnv } from '../../../config/env.js';
import { DEFAULT_RATE_LIMITS, type RateLimitSettings } from '../../../middlewares/rate-limit.js';
import type { AuthDependencies } from '../../../modules/auth/dependencies.js';
import {
  PERMISSION_CATALOG,
  type PermissionKey,
} from '../../../modules/roles/permission-catalog.js';
import { createLogger } from '../../../shared/logger.js';
import { Types } from '../../../shared/odm.js';
import { buildTestAuth, createClock } from '../../support/auth-app.js';
import { authClient, cookieOf, FIXTURE_ROUTES } from '../../support/auth-requests.js';
import { TEST_ORIGIN } from '../../test-app.js';
import { employeeDocument, newId, type ObjectId, roleDocument } from './fixtures.js';
import { rawCollection, type TestDatabase } from './harness.js';

/** High enough never to interfere with a test that is not about limits. */
export const OPEN_LIMITS: RateLimitSettings = {
  ...DEFAULT_RATE_LIMITS,
  loginPerIpAndEmail: 10_000,
  loginPerIp: 10_000,
  forgotPasswordPerIpAndEmail: 10_000,
  forgotPasswordPerIp: 10_000,
  resetPasswordPerIp: 10_000,
  logoutPerIp: 10_000,
  expiredTokenPerIp: 10_000,
  changePasswordPerEmployee: 10_000,
  refreshPerSession: 10_000,
  refreshPerIp: 10_000,
  authenticatedPerEmployee: 10_000,
  otherPerIp: 10_000,
};

export const PASSWORD = `Synthetic ${randomBytes(18).toString('base64url')}`;

export async function startAuthApp({
  rateLimits = OPEN_LIMITS,
  env = {},
  wrap = (auth: AuthDependencies) => auth,
}: {
  readonly rateLimits?: RateLimitSettings;
  readonly env?: Record<string, string>;
  /** Lets a test observe or delay one dependency. */
  readonly wrap?: (auth: AuthDependencies) => AuthDependencies;
} = {}) {
  const clock = createClock();
  const built = await buildTestAuth({ env, now: clock.now, rateLimits });
  const auth = wrap(built.auth);
  const logLines: string[] = [];
  const logger = createLogger('debug', (line) => logLines.push(line));
  const config = parseEnv({ NODE_ENV: 'test', CLIENT_ORIGIN: TEST_ORIGIN });
  const server: Server = createApp(config, logger, {
    auth,
    additionalRoutes: FIXTURE_ROUTES,
  }).listen(0, '127.0.0.1');
  await once(server, 'listening');
  const client = authClient(server);

  return {
    clock,
    auth,
    /** What the application asked to be mailed, unless the mail sender was replaced. */
    sentMail: built.sentMail,
    logLines,
    client,
    server,
    /** Signs in and returns the two credentials; fails the test if it is refused. */
    async signIn(email: string, { rememberMe = false, cookie = '' } = {}) {
      const response = await client.login(
        { email, password: PASSWORD, rememberMe },
        cookie === '' ? undefined : cookie,
      );
      if (response.status !== 200) throw new Error(`Sign-in answered ${String(response.status)}.`);
      const { data } = response.body as { data: { accessToken: string; user: { id: string } } };
      const refreshCookie = cookieOf(response);
      const sessionId = refreshCookie.split('=')[1]?.split('.')[0] ?? '';
      return { response, accessToken: data.accessToken, cookie: refreshCookie, sessionId };
    },
    close(): void {
      server.closeAllConnections();
      server.close();
    },
  };
}

export type AuthApp = Awaited<ReturnType<typeof startAuthApp>>;

/** Synthetic permissions, roles, and employees, written as the database stores them. */
export function authData(database: TestDatabase) {
  const raw = (name: string) => rawCollection(database.owner(), name);
  const permissionIds = new Map<PermissionKey, ObjectId>();

  return {
    raw,
    async reset(): Promise<void> {
      await database.clean();
      permissionIds.clear();
      const documents = PERMISSION_CATALOG.map((permission) => ({
        _id: newId(),
        ...permission,
      }));
      for (const { _id, key } of documents) permissionIds.set(key, _id);
      await raw('permissions').insertMany(documents);
    },
    ids(keys: readonly PermissionKey[]): ObjectId[] {
      return keys.map((key) => permissionIds.get(key) ?? newId());
    },
    async role(keys: readonly PermissionKey[] = ['customers.view', 'accounts.view']) {
      const role = roleDocument({ permissionIds: this.ids(keys) });
      await raw('roles').insertOne(role);
      return role;
    },
    /** An active, activated employee who signs in with `PASSWORD`. */
    async employee(app: AuthApp, changes: Record<string, unknown> = {}) {
      const roleId = changes['roleId'] ?? (await this.role())._id;
      const employee = employeeDocument({
        passwordHash: await app.auth.passwords.hash(PASSWORD),
        activatedAt: new Date('2026-01-15T10:00:00.000Z'),
        ...changes,
        roleId,
      });
      await raw('employees').insertOne(employee);
      return employee;
    },
    session: (id: string) => raw('sessions').findOne({ _id: new Types.ObjectId(id) }),
    sessions: () => raw('sessions').find().toArray(),
    audits: (action?: string) =>
      raw('auditLogs')
        .find(action === undefined ? {} : { action })
        .toArray(),
    /** Everything the authentication routes may write. */
    async snapshot() {
      const read = (name: string) =>
        raw(name)
          .find({}, { sort: { _id: 1 } })
          .toArray();
      return {
        employees: await read('employees'),
        sessions: await read('sessions'),
        auditLogs: await read('auditLogs'),
      };
    },
  };
}
