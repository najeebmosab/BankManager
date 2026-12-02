/** Refresh token format (OI-08) and cookie attributes (S4-12), unit level. */
import { createHash, createHmac, createSecretKey, randomBytes } from 'node:crypto';
import { parseSetCookie } from 'cookie';
import { describe, expect, it } from 'vitest';
import { API_V1_PATH } from '../../api-v1.router.js';
import { createRefreshCookie, REFRESH_COOKIE_PATH } from './refresh-cookie.js';
import { createRefreshTokenService, hashRefreshToken } from './refresh-token.js';

const secret = createSecretKey(randomBytes(32));
const service = createRefreshTokenService(secret);
const sessionId = '0123456789abcdef01234567';
const BASE64URL = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';

describe('refresh token', () => {
  it('is sessionId.random.MAC with HMAC-SHA-256 over the first two parts', () => {
    const { token, hash } = service.issue(sessionId);
    const [id = '', random = '', mac] = token.split('.');

    expect(id).toBe(sessionId);
    expect(Buffer.from(random, 'base64url')).toHaveLength(32);
    expect(mac).toBe(createHmac('sha256', secret).update(`${id}.${random}`).digest('base64url'));
    expect(hash).toBe(createHash('sha256').update(token).digest('hex'));
    expect(hash).toMatch(/^[0-9a-f]{64}$/);
    expect(hashRefreshToken(token)).toBe(hash);
  });

  it('is new on every issue', () => {
    expect(service.issue(sessionId).token).not.toBe(service.issue(sessionId).token);
  });

  it('verifies its own token and returns what must be looked up', () => {
    const { token, hash } = service.issue(sessionId);

    expect(service.verify(token)).toEqual({ sessionId, hash });
  });

  it.each(['', 'abc', 'g'.repeat(24), '0123456789ABCDEF01234567'])(
    'refuses to issue for the session identifier "%s"',
    (id) => {
      expect(() => service.issue(id)).toThrow();
    },
  );

  it('refuses a token of another secret', () => {
    const other = createRefreshTokenService(createSecretKey(randomBytes(32)));

    expect(service.verify(other.issue(sessionId).token)).toBeNull();
  });

  it('refuses every single-character change, including another spelling of the MAC', () => {
    const { token } = service.issue(sessionId);
    const accepted: string[] = [];
    // The last MAC character carries unused bits, so some changes decode to the same
    // bytes; each of them must still be refused.
    for (let index = 0; index < token.length; index += 1) {
      for (const character of `${BASE64URL}.`) {
        if (character === token[index]) continue;
        const altered = token.slice(0, index) + character + token.slice(index + 1);
        if (service.verify(altered) !== null) accepted.push(altered);
      }
    }
    expect(accepted).toEqual([]);
  });

  it("refuses a token moved to another session's identifier", () => {
    const { token } = service.issue(sessionId);

    expect(service.verify(token.replace(sessionId, 'f'.repeat(24)))).toBeNull();
  });

  it('refuses additions, removals, padding, NUL bytes, and other shapes', () => {
    const { token } = service.issue(sessionId);
    const [id = '', random = '', mac = ''] = token.split('.');

    for (const altered of [
      `${token}A`,
      `${token}=`,
      `${token}\0`,
      `${token}\n`,
      ` ${token}`,
      `\0${token}`,
      token.slice(0, -1),
      `${token}.x`,
      `${id}.${random}`,
      `${id}.${random}.`,
      `${id}..${mac}`,
      `${id}.${mac}.${random}`,
      `${id.toUpperCase()}.${random}.${mac}`,
      '',
      '..',
      'x'.repeat(10_000),
    ]) {
      expect(service.verify(altered)).toBeNull();
    }
  });
});

describe('refresh cookie', () => {
  const now = new Date('2026-01-15T10:00:00.000Z');
  const expiresAt = new Date(now.getTime() + 7 * 86_400_000);
  const local = createRefreshCookie({ nodeEnv: 'development', secureCookies: false });
  const production = createRefreshCookie({ nodeEnv: 'production', secureCookies: true });
  const { token } = service.issue(sessionId);

  it('is scoped to the authentication routes', () => {
    expect(REFRESH_COOKIE_PATH).toBe(`${API_V1_PATH}/auth`);
  });

  it('is a browser-session cookie without Remember Me', () => {
    const header = local.serialize(token, { rememberMe: false, expiresAt, now });

    expect(header).toBe(`bm_refresh=${token}; Path=/api/v1/auth; HttpOnly; SameSite=Strict`);
    expect(header).not.toMatch(/Max-Age|Expires|Domain|Secure/);
  });

  it('lasts for the remaining absolute lifetime with Remember Me', () => {
    const later = new Date(now.getTime() + 3_600_500);
    const header = local.serialize(token, { rememberMe: true, expiresAt, now: later });

    expect(parseSetCookie(header).maxAge).toBe(7 * 86_400 - 3_601);
  });

  it('never has a negative lifetime', () => {
    const header = local.serialize(token, {
      rememberMe: true,
      expiresAt: new Date(now.getTime() - 1_000),
      now,
    });

    expect(parseSetCookie(header).maxAge).toBe(0);
  });

  it('uses the __Secure- name and Secure in production', () => {
    const header = production.serialize(token, { rememberMe: false, expiresAt, now });

    expect(production.name).toBe('__Secure-bm_refresh');
    expect(header).toBe(
      `__Secure-bm_refresh=${token}; Path=/api/v1/auth; HttpOnly; Secure; SameSite=Strict`,
    );
  });

  it('adds Secure over https outside production', () => {
    const cookie = createRefreshCookie({ nodeEnv: 'development', secureCookies: true });

    expect(cookie.name).toBe('bm_refresh');
    expect(cookie.clear()).toContain('; Secure');
  });

  it('cannot be built insecure for production', () => {
    expect(() => createRefreshCookie({ nodeEnv: 'production', secureCookies: false })).toThrow(
      'secure',
    );
  });

  it.each([local, production])('is cleared with identical attributes: $name', (cookie) => {
    const set = parseSetCookie(cookie.serialize(token, { rememberMe: false, expiresAt, now }));
    const cleared = parseSetCookie(cookie.clear());

    expect(cleared).toEqual({ ...set, value: '', maxAge: 0 });
  });

  it('reads its own name only', () => {
    expect(local.read(`a=1; bm_refresh=${token}; b=2`)).toBe(token);
    expect(local.read(`__Secure-bm_refresh=${token}`)).toBeUndefined();
    expect(production.read(`bm_refresh=${token}`)).toBeUndefined();
    expect(local.read('xbm_refresh=1')).toBeUndefined();
    expect(local.read('')).toBeUndefined();
    expect(local.read(undefined)).toBeUndefined();
  });

  it('returns a malformed value as received, for verification to refuse', () => {
    const value = local.read('bm_refresh=%E0%A4%A');

    expect(value).toBe('%E0%A4%A');
    expect(service.verify(String(value))).toBeNull();
    expect(service.verify(String(local.read(`bm_refresh=${token}%00`)))).toBeNull();
  });
});
