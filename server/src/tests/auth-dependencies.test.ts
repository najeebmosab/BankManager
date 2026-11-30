/**
 * Behaviour of the approved authentication libraries that Stage 04 relies on, including
 * the traps its services must guard against. No authentication feature is tested here.
 */
import bcrypt from 'bcrypt';
import { parseCookie } from 'cookie';
import { ipKeyGenerator, rateLimit } from 'express-rate-limit';
import express from 'express';
import { decodeProtectedHeader, errors, jwtVerify, SignJWT, UnsecuredJWT } from 'jose';
import { randomBytes } from 'node:crypto';
import request from 'supertest';
import { describe, expect, it } from 'vitest';

/** The production floor (ADR-010). */
const COST = 12;
/** The library minimum, used where only behaviour is observed, never strength. */
const FAST = 4;
const passphrase = 'synthetic correct horse battery staple';

describe('bcrypt native binary', () => {
  it('hashes at cost 12 and verifies', async () => {
    const hash = await bcrypt.hash(passphrase, COST);

    expect(hash).toMatch(/^\$2b\$12\$[./A-Za-z0-9]{53}$/);
    expect(bcrypt.getRounds(hash)).toBe(COST);
    await expect(bcrypt.compare(passphrase, hash)).resolves.toBe(true);
    await expect(bcrypt.compare(`${passphrase}!`, hash)).resolves.toBe(false);
  });

  it('salts every hash', async () => {
    const [first, second] = await Promise.all([
      bcrypt.hash(passphrase, FAST),
      bcrypt.hash(passphrase, FAST),
    ]);
    expect(first).not.toBe(second);
  });

  it('verifies a passphrase containing non-ASCII characters', async () => {
    const hash = await bcrypt.hash('كلمة مرور تجريبية طويلة', FAST);
    await expect(bcrypt.compare('كلمة مرور تجريبية طويلة', hash)).resolves.toBe(true);
    // Same length, one different letter: non-ASCII characters are not collapsed or dropped.
    await expect(bcrypt.compare('كلمة مرور تجريبية طويله', hash)).resolves.toBe(false);
  });

  it('rejects password inputs that are not text or bytes', async () => {
    // Values a request body could carry if validation were skipped.
    const inputs: unknown[] = [undefined, null, 123, true, {}, ['x']];
    for (const input of inputs) {
      await expect(bcrypt.hash(input as string, FAST)).rejects.toThrow();
    }
  });

  it('rejects a missing hash and never matches a malformed one', async () => {
    await expect(bcrypt.compare(passphrase, undefined as unknown as string)).rejects.toThrow();
    await expect(bcrypt.compare(passphrase, 'not-a-hash')).resolves.toBe(false);
    await expect(bcrypt.compare(passphrase, '')).resolves.toBe(false);
  });

  it('treats a text cost as a salt and rejects it', async () => {
    await expect(bcrypt.hash(passphrase, 'twelve')).rejects.toThrow(/Invalid salt/);
  });

  // The three behaviours below are why the password service must validate before hashing.
  it('silently ignores bytes beyond 72', async () => {
    const hash = await bcrypt.hash(`${'a'.repeat(72)}A`, FAST);
    await expect(bcrypt.compare(`${'a'.repeat(72)}B`, hash)).resolves.toBe(true);
  });

  it('silently raises a cost below its own minimum', async () => {
    expect(bcrypt.getRounds(await bcrypt.hash(passphrase, 3))).toBe(FAST);
  });

  it('hashes an empty password', async () => {
    await expect(bcrypt.hash('', FAST)).resolves.toMatch(/^\$2b\$04\$/);
  });
});

