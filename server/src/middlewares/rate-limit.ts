/**
 * The limits of 11, section 11 (OI-09, S4-11). In memory and per application instance,
 * so counters reset on restart. Proxy headers are not trusted: the address is that of
 * the connection. Keys use only verified identity.
 */
import { createHash } from 'node:crypto';
import type { Request, Response } from 'express';
import { ipKeyGenerator, type Options, rateLimit } from 'express-rate-limit';
import { normalizeEmail } from '../modules/auth/auth.schemas.js';
import { requireActor } from '../modules/auth/identity.js';
import { AppError } from '../shared/errors.js';
import type { Logger } from '../shared/logger.js';

export interface RateLimitSettings {
  readonly windowMs: number;
  readonly loginPerIpAndEmail: number;
  readonly loginPerIp: number;
  /** Hosted demo persona entries per address; every entry counts, successful or not. */
  readonly demoEntryPerIp?: number;
  readonly forgotPasswordPerIpAndEmail: number;
  readonly forgotPasswordPerIp: number;
  readonly resetPasswordPerIp: number;
  readonly changePasswordPerEmployee: number;
  readonly refreshPerSession: number;
  readonly refreshPerIp: number;
  readonly logoutPerIp: number;
  readonly expiredTokenPerIp: number;
  readonly authenticatedPerEmployee: number;
  readonly otherPerIp: number;
}

export const DEFAULT_RATE_LIMITS: RateLimitSettings = {
  windowMs: 15 * 60 * 1000,
  loginPerIpAndEmail: 5,
  loginPerIp: 100,
  forgotPasswordPerIpAndEmail: 3,
  forgotPasswordPerIp: 30,
  resetPasswordPerIp: 50,
  changePasswordPerEmployee: 5,
  refreshPerSession: 60,
  refreshPerIp: 1000,
  logoutPerIp: 300,
  expiredTokenPerIp: 1000,
  authenticatedPerEmployee: 1000,
  otherPerIp: 300,
};

/**
 * S4-11: a failed sign-in is a 400 or 401 response. Everything else is taken back from
 * the count when the response is sent, and a request in flight counts until then. The
 * library's own default would count every status from 400.
 */
export const SIGN_IN_COUNTING = {
  skipSuccessfulRequests: true,
  requestWasSuccessful: (_req: Request, res: Response) =>
    res.statusCode !== 400 && res.statusCode !== 401,
} as const;

function submittedEmail(body: unknown): string | undefined {
  if (typeof body !== 'object' || body === null || !('email' in body)) return undefined;
  return typeof body.email === 'string' ? body.email : undefined;
}

export function createRateLimiters(settings: RateLimitSettings, logger: Logger) {
  // The library's messages are not forwarded: only the kind and its fixed code.
  const report = (error: unknown) => {
    logger.warn('rate limiter report', {
      errorName: error instanceof Error ? error.name : typeof error,
      code:
        error instanceof Error && 'code' in error && typeof error.code === 'string'
          ? error.code
          : undefined,
    });
  };
  const limiter = (limit: number, options: Partial<Options> = {}) =>
    rateLimit({
      windowMs: settings.windowMs,
      limit,
      standardHeaders: false,
      legacyHeaders: false,
      // IPv6 addresses are grouped by the library's subnet.
      keyGenerator: (req) => ipKeyGenerator(req.ip ?? ''),
      handler: (_req, _res, next) => {
        next(new AppError(429, 'RATE_LIMITED', 'Too many requests. Try again later.'));
      },
      logger: { error: report, warn: report },
      // A forwarding header is ignored on purpose, so it is not a misconfiguration.
      validate: { xForwardedForHeader: false, forwardedHeader: false },
      ...options,
    });

  /** Needs a parsed body. Without a string email only the address limit applies. */
  const byAddressAndEmail = (limit: number, options: Partial<Options> = {}) =>
    limiter(limit, {
      ...options,
      skip: (req) => submittedEmail(req.body) === undefined,
      keyGenerator: (req) => {
        const email = normalizeEmail(submittedEmail(req.body) ?? '');
        const digest = createHash('sha256').update(email).digest('hex');
        return `${ipKeyGenerator(req.ip ?? '')}|${digest}`;
      },
    });

  /** Only behind `authenticate`. */
  const byEmployee = (limit: number) =>
    limiter(limit, {
      keyGenerator: (_req, res) => requireActor(res).employee._id.toString(),
    });

  return {
    loginByIp: limiter(settings.loginPerIp, SIGN_IN_COUNTING),
    demoEntryByIp: limiter(settings.demoEntryPerIp ?? 20),
    loginByIpAndEmail: byAddressAndEmail(settings.loginPerIpAndEmail, SIGN_IN_COUNTING),
    forgotPasswordByIp: limiter(settings.forgotPasswordPerIp),
    forgotPasswordByIpAndEmail: byAddressAndEmail(settings.forgotPasswordPerIpAndEmail),
    resetPasswordByIp: limiter(settings.resetPasswordPerIp),
    refreshByIp: limiter(settings.refreshPerIp),
    logoutByIp: limiter(settings.logoutPerIp),
    /** Genuine access tokens that have only expired. */
    expiredTokenByIp: limiter(settings.expiredTokenPerIp),
    /** After the refresh token's MAC is verified. */
    refreshBySession: limiter(settings.refreshPerSession, {
      skip: (_req, res) => res.locals.refreshToken === undefined,
      keyGenerator: (_req, res) => res.locals.refreshToken?.sessionId ?? '',
    }),
    authenticatedByEmployee: byEmployee(settings.authenticatedPerEmployee),
    changePasswordByEmployee: byEmployee(settings.changePasswordPerEmployee),
    otherByIp: limiter(settings.otherPerIp),
  };
}

export type RateLimiters = ReturnType<typeof createRateLimiters>;
