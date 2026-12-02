import type { RequestHandler } from 'express';

/** Authentication and authenticated responses are never cached (11, section 10). */
export const noStore: RequestHandler = (_req, res, next) => {
  res.setHeader('Cache-Control', 'no-store');
  next();
};
