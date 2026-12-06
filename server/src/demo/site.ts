/**
 * Same-origin hosting of the built client for the demo profile (docs/demo/DEMO_ARCHITECTURE.md):
 * HTTPS enforcement behind the host's proxy, the single-page application with its own
 * content policy, and the route fallback. The API keeps its own, stricter policy.
 */
import { existsSync } from 'node:fs';
import path from 'node:path';
import express, { type RequestHandler } from 'express';
import helmet from 'helmet';
import type { AppConfig } from '../config/env.js';
import { REPOSITORY_ROOT } from '../config/local-files.js';

export const CLIENT_DIST = path.join(REPOSITORY_ROOT, 'client', 'dist');
const API_PREFIXES = ['/api/', '/health'] as const;
const isApiPath = (url: string) =>
  API_PREFIXES.some((prefix) => url === prefix.replace(/\/$/, '') || url.startsWith(prefix));

/**
 * Behind the host's TLS proxy `req.secure` is true only when the proxy says so and the
 * hop count is trusted. Reads are redirected to the configured origin (never a header
 * value); anything else is refused. The health check is exempt: the host probes it
 * from inside its network.
 */
export function requireHttps(config: AppConfig): RequestHandler {
  return (req, res, next) => {
    if (req.secure || req.path === '/health') {
      next();
      return;
    }
    if (req.method === 'GET' || req.method === 'HEAD') {
      res.redirect(308, `${config.clientOrigin}${req.originalUrl}`);
      return;
    }
    res.status(403).json({ error: { code: 'HTTPS_REQUIRED', message: 'Use https.' } });
  };
}

const sitePolicy = helmet({
  contentSecurityPolicy: {
    useDefaults: false,
    directives: {
      defaultSrc: ["'self'"],
      scriptSrc: ["'self'"],
      // Motion sets inline style attributes; stylesheets still come only from the origin.
      styleSrc: ["'self'"],
      styleSrcAttr: ["'unsafe-inline'"],
      imgSrc: ["'self'", 'data:'],
      fontSrc: ["'self'", 'data:'],
      connectSrc: ["'self'"],
      objectSrc: ["'none'"],
      baseUri: ["'none'"],
      formAction: ["'self'"],
      frameAncestors: ["'none'"],
    },
  },
  referrerPolicy: { policy: 'no-referrer' },
  xFrameOptions: { action: 'deny' },
});

export function clientSiteExists(dist: string = CLIENT_DIST): boolean {
  return existsSync(path.join(dist, 'index.html'));
}

/** Static files (hashed assets cached for a year) and the fallback for client routes. */
export function clientSite(dist: string = CLIENT_DIST): RequestHandler[] {
  const files = express.static(dist, {
    index: false,
    fallthrough: true,
    setHeaders: (res, file) => {
      res.setHeader(
        'Cache-Control',
        file.includes(`${path.sep}assets${path.sep}`)
          ? 'public, max-age=31536000, immutable'
          : 'no-cache',
      );
    },
  });
  const fallback: RequestHandler = (req, res, next) => {
    if ((req.method !== 'GET' && req.method !== 'HEAD') || isApiPath(req.path)) {
      next();
      return;
    }
    res.setHeader('Cache-Control', 'no-cache');
    res.sendFile(path.join(dist, 'index.html'));
  };
  return [
    (req, res, next) => {
      if (isApiPath(req.path)) next();
      else sitePolicy(req, res, next);
    },
    (req, res, next) => {
      if (isApiPath(req.path)) next();
      else files(req, res, next);
    },
    fallback,
  ];
}
