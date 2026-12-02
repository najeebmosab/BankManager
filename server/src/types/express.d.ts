import type { IpRule } from '../middlewares/ip-rate-limit.js';
import type { AccessTokenVerification } from '../modules/auth/access-token.js';
import type { AuthenticatedActor } from '../modules/auth/identity.js';
import type { VerifiedRefreshToken } from '../modules/auth/refresh-token.js';

declare global {
  namespace Express {
    interface Locals {
      requestId: string;
      /** The address limit of the matched route; unset means "other". */
      ipRule?: IpRule | undefined;
      /** The matched route changes state without a signed-in employee (M-1). */
      isClientOnly?: boolean | undefined;
      /** Bearer routes only: the signature and claim check of the access token. */
      accessVerification?: AccessTokenVerification | undefined;
      /** Set by `authenticate`. */
      actor?: AuthenticatedActor | undefined;
      /** A refresh cookie whose MAC is verified. */
      refreshToken?: VerifiedRefreshToken | undefined;
    }
  }
}

export {};
