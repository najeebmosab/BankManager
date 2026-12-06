/**
 * The built authentication dependencies that the application receives. Building them
 * reads no environment variable and opens no connection; tests pass synthetic settings,
 * their own mail sender, and a clock.
 */
import type { AuthConfig } from '../../config/auth-env.js';
import { DEFAULT_RATE_LIMITS, type RateLimitSettings } from '../../middlewares/rate-limit.js';
import { type BackgroundTasks, createBackgroundTasks } from '../../shared/background-tasks.js';
import { type AccessTokenService, createAccessTokenService } from './access-token.js';
import { type BlocklistSource, createBlocklistSource } from './blocklist.js';
import type { MailSender } from './mail.js';
import { createPasswordService, type PasswordService } from './password.service.js';
import { createRefreshCookie, type RefreshCookie } from './refresh-cookie.js';
import { createRefreshTokenService, type RefreshTokenService } from './refresh-token.js';

export interface AuthDependencies {
  readonly config: AuthConfig;
  readonly passwords: PasswordService;
  readonly blocklist: BlocklistSource;
  readonly accessTokens: AccessTokenService;
  readonly refreshTokens: RefreshTokenService;
  readonly refreshCookie: RefreshCookie;
  readonly mail: MailSender;
  /** Decides every expiry, grace window, and cooldown. */
  readonly now: () => Date;
  readonly rateLimits: RateLimitSettings;
  /** Work that continues after a response; shutdown and tests wait for it. */
  readonly tasks: BackgroundTasks;
}

export async function createAuthDependencies(
  config: AuthConfig,
  {
    mail,
    now = () => new Date(),
    rateLimits = DEFAULT_RATE_LIMITS,
  }: {
    readonly mail: MailSender;
    readonly now?: () => Date;
    readonly rateLimits?: RateLimitSettings;
  },
): Promise<AuthDependencies> {
  const { nodeEnv, issuer, audience } = config;
  return {
    config,
    passwords: await createPasswordService({ cost: config.bcryptCost, nodeEnv }),
    blocklist: createBlocklistSource(config.blocklist, nodeEnv, config.deploymentProfile),
    accessTokens: createAccessTokenService({
      secret: config.accessTokenSecret,
      issuer,
      audience,
      now,
    }),
    refreshTokens: createRefreshTokenService(config.refreshTokenSecret),
    refreshCookie: createRefreshCookie({ nodeEnv, secureCookies: config.secureCookies }),
    mail,
    now,
    rateLimits,
    tasks: createBackgroundTasks(),
  };
}
