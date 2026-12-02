/** T-SEC-04, unit level, with the probes of plan constraint C8. */
import { createSecretKey, randomBytes } from 'node:crypto';
import { base64url, decodeJwt, decodeProtectedHeader, SignJWT, UnsecuredJWT } from 'jose';
import { describe, expect, it } from 'vitest';
import { ACCESS_TOKEN_LIFETIME_SECONDS, createAccessTokenService } from './access-token.js';

const secret = createSecretKey(randomBytes(32));
const START = new Date('2026-01-15T10:00:00.000Z');
const startSeconds = START.getTime() / 1000;
const subject = { employeeId: 'a'.repeat(24), sessionId: 'b'.repeat(24) };

let current = START;
const service = createAccessTokenService({
  secret,
  issuer: 'issuer',
  audience: 'audience',
  now: () => current,
});

const at = async (offsetMs: number, token: string) => {
  current = new Date(START.getTime() + offsetMs);
  try {
    return await service.verify(token);
  } finally {
    current = START;
  }
};

const claims = () => ({
  sub: subject.employeeId,
  sid: subject.sessionId,
  iss: 'issuer',
  aud: 'audience',
  iat: startSeconds,
  exp: startSeconds + 900,
  jti: 'synthetic-id',
});

const sign = (payload: Record<string, unknown>, key = secret, alg = 'HS256') =>
  new SignJWT(payload).setProtectedHeader({ alg }).sign(key);

describe('access token issue', () => {
  it('issues an HS256 token with exactly the approved claims', async () => {
    const { token, expiresInSeconds } = await service.issue(subject);
    const payload = decodeJwt(token);

    expect(expiresInSeconds).toBe(900);
    expect(ACCESS_TOKEN_LIFETIME_SECONDS).toBe(900);
    expect(decodeProtectedHeader(token)).toEqual({ alg: 'HS256' });
    expect(Object.keys(payload).sort()).toEqual(
      ['aud', 'exp', 'iat', 'iss', 'jti', 'sid', 'sub'].sort(),
    );
    expect(payload).toMatchObject({ ...claims(), jti: payload.jti });
    expect(payload.jti).toMatch(/^[0-9a-f-]{36}$/);
  });

  it('gives every token its own identifier', async () => {
    const first = decodeJwt((await service.issue(subject)).token);
    const second = decodeJwt((await service.issue(subject)).token);

    expect(first.jti).not.toBe(second.jti);
  });

  it('refuses to issue without both identifiers', async () => {
    await expect(service.issue({ ...subject, employeeId: '' })).rejects.toThrow();
    await expect(service.issue({ ...subject, sessionId: 'not-an-id' })).rejects.toThrow();
  });

  it('returns the verified claims', async () => {
    const { token } = await service.issue(subject);

    await expect(service.verify(token)).resolves.toEqual({
      status: 'valid',
      claims: {
        ...subject,
        tokenId: decodeJwt(token).jti,
        issuedAt: START,
        expiresAt: new Date(START.getTime() + 900_000),
      },
    });
  });
});

describe('access token expiry (zero clock tolerance)', () => {
  it('is valid until the last millisecond and expired at the expiry second', async () => {
    const { token } = await service.issue(subject);

    expect((await at(899_999, token)).status).toBe('valid');
    expect(await at(900_000, token)).toEqual({ status: 'expired' });
    expect(await at(86_400_000, token)).toEqual({ status: 'expired' });
  });

  it('refuses a token that is not valid yet, by one second', async () => {
    const token = await sign({ ...claims(), nbf: startSeconds + 1 });

    expect(await at(0, token)).toEqual({ status: 'invalid' });
    expect((await at(1_000, token)).status).toBe('valid');
  });

  it.each<[string, Record<string, unknown>]>([
    ['another issuer', { iss: 'other' }],
    ['another audience', { aud: 'other' }],
    ['a missing session', { sid: undefined }],
    ['a malformed subject', { sub: 'someone' }],
    ['a non-text identifier', { jti: 7 }],
  ])('reports an expired token with %s as invalid, not expired', async (_label, change) => {
    const token = await sign({ ...claims(), ...change });

    expect(await at(900_000, token)).toEqual({ status: 'invalid' });
  });

  it('reports an expired token with a wrong signature as invalid', async () => {
    const token = await sign(claims(), createSecretKey(randomBytes(32)));

    expect(await at(900_000, token)).toEqual({ status: 'invalid' });
  });
});

describe('access token refusal', () => {
  const invalid = async (token: string) => {
    await expect(service.verify(token)).resolves.toEqual({ status: 'invalid' });
  };

  it.each(['sub', 'sid', 'iss', 'aud', 'iat', 'exp', 'jti'])('requires %s', async (claim) => {
    await invalid(await sign({ ...claims(), [claim]: undefined }));
  });

  it.each<[string, Record<string, unknown>]>([
    ['sub is a number', { sub: 1 }],
    ['sub is an operator object', { sub: { $ne: null } }],
    ['sub holds a NUL byte', { sub: `${'a'.repeat(23)}\0` }],
    ['sid is not an identifier', { sid: 'b'.repeat(25) }],
    ['sid is a list', { sid: ['b'.repeat(24)] }],
    ['jti is empty', { jti: '' }],
    ['iat is text', { iat: 'now' }],
    ['exp is text', { exp: 'later' }],
    ['the issuer differs', { iss: 'other' }],
    ['the audience differs', { aud: 'other' }],
    ['the audience list lacks ours', { aud: ['other'] }],
  ])('refuses a token whose %s', async (_label, change) => {
    await invalid(await sign({ ...claims(), ...change }));
  });

  it('refuses another key, another algorithm, and an unsigned token', async () => {
    await invalid(await sign(claims(), createSecretKey(randomBytes(32))));
    const longKey = createSecretKey(randomBytes(64));
    const other = createAccessTokenService({
      secret: longKey,
      issuer: 'issuer',
      audience: 'audience',
      now: () => START,
    });
    // The right key with another HMAC algorithm: only the allowlist refuses it.
    await expect(other.verify(await sign(claims(), longKey, 'HS512'))).resolves.toEqual({
      status: 'invalid',
    });
    await invalid(new UnsecuredJWT(claims()).encode());
  });

  it('refuses an altered payload', async () => {
    const [header, , signature] = (await service.issue(subject)).token.split('.');
    const payload = base64url.encode(JSON.stringify({ ...claims(), sub: 'c'.repeat(24) }));

    await invalid(`${String(header)}.${payload}.${String(signature)}`);
  });

  it.each(['', 'abc', 'a.b.c', '...', '\0', 'Bearer x.y.z', 'x'.repeat(10_000)])(
    'refuses the text %# without throwing',
    async (token) => {
      await invalid(token);
    },
  );

  it('refuses a valid token with a NUL byte appended', async () => {
    await invalid(`${(await service.issue(subject)).token}\0`);
  });
});
