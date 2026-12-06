import express, { type Express } from 'express';
import { API_V1_PATH, apiV1Routes } from './api-v1.router.js';
import type { AppConfig } from './config/env.js';
import { docsRouter } from './docs/docs.routes.js';
import { authenticate } from './middlewares/authenticate.js';
import { requireJsonBody, requireUtf8 } from './middlewares/content-type.js';
import { csrfProtection } from './middlewares/csrf.js';
import { errorHandler, routeNotFound } from './middlewares/error-handler.js';
import { ipRateLimits, limitUnverifiedBearer } from './middlewares/ip-rate-limit.js';
import { noStore } from './middlewares/no-store.js';
import { createRateLimiters } from './middlewares/rate-limit.js';
import { requestId } from './middlewares/request-id.js';
import { requestLogger } from './middlewares/request-logger.js';
import { type ApiRoute, buildRouter } from './middlewares/route-registry.js';
import { corsPolicy, securityHeaders } from './middlewares/security.js';
import type { AuthDependencies } from './modules/auth/dependencies.js';
import { demoRestrictions } from './demo/restrictions.js';
import { clientSite, clientSiteExists, requireHttps } from './demo/site.js';
import { healthRouter } from './modules/health/health.routes.js';
import type { Logger } from './shared/logger.js';
import { allowMiddleware } from './shared/route-access.js';

/** Approved limit (OI-24): 100 KB, that is 102,400 bytes. */
export const JSON_BODY_LIMIT = '100kb';

export interface AppDependencies {
  readonly auth: AuthDependencies;
  /**
   * Further API routes, registered through the same guards. Tests use it for surfaces
   * that do not exist yet; the server passes none.
   */
  readonly additionalRoutes?: readonly ApiRoute[];
}

/** Builds the application without listening or connecting to anything. */
export function createApp(
  config: AppConfig,
  logger: Logger,
  { auth, additionalRoutes = [] }: AppDependencies,
): Express {
  const app = express();
  app.disable('x-powered-by');
  // No proxy is trusted unless the demo profile names the hosting proxy's hop count, so
  // forwarding headers never change the client address anywhere else.
  app.set('trust proxy', config.trustedProxyHops);
  const isDemo = config.deploymentProfile === 'demo';

  // The counters belong to this instance.
  const limiters = createRateLimiters(auth.rateLimits, logger);
  const routes = [...apiV1Routes(auth, limiters, logger), ...additionalRoutes];

  // Order follows docs/specifications/06_SYSTEM_ARCHITECTURE.md, section 3 (D1).
  app.use(allowMiddleware(requestId));
  app.use(allowMiddleware(requestLogger(logger)));
  if (isDemo) {
    app.use(allowMiddleware(requireHttps(config)));
    if (clientSiteExists()) for (const handler of clientSite()) app.use(allowMiddleware(handler));
  }
  app.use(allowMiddleware(securityHeaders(config)));
  app.use(allowMiddleware(corsPolicy(config)));
  app.use(API_V1_PATH, allowMiddleware(noStore));
  // Before anything reads a body, so that refused bodies are limited too.
  app.use(
    allowMiddleware(
      ipRateLimits({
        clientOrigin: config.clientOrigin,
        basePath: API_V1_PATH,
        routes,
        limiters,
        accessTokens: auth.accessTokens,
      }),
    ),
  );
  app.use(allowMiddleware(requireJsonBody));
  // Compressed bodies are refused: no client sends them, and it keeps the request
  // path away from the runtime's decompressors (for example CVE-2026-111497).
  app.use(
    allowMiddleware(express.json({ limit: JSON_BODY_LIMIT, inflate: false, verify: requireUtf8 })),
  );

  app.use(healthRouter());
  if (config.nodeEnv !== 'production') app.use(docsRouter());
  if (isDemo) app.use(API_V1_PATH, allowMiddleware(demoRestrictions()));
  app.use(
    API_V1_PATH,
    buildRouter(routes, {
      csrf: csrfProtection(config.clientOrigin),
      authenticate: authenticate({ now: auth.now }),
      employeeLimit: limiters.authenticatedByEmployee,
    }),
  );

  app.use(allowMiddleware(routeNotFound));
  app.use(limitUnverifiedBearer(limiters));
  app.use(errorHandler(logger));

  return app;
}
