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
    // Refresh, logout, login, three self-service routes, and the two fixtures.
    expect(guarded).toHaveLength(8);

    for (const { method, path, access } of guarded) {
      const isBearer = access.kind === 'authenticated' || access.kind === 'permissions';
      const send = { get: 'get', post: 'post', patch: 'patch' } as const;
      if (method !== 'get' && method !== 'post' && method !== 'patch') {
        throw new Error('Add the method to this test.');
      }
      const response = await request(app)[send[method]](`/api/v1${path}`);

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
