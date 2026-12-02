/** HTTP handling of API-01 to 03: validation, cookie, and response shape. */
import type { Request, RequestHandler, Response } from 'express';
import { sendSuccess } from '../../shared/envelope.js';
import { parseInput } from '../../shared/validation.js';
import { emptyBodySchema, emptyQuerySchema, loginBodySchema } from './auth.schemas.js';
import type { AuthService, Credentials } from './auth.service.js';
import type { AuthDependencies } from './dependencies.js';

export function createAuthController(
  service: AuthService,
  { refreshCookie, refreshTokens, now }: AuthDependencies,
) {
  /** The presented token if its MAC is genuine. No database is read. */
  const presentedToken = (req: Request) => {
    const value = refreshCookie.read(req.headers.cookie);
    return value === undefined ? null : refreshTokens.verify(value);
  };

  const sendCredentials = (res: Response, { refresh, ...body }: Credentials) => {
    res.setHeader(
      'Set-Cookie',
      refreshCookie.serialize(refresh.token, {
        rememberMe: refresh.rememberMe,
        expiresAt: refresh.expiresAt,
        now: now(),
      }),
    );
    sendSuccess(res, body);
  };

  /** Runs before the per-session limit, which is keyed on a verified token only. */
  const readRefreshToken: RequestHandler = (req, res, next) => {
    res.locals.refreshToken = presentedToken(req) ?? undefined;
    next();
  };

  const login: RequestHandler = async (req, res) => {
    parseInput(emptyQuerySchema, req.query, 'query');
    const body = parseInput(loginBodySchema, req.body);
    const credentials = await service.signIn({
      ...body,
      presentedSessionId: presentedToken(req)?.sessionId,
      requestId: res.locals.requestId,
    });
    sendCredentials(res, credentials);
  };

  const refresh: RequestHandler = async (req, res) => {
    parseInput(emptyQuerySchema, req.query, 'query');
    parseInput(emptyBodySchema, req.body);
    sendCredentials(
      res,
      await service.refresh(res.locals.refreshToken ?? null, res.locals.requestId),
    );
  };

  const logout: RequestHandler = async (req, res) => {
    // Set first: the browser drops the token whatever happens next.
    res.setHeader('Set-Cookie', refreshCookie.clear());
    parseInput(emptyQuerySchema, req.query, 'query');
    parseInput(emptyBodySchema, req.body);
    await service.logout(presentedToken(req), res.locals.requestId);
    sendSuccess(res, {});
  };

  return { readRefreshToken, login, refresh, logout };
}
