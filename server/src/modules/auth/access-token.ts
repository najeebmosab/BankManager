/**
 * Access tokens (11, section 3 and S4-12). A valid token proves only who signed in on
 * which session: the caller still loads the session, checks that it belongs to the
 * employee, and loads the employee and permissions on every request.
 */
import { type KeyObject, randomUUID } from 'node:crypto';
import { errors, type JWTPayload, jwtVerify, SignJWT } from 'jose';

export const ACCESS_TOKEN_LIFETIME_SECONDS = 15 * 60;

const ALGORITHM = 'HS256';
const REQUIRED_CLAIMS = ['sub', 'sid', 'iss', 'aud', 'iat', 'exp', 'jti'];
const OBJECT_ID = /^[0-9a-f]{24}$/;

export interface AccessTokenSubject {
  readonly employeeId: string;
  readonly sessionId: string;
}

export interface AccessTokenClaims extends AccessTokenSubject {
  readonly tokenId: string;
  readonly issuedAt: Date;
  readonly expiresAt: Date;
}

/** `expired` means valid in every other respect; anything else wrong is `invalid`. */
export type AccessTokenVerification =
  | { readonly status: 'valid'; readonly claims: AccessTokenClaims }
  | { readonly status: 'expired' }
  | { readonly status: 'invalid' };

export interface AccessTokenService {
  issue(
    subject: AccessTokenSubject,
  ): Promise<{ readonly token: string; readonly expiresInSeconds: number }>;
  verify(token: string): Promise<AccessTokenVerification>;
}

function readClaims(payload: JWTPayload): AccessTokenClaims | undefined {
  const { sub, sid, jti, iat, exp } = payload;
  if (
    typeof sub !== 'string' ||
    !OBJECT_ID.test(sub) ||
    typeof sid !== 'string' ||
    !OBJECT_ID.test(sid) ||
    typeof jti !== 'string' ||
    jti === '' ||
    typeof iat !== 'number' ||
    typeof exp !== 'number'
  ) {
    return undefined;
  }
  return {
    employeeId: sub,
    sessionId: sid,
    tokenId: jti,
    issuedAt: new Date(iat * 1000),
    expiresAt: new Date(exp * 1000),
  };
}

export function createAccessTokenService({
  secret,
  issuer,
  audience,
  now,
}: {
  readonly secret: KeyObject;
  readonly issuer: string;
  readonly audience: string;
  readonly now: () => Date;
}): AccessTokenService {
  return {
    async issue({ employeeId, sessionId }) {
      if (!OBJECT_ID.test(employeeId) || !OBJECT_ID.test(sessionId)) {
        throw new Error('An access token needs an employee and a session identifier.');
      }
      const issuedAt = Math.floor(now().getTime() / 1000);
      const token = await new SignJWT({ sid: sessionId })
        .setProtectedHeader({ alg: ALGORITHM })
        .setSubject(employeeId)
        .setIssuer(issuer)
        .setAudience(audience)
        .setIssuedAt(issuedAt)
        .setExpirationTime(issuedAt + ACCESS_TOKEN_LIFETIME_SECONDS)
        .setJti(randomUUID())
        .sign(secret);
      return { token, expiresInSeconds: ACCESS_TOKEN_LIFETIME_SECONDS };
    },

    async verify(token) {
      try {
        const { payload } = await jwtVerify(token, secret, {
          algorithms: [ALGORITHM],
          issuer,
          audience,
          requiredClaims: REQUIRED_CLAIMS,
          clockTolerance: 0,
          currentDate: now(),
        });
        const claims = readClaims(payload);
        return claims === undefined ? { status: 'invalid' } : { status: 'valid', claims };
      } catch (error) {
        // The library checks signature, required claims, issuer, and audience before
        // expiry; the claim types are checked here.
        if (error instanceof errors.JWTExpired) {
          return { status: readClaims(error.payload) === undefined ? 'invalid' : 'expired' };
        }
        if (error instanceof errors.JOSEError) return { status: 'invalid' };
        throw error;
      }
    },
  };
}
