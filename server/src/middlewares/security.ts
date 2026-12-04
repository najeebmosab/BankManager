import cors from 'cors';
import type { RequestHandler } from 'express';
import helmet from 'helmet';
import type { AppConfig } from '../config/env.js';
import { REQUEST_ID_HEADER } from './request-id.js';

/** The API returns data only, so its policy allows no content at all. */
export function securityHeaders(config: AppConfig): RequestHandler {
  return helmet({
    contentSecurityPolicy: {
      useDefaults: false,
      directives: {
        defaultSrc: ["'none'"],
        baseUri: ["'none'"],
        formAction: ["'none'"],
        frameAncestors: ["'none'"],
      },
    },
    // HSTS is meaningful only for the HTTPS deployments required in production.
    strictTransportSecurity: config.nodeEnv === 'production',
    referrerPolicy: { policy: 'no-referrer' },
    xFrameOptions: { action: 'deny' },
  });
}

/** Explicit single-origin allowlist; never a wildcard or a reflected origin. */
export function corsPolicy(config: AppConfig): RequestHandler {
  return cors({
    origin: [config.clientOrigin],
    credentials: true,
    // The replay marker of a financial answer (10 §6, OI-24).
    exposedHeaders: [REQUEST_ID_HEADER, 'Idempotent-Replayed'],
  });
}
