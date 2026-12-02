import type { RateLimiters } from '../../middlewares/rate-limit.js';
import type { ApiRoute } from '../../middlewares/route-registry.js';
import type { Logger } from '../../shared/logger.js';
import { createAccountController } from './account.controller.js';
import { createAuthController } from './auth.controller.js';
import { createAuthService } from './auth.service.js';
import type { AuthDependencies } from './dependencies.js';
import { createRecoveryService } from './recovery.service.js';
import { createSelfService } from './self-service.js';

export function authRoutes(
  dependencies: AuthDependencies,
  limiters: RateLimiters,
  logger: Logger,
): ApiRoute[] {
  const controller = createAuthController(createAuthService(dependencies, logger), dependencies);
  const account = createAccountController(
    {
      recovery: createRecoveryService(dependencies, logger),
      self: createSelfService(dependencies),
    },
    dependencies,
  );
  // Every unauthenticated route that changes state also requires the client origin;
  // `ipRateLimits` enforces it for the `public` and `cookie` declarations (M-1).
  return [
    {
      method: 'post',
      path: '/auth/login',
      access: { kind: 'public', csrf: true },
      ipLimit: 'login',
      handlers: [limiters.loginByIpAndEmail, controller.login],
    },
    {
      method: 'post',
      path: '/auth/refresh',
      access: { kind: 'cookie' },
      ipLimit: 'refresh',
      handlers: [controller.readRefreshToken, limiters.refreshBySession, controller.refresh],
    },
    {
      method: 'post',
      path: '/auth/logout',
      access: { kind: 'cookie' },
      // Its own budget: sign-out must not depend on unrelated requests.
      ipLimit: 'logout',
      handlers: [controller.logout],
    },
    {
      method: 'get',
      path: '/auth/me',
      access: { kind: 'authenticated' },
      handlers: [account.me],
    },
    {
      method: 'patch',
      path: '/auth/me',
      access: { kind: 'authenticated' },
      handlers: [account.updateProfile],
    },
    {
      method: 'post',
      path: '/auth/forgot-password',
      access: { kind: 'public', csrf: false },
      ipLimit: 'forgotPassword',
      handlers: [limiters.forgotPasswordByIpAndEmail, account.forgotPassword],
    },
    {
      method: 'post',
      path: '/auth/reset-password',
      access: { kind: 'public', csrf: false },
      ipLimit: 'resetPassword',
      handlers: [account.resetPassword],
    },
    {
      method: 'post',
      path: '/auth/change-password',
      access: { kind: 'authenticated' },
      handlers: [limiters.changePasswordByEmployee, account.changePassword],
    },
  ];
}
