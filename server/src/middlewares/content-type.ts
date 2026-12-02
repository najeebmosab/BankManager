/**
 * S4-6: a non-empty body that is not `application/json` is refused with 400
 * `MALFORMED_REQUEST`, on every route, before parsing and routing. A request without a
 * body needs no content type.
 */
import type { IncomingMessage, ServerResponse } from 'node:http';
import type { Request, RequestHandler } from 'express';
import { AppError } from '../shared/errors.js';

const refusal = () => new AppError(400, 'MALFORMED_REQUEST', 'The request could not be processed.');

/**
 * A chunked body declares no length, so it is empty only if it ends without data.
 * `done` receives a refusal at the first byte, or when the body never completes.
 */
function expectEmptyBody(req: Request, done: (error?: AppError) => void): void {
  const finish = (error?: AppError) => {
    req.off('data', onData).off('end', onEnd).off('error', onFailure).off('close', onFailure);
    done(error);
  };
  const onData = (chunk: Buffer) => {
    if (chunk.length === 0) return;
    finish(refusal());
    // Discard the rest, so that the connection is not left blocked.
    req.resume();
  };
  const onEnd = () => {
    finish();
  };
  const onFailure = () => {
    finish(refusal());
  };
  req.on('data', onData).on('end', onEnd).on('error', onFailure).on('close', onFailure);
}

export const requireJsonBody: RequestHandler = (req, _res, next) => {
  const isChunked = req.headers['transfer-encoding'] !== undefined;
  const hasDeclaredBody = Number(req.headers['content-length'] ?? 0) > 0;

  // `req.is` is the parser's own type check, so a body cannot pass here and be skipped.
  if ((!isChunked && !hasDeclaredBody) || typeof req.is('application/json') === 'string') {
    next();
  } else if (!isChunked) {
    next(refusal());
  } else {
    expectEmptyBody(req, next);
  }
};

/**
 * 10, section 1: JSON is UTF-8. The parser would also decode UTF-16 and UTF-32. Used as
 * its `verify` step, which receives the charset that the parser is about to use.
 */
export function requireUtf8(
  _req: IncomingMessage,
  _res: ServerResponse,
  body: Buffer,
  encoding: string,
): void {
  if (body.length > 0 && encoding.toLowerCase() !== 'utf-8') throw refusal();
}
