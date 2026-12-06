/**
 * The first limit stage (D1): by address and path, before anything reads a body, so
 * that refused bodies are limited too. A route with its own row in 11, section 11 uses
 * that limit. Every other unauthenticated outcome counts against the "other" limit.
 *
 * For a Bearer route the access token's signature and claims are checked here: a
 * request without a valid one counts, and a valid one is not limited by address on
 * arrival, because a branch may share one. If the request then ends without a verified
 * usable session, wherever it was refused, `limitUnverifiedBearer` counts it. A
 * genuine token that has only expired is ordinary traffic that leads to a renewal: it
 * has its own, higher limit, so that unrelated refusals cannot block renewal.
 *
 * Requests of other websites are refused before any counter (M-1), so that a page
 * opened in a branch cannot use up the limits of the address it shares:
 * - a request that the browser itself marks as coming from another site, on any path,
 *   unless its `Origin` is the client origin;
 * - without that mark (a browser that sends no fetch metadata), a request whose
 *   `Origin` is present and is not the client origin;
 * - on an unauthenticated route that changes state, any request whose `Origin` is not
 *   exactly the client origin.
 * A client that is not a browser can set both headers; it is counted like any other.
 */
import { type ErrorRequestHandler, type Request, type RequestHandler, Router } from 'express';
import type { AccessTokenService } from '../modules/auth/access-token.js';
import { csrfRejection } from './csrf.js';
import { toAppError } from './error-handler.js';
import type { RateLimiters } from './rate-limit.js';
import type { ApiRoute } from './route-registry.js';

export type IpRule = NonNullable<ApiRoute['ipLimit']> | 'bearer';

const BEARER = /^Bearer +([A-Za-z0-9._~+/-]+=*)$/i;

function ruleOf({ ipLimit, access }: ApiRoute): IpRule | undefined {
  if (ipLimit !== undefined) return ipLimit;
  return access.kind === 'authenticated' || access.kind === 'permissions' ? 'bearer' : undefined;
}

/**
 * The second part of the first stage, before the error handler: a request whose token
 * is signed but that was refused before authentication, or by it, counts against the
 * "other" limit. A request of a verified employee never does, and neither does a server
 * failure: an outage must not use up the limit of a shared address (S4-11).
 */
export function limitUnverifiedBearer(limiters: RateLimiters): ErrorRequestHandler {
  return (error: unknown, req, res, next) => {
    const isUnverified =
      res.locals.accessVerification?.status === 'valid' && res.locals.actor === undefined;
    const status = toAppError(error)?.status;
    const isRefusal = status !== undefined && status < 500;
    if (!isUnverified || !isRefusal || res.headersSent) {
      next(error);
      return;
    }
    void limiters.otherByIp(req, res, (limited?: unknown) => {
      next(limited ?? error);
    });
  };
}

/** An unauthenticated route that changes state is for the client application only. */
function isClientOnly({ method, access }: ApiRoute): boolean {
  return method !== 'get' && (access.kind === 'public' || access.kind === 'cookie');
}

/**
 * A request of another website, for a request whose `Origin` is not the client origin.
 * `Sec-Fetch-Site` is set by the browser; a page cannot set or remove it. Where it is
 * absent, an `Origin` can only name another site.
 */
function isFromElsewhere({ headers }: Request): boolean {
  const site = headers['sec-fetch-site'];
  if (site === undefined) return headers.origin !== undefined;
  return site === 'cross-site' || site === 'same-site';
}

export function ipRateLimits({
  clientOrigin,
  basePath,
  routes,
  limiters,
  accessTokens,
}: {
  readonly clientOrigin: string;
  readonly basePath: string;
  readonly routes: readonly ApiRoute[];
  readonly limiters: RateLimiters;
  readonly accessTokens: AccessTokenService;
}): RequestHandler {
  const byRule: Readonly<Record<NonNullable<ApiRoute['ipLimit']>, RequestHandler>> = {
    login: limiters.loginByIp,
    demoEntry: limiters.demoEntryByIp,
    refresh: limiters.refreshByIp,
    logout: limiters.logoutByIp,
    forgotPassword: limiters.forgotPasswordByIp,
    resetPassword: limiters.resetPasswordByIp,
  };

  // Express's own matching, so a spelling that reaches a route cannot miss its limit.
  const matcher = Router();
  for (const route of routes) {
    matcher[route.method](`${basePath}${route.path}`, (_req, res, next) => {
      res.locals.ipRule = ruleOf(route);
      res.locals.isClientOnly = isClientOnly(route);
      next('router');
    });
  }

  return (req, res, next) => {
    const isClientOrigin = req.headers.origin === clientOrigin;
    if (!isClientOrigin && isFromElsewhere(req)) {
      next(csrfRejection());
      return;
    }
    const limitAsOther = () => void limiters.otherByIp(req, res, next);

    matcher(req, res, (matchError?: unknown) => {
      // A path that cannot be decoded is still counted before it is refused.
      if (matchError !== undefined && matchError !== null) {
        void limiters.otherByIp(req, res, (error?: unknown) => {
          next(error ?? matchError);
        });
        return;
      }
      if (res.locals.isClientOnly === true && !isClientOrigin) {
        next(csrfRejection());
        return;
      }
      const rule = res.locals.ipRule;
      if (rule === undefined) {
        limitAsOther();
        return;
      }
      if (rule !== 'bearer') {
        void byRule[rule](req, res, next);
        return;
      }
      const token = BEARER.exec(req.headers.authorization ?? '')?.[1];
      const verification =
        token === undefined
          ? Promise.resolve({ status: 'invalid' } as const)
          : accessTokens.verify(token);
      verification.then((result) => {
        res.locals.accessVerification = result;
        if (result.status === 'valid') next();
        else if (result.status === 'expired') void limiters.expiredTokenByIp(req, res, next);
        else limitAsOther();
      }, next);
    });
  };
}
