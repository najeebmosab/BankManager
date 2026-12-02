/** HTTP handling of API-04 to 08: validation, cookie, and response shape. */
import type { Request, RequestHandler } from 'express';
import { sendSuccess } from '../../shared/envelope.js';
import { parseInput } from '../../shared/validation.js';
import { toMeDto } from './auth.dto.js';
import {
  changePasswordBodySchema,
  emptyQuerySchema,
  forgotPasswordBodySchema,
  profileBodySchema,
  resetPasswordBodySchema,
} from './auth.schemas.js';
import type { AuthDependencies } from './dependencies.js';
import { requireActor } from './identity.js';
import type { RecoveryService } from './recovery.service.js';
import type { SelfService } from './self-service.js';

/** The one answer of API-06, whatever happens to the request. */
export const RECOVERY_ACCEPTED_MESSAGE = 'If the account exists, instructions have been sent.';

export function createAccountController(
  { recovery, self }: { readonly recovery: RecoveryService; readonly self: SelfService },
  { refreshCookie }: AuthDependencies,
) {
  const withoutQuery = (req: Request) => parseInput(emptyQuerySchema, req.query, 'query');

  const me: RequestHandler = (req, res) => {
    withoutQuery(req);
    const { employee, authority } = requireActor(res);
    sendSuccess(res, toMeDto(employee, authority));
  };

  const updateProfile: RequestHandler = async (req, res) => {
    withoutQuery(req);
    const changes = parseInput(profileBodySchema, req.body);
    sendSuccess(res, await self.updateProfile(requireActor(res), changes, res.locals.requestId));
  };

  const forgotPassword: RequestHandler = (req, res) => {
    withoutQuery(req);
    const { email } = parseInput(forgotPasswordBodySchema, req.body);
    sendSuccess(res, { message: RECOVERY_ACCEPTED_MESSAGE }, 202);
    recovery.requestRecovery(email, res.locals.requestId);
  };

  const resetPassword: RequestHandler = async (req, res) => {
    withoutQuery(req);
    const { token, newPassword } = parseInput(resetPasswordBodySchema, req.body);
    await recovery.resetPassword(token, newPassword, res.locals.requestId);
    sendSuccess(res, {});
  };

  const changePassword: RequestHandler = async (req, res) => {
    withoutQuery(req);
    const body = parseInput(changePasswordBodySchema, req.body);
    await self.changePassword(requireActor(res), body, res.locals.requestId);
    // Only after success: a refused change keeps the session and its cookie.
    res.setHeader('Set-Cookie', refreshCookie.clear());
    sendSuccess(res, {});
  };

  return { me, updateProfile, forgotPassword, resetPassword, changePassword };
}
