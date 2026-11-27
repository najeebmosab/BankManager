import type { RequestHandler } from 'express';
import type { Logger } from '../shared/logger.js';

export function requestLogger(logger: Logger): RequestHandler {
  return (req, res, next) => {
    const startedAt = performance.now();
    // Only the pathname: a query string may carry personal data, and an absolute-form
    // request target may carry credentials. Read before any router rewrites it.
    const { path } = req;

    // `close` also fires when the client disconnects before the response is sent.
    res.on('close', () => {
      logger.info(res.writableFinished ? 'request completed' : 'request aborted', {
        requestId: res.locals.requestId,
        method: req.method,
        path,
        status: res.statusCode,
        durationMs: Math.round(performance.now() - startedAt),
      });
    });
    next();
  };
}
