import express, { type Express } from 'express';
import { API_V1_PATH, apiV1Router } from './api-v1.router.js';
import type { AppConfig } from './config/env.js';
import { docsRouter } from './docs/docs.routes.js';
import { errorHandler, routeNotFound } from './middlewares/error-handler.js';
import { requestId } from './middlewares/request-id.js';
import { requestLogger } from './middlewares/request-logger.js';
import { corsPolicy, securityHeaders } from './middlewares/security.js';
import { healthRouter } from './modules/health/health.routes.js';
import type { Logger } from './shared/logger.js';

/** Approved limit (OI-24): 100 KB, that is 102,400 bytes. */
export const JSON_BODY_LIMIT = '100kb';

/** Builds the application without listening or connecting to anything. */
export function createApp(config: AppConfig, logger: Logger): Express {
  const app = express();
  app.disable('x-powered-by');

  // Order follows docs/specifications/06_SYSTEM_ARCHITECTURE.md, section 3.
  app.use(requestId);
  app.use(requestLogger(logger));
  app.use(securityHeaders(config));
  app.use(corsPolicy(config));
  // Compressed bodies are refused: no client sends them, and it keeps the request
  // path away from the runtime's decompressors (for example CVE-2026-111497).
  app.use(express.json({ limit: JSON_BODY_LIMIT, inflate: false }));

  app.use(healthRouter());
  if (config.nodeEnv !== 'production') app.use(docsRouter());
  app.use(API_V1_PATH, apiV1Router());

  app.use(routeNotFound);
  app.use(errorHandler(logger));

  return app;
}
