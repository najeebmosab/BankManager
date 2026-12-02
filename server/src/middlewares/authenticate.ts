/**
 * Authentication of a Bearer request (11, section 3): the token, then, for every
 * request, the session, its owner, the employee, and the role's permissions. A session
 * found to have ended is remembered, so that repeating its token reads nothing.
 */
import type { RequestHandler } from 'express';
import { createEndedSessions } from '../modules/auth/ended-sessions.js';
import { loadActor } from '../modules/auth/identity.js';
import { AppError, sessionRevoked, unauthenticated } from '../shared/errors.js';

export function authenticate({ now }: { readonly now: () => Date }): RequestHandler {
  const ended = createEndedSessions();

  return async (_req, res, next) => {
    // Verified by the address stage. Without a result the request is denied.
    const verification = res.locals.accessVerification;
    if (verification?.status === 'expired') {
      throw new AppError(401, 'TOKEN_EXPIRED', 'The access token has expired.');
    }
    if (verification?.status !== 'valid') throw unauthenticated();

    const actor = await loadActor(verification.claims, now(), ended);
    // An unauthenticated outcome, which the address limit counts on the way out.
    if (actor === undefined) throw sessionRevoked();
    res.locals.actor = actor;
    next();
  };
}
