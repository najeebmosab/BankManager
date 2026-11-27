import { randomUUID } from 'node:crypto';
import type { RequestHandler } from 'express';

export const REQUEST_ID_HEADER = 'X-Request-Id';

/** Assigns a server-generated identifier. Client-supplied values are ignored. */
export const requestId: RequestHandler = (_req, res, next) => {
  const id = `req_${randomUUID()}`;
  res.locals.requestId = id;
  res.setHeader(REQUEST_ID_HEADER, id);
  next();
};
