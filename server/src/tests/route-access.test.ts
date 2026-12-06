/** T-SEC-08: every route is declared, and no protected route answers without access. */
import express, { Router } from 'express';
import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { requirePermissions } from '../middlewares/authorize.js';
import { errorHandler } from '../middlewares/error-handler.js';
import { createLogger } from '../shared/logger.js';
import { allowMiddleware, declareAccess, PUBLIC_ACCESS } from '../shared/route-access.js';
import { errorOf, FIXTURE_ROUTES } from './support/auth-requests.js';
import { inspectRoutes } from './support/route-walker.js';
import { buildTestApp } from './test-app.js';

const names = (app: express.Express) =>
  inspectRoutes(app).routes.map(({ method, path, access }) => `${method} ${path} ${access.kind}`);

describe('T-SEC-08 route declarations', () => {
  /** Written by hand: a new route must be added here deliberately. */
  const SERVER_ROUTES = [
    'get /health public',
    'post /auth/login public',
    'post /auth/refresh cookie',
    'post /auth/logout cookie',
    'get /auth/me authenticated',
    'patch /auth/me authenticated',
    'post /auth/forgot-password public',
    'post /auth/reset-password public',
    'post /auth/change-password authenticated',
    'get /customers permissions',
    'post /customers permissions',
    'get /customers/:id permissions',
    'patch /customers/:id/status permissions',
    'patch /customers/:id permissions',
    'get /customers/:id/accounts permissions',
    'get /accounts permissions',
    'post /accounts permissions',
    'get /accounts/:id permissions',
    'post /accounts/:id/freeze permissions',
    'post /accounts/:id/unfreeze permissions',
    'post /accounts/:id/close permissions',
    'get /accounts/:id/transactions permissions',
    // Stage 08: API-15, 23 to 27, and the financial operations API-51 to 55 (FD-01),
    // which require the operation's permission or ownership in the service (FD-03).
    'get /customers/:id/transactions permissions',
    'get /transactions permissions',
    'post /transactions/deposit permissions',
    'post /transactions/withdraw permissions',
    'post /transactions/transfer permissions',
    'post /transactions/operations authenticated',
    'get /transactions/operations/pending authenticated',
    'post /transactions/operations/cancel authenticated',
    'post /transactions/operations/:id/execute authenticated',
    'post /transactions/operations/:id/cancel authenticated',
    'get /transactions/:id permissions',
    'get /employees permissions',
    'get /employees/:id permissions',
    'post /employees permissions',
    'patch /employees/:id/status permissions',
    'patch /employees/:id/role permissions',
    'patch /employees/:id permissions',
    // Two modes with two keys: the handler requires the mode's key (API-34).
    'get /roles authenticated',
    'get /roles/permissions permissions',
    'get /roles/:id permissions',
    'post /roles permissions',
    'patch /roles/:id permissions',
    'delete /roles/:id permissions',
    // Stage 09: API-40 to 46 (dashboard.view, with transactions.view for 41 and 42;
    // reports.view for the reports).
    // Stage 10: API-47 (auditLogs.view), API-48 (authentication only), API-49 (settings.manage).
    'get /audit-logs permissions',
    'get /settings authenticated',
    'patch /settings permissions',
    'get /dashboard/summary permissions',
    'get /dashboard/activity permissions',
    'get /dashboard/recent-transactions permissions',
    'get /reports/financial permissions',
    'get /reports/customers permissions',
    'get /reports/accounts permissions',
    'get /reports/employees permissions',
  ];
  const DOCUMENTATION_ROUTES = ['get /api/openapi.json public', 'get /api/docs public'];

  it.each(['development', 'test'])('declares every route in %s mode', (mode) => {
    const { app } = buildTestApp({ NODE_ENV: mode });

    expect(inspectRoutes(app).undeclared).toStrictEqual([]);
    expect(names(app).sort()).toStrictEqual([...SERVER_ROUTES, ...DOCUMENTATION_ROUTES].sort());
  });

  it('declares every route in production, without documentation or test routes', () => {
    const { app } = buildTestApp({ NODE_ENV: 'production' });

    expect(inspectRoutes(app).undeclared).toStrictEqual([]);
    expect(names(app).sort()).toStrictEqual([...SERVER_ROUTES].sort());
  });

  it('checks the CSRF flag of the session-creating route', () => {
    const login = inspectRoutes(buildTestApp().app).routes.find((r) => r.path === '/auth/login');

    expect(login?.access).toStrictEqual({ kind: 'public', csrf: true });
  });

  const answer: express.RequestHandler = (_req, res) => void res.end();

  it.each<[string, (app: express.Express) => void]>([
    ['a route without a declaration', (app) => void app.get('/open', answer)],
    [
      'a route inside a nested router',
      (app) => {
        const outer = Router();
        const inner = Router();
        inner.post('/open', answer);
        outer.use('/inner', inner);
        app.use('/outer', outer);
      },
    ],
    ['a mounted handler', (app) => void app.use('/open', answer)],
    ['a mounted application', (app) => void app.use('/open', express())],
    ['a handler for every method', (app) => void app.route('/open').all(answer)],
    [
      'a second method on a declared path',
      (app) => void app.route('/open').get(declareAccess(PUBLIC_ACCESS), answer).post(answer),
    ],
    [
      'a declaration after the handler',
      (app) => void app.get('/open', answer, declareAccess(PUBLIC_ACCESS)),
    ],
  ])('detects %s', (_label, add) => {
    const app = express();
    app.use(
      allowMiddleware((_req, _res, next) => {
        next();
      }),
    );
    add(app);

    expect(inspectRoutes(app).undeclared).toHaveLength(1);
  });

  it('declares the access of routes added through the registry', () => {
    const { app } = buildTestApp({}, { additionalRoutes: FIXTURE_ROUTES });

    expect(inspectRoutes(app).undeclared).toStrictEqual([]);
    expect(names(app)).toContain('get /fixture/accounts permissions');
  });

  it('denies every Bearer route without a token, and every cookie route without CSRF', async () => {
    const { app } = buildTestApp({}, { additionalRoutes: FIXTURE_ROUTES });
    const guarded = inspectRoutes(app).routes.filter(
      ({ access }) => access.kind !== 'public' || access.csrf,
    );
    // Refresh, logout, login, three self-service routes, 5 customer routes (API-09 to 13),
    // 8 account routes (API-14, 16 to 22), 11 transaction routes (API-15, 23 to 27,
    // 51 to 55), 12 administration routes (API-28 to 39), 7 dashboard and report routes
    // (API-40 to 46), 3 audit and settings routes (API-47 to 49), and the two fixtures.
    expect(guarded).toHaveLength(54);

    for (const { method, path, access } of guarded) {
      const isBearer = access.kind === 'authenticated' || access.kind === 'permissions';
      const send = { get: 'get', post: 'post', patch: 'patch', delete: 'delete' } as const;
      if (method !== 'get' && method !== 'post' && method !== 'patch' && method !== 'delete') {
        throw new Error('Add the method to this test.');
      }
      // A parameterized path is requested with a syntactically valid identifier.
      const concrete = path.replace(':id', '0123456789abcdef01234567');
      const response = await request(app)[send[method]](`/api/v1${concrete}`);

      expect(response.status, path).toBe(isBearer ? 401 : 403);
      expect(errorOf(response).code, path).toBe(isBearer ? 'UNAUTHENTICATED' : 'CSRF_REJECTED');
    }
  });

  it('lets no request through a permission guard without an authenticated employee', async () => {
    const app = express();
    let reached = false;
    app.get('/guarded', requirePermissions('roles.view'), (_req, res) => {
      reached = true;
      res.end();
    });
    app.use(errorHandler(createLogger('silent')));

    expect((await request(app).get('/guarded')).status).toBe(500);
    expect(reached).toBe(false);
  });
});