describe('jose', () => {
  const key = randomBytes(32);
  const options = { algorithms: ['HS256'], issuer: 'issuer', audience: 'audience' };
  const sign = (secret: Uint8Array, expires: string | number = '5m') =>
    new SignJWT({})
      .setProtectedHeader({ alg: 'HS256' })
      .setSubject('synthetic')
      .setIssuer('issuer')
      .setAudience('audience')
      .setExpirationTime(expires)
      .sign(secret);

  it('signs and verifies an HS256 token with issuer and audience', async () => {
    const token = await sign(key);
    expect(decodeProtectedHeader(token)).toEqual({ alg: 'HS256' });
    await expect(jwtVerify(token, key, options)).resolves.toMatchObject({
      payload: { sub: 'synthetic' },
    });
  });

  it('refuses a wrong key, an expired token, a wrong audience, and a wrong issuer', async () => {
    await expect(jwtVerify(await sign(randomBytes(32)), key, options)).rejects.toBeInstanceOf(
      errors.JWSSignatureVerificationFailed,
    );
    await expect(jwtVerify(await sign(key, 1), key, options)).rejects.toBeInstanceOf(
      errors.JWTExpired,
    );
    await expect(
      jwtVerify(await sign(key), key, { ...options, audience: 'other' }),
    ).rejects.toBeInstanceOf(errors.JWTClaimValidationFailed);
    await expect(
      jwtVerify(await sign(key), key, { ...options, issuer: 'other' }),
    ).rejects.toBeInstanceOf(errors.JWTClaimValidationFailed);
  });

  // Why the token service must list its required claims (S4-12).
  it('accepts a token without an expiry unless the claim is required', async () => {
    const endless = await new SignJWT({})
      .setProtectedHeader({ alg: 'HS256' })
      .setIssuer('issuer')
      .setAudience('audience')
      .sign(key);

    await expect(jwtVerify(endless, key, options)).resolves.toBeDefined();
    await expect(
      jwtVerify(endless, key, { ...options, requiredClaims: ['exp'] }),
    ).rejects.toBeInstanceOf(errors.JWTClaimValidationFailed);
  });

  it('refuses an unsigned token and an algorithm outside the allowlist', async () => {
    const unsigned = new UnsecuredJWT({}).setIssuer('issuer').setAudience('audience').encode();
    await expect(jwtVerify(unsigned, key, options)).rejects.toBeInstanceOf(
      errors.JOSEAlgNotAllowed,
    );

    const other = await new SignJWT({})
      .setProtectedHeader({ alg: 'HS512' })
      .setIssuer('issuer')
      .setAudience('audience')
      .sign(randomBytes(64));
    await expect(jwtVerify(other, key, options)).rejects.toBeInstanceOf(errors.JOSEAlgNotAllowed);
  });
});

describe('cookie', () => {
  it('parses a header, decodes values, and keeps the first of a repeated name', () => {
    expect({ ...parseCookie('a=1; token=x%20y; a=2') }).toEqual({ a: '1', token: 'x y' });
  });

  it('does not throw on malformed input', () => {
    // An undecodable value is returned as received, so it must never be trusted unverified.
    expect(parseCookie(';;=;a=%E0%A4%A')['a']).toBe('%E0%A4%A');
    expect({ ...parseCookie('') }).toEqual({});
  });
});

describe('express-rate-limit with Express', () => {
  it('refuses requests over the limit with 429', async () => {
    const app = express();
    app.use(rateLimit({ windowMs: 60_000, limit: 2, standardHeaders: 'draft-8' }));
    app.get('/', (_req, res) => {
      res.sendStatus(204);
    });
    const agent = request(app);

    await agent.get('/').expect(204);
    await agent.get('/').expect(204);
    const refused = await agent.get('/').expect(429);
    expect(refused.headers['retry-after']).toBeDefined();
  });

  it('groups IPv6 addresses of one subnet under one key', () => {
    expect(ipKeyGenerator('2001:db8::1')).toBe(ipKeyGenerator('2001:db8::2'));
    expect(ipKeyGenerator('2001:db8::1')).not.toBe(ipKeyGenerator('2001:db8:1::1'));
    expect(ipKeyGenerator('192.0.2.1')).toBe('192.0.2.1');
  });
});
