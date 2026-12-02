/**
 * Refresh tokens (OI-08): `sessionId.random.MAC`, base64url, HMAC-SHA-256 over
 * `sessionId.random` with a dedicated secret. The MAC is verified before any database
 * read; only the SHA-256 of the whole token is stored.
 */
import { createHash, createHmac, type KeyObject, randomBytes, timingSafeEqual } from 'node:crypto';

const RANDOM_BYTES = 32;
const OBJECT_ID = /^[0-9a-f]{24}$/;
/** Both parts are 32 bytes, that is 43 base64url characters. */
const TOKEN = /^([0-9a-f]{24})\.([A-Za-z0-9_-]{43})\.([A-Za-z0-9_-]{43})$/;

export interface IssuedRefreshToken {
  readonly token: string;
  /** The value to store, in the form of `Session.refreshTokenHash`. */
  readonly hash: string;
}

export interface VerifiedRefreshToken {
  readonly sessionId: string;
  readonly hash: string;
}

export interface RefreshTokenService {
  issue(sessionId: string): IssuedRefreshToken;
  /** `null` for anything this service did not issue exactly as presented. */
  verify(token: string): VerifiedRefreshToken | null;
}

export function hashRefreshToken(token: string): string {
  return createHash('sha256').update(token, 'utf8').digest('hex');
}

export function createRefreshTokenService(secret: KeyObject): RefreshTokenService {
  const macOf = (signed: string) => createHmac('sha256', secret).update(signed).digest('base64url');

  return {
    issue(sessionId) {
      if (!OBJECT_ID.test(sessionId)) {
        throw new Error('A refresh token needs a session identifier.');
      }
      const signed = `${sessionId}.${randomBytes(RANDOM_BYTES).toString('base64url')}`;
      const token = `${signed}.${macOf(signed)}`;
      return { token, hash: hashRefreshToken(token) };
    },

    verify(token) {
      const [, sessionId, random, mac] = TOKEN.exec(token) ?? [];
      if (sessionId === undefined || random === undefined || mac === undefined) return null;
      // The encoded text is compared, not the decoded bytes: another spelling of the
      // same bytes would pass, hash differently, and read as a reused token.
      const expected = Buffer.from(macOf(`${sessionId}.${random}`));
      const presented = Buffer.from(mac);
      if (expected.length !== presented.length || !timingSafeEqual(expected, presented)) {
        return null;
      }
      return { sessionId, hash: hashRefreshToken(token) };
    },
  };
}
