import { Router } from 'express';
import { sendSuccess } from '../../shared/envelope.js';
import { declareAccess, PUBLIC_ACCESS } from '../../shared/route-access.js';
import type { HealthStatus } from './health.schema.js';

/** API-50: liveness only. It reports nothing about versions, hosts, or dependencies. */
export function healthRouter(): Router {
  const router = Router();

  router.get('/health', declareAccess(PUBLIC_ACCESS), (_req, res) => {
    const status: HealthStatus = { status: 'ok' };
    res.setHeader('Cache-Control', 'no-store');
    sendSuccess(res, status);
  });

  return router;
}
