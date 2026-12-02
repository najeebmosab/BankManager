import bcrypt from 'bcrypt';
import { describe, expect, it, vi } from 'vitest';
import { createPasswordService } from './password.service.js';

const passphrase = 'synthetic correct horse battery staple';
const fast = () => createPasswordService({ cost: 4, nodeEnv: 'test' });

describe('password service cost (S4-13)', () => {
  it.each([
    ['production', 11],
    ['production', 4],
    ['development', 11],
    ['development', 4],
    ['development', 16],
    ['test', 3],
    ['test', 16],
    ['test', 4.5],
    ['test', Number.NaN],
  ] as const)('refuses to be built in %s with cost %s', async (nodeEnv, cost) => {
    await expect(createPasswordService({ nodeEnv, cost })).rejects.toThrow('cost');
  });

  it('hashes and verifies at the production floor', async () => {
    const service = await createPasswordService({ cost: 12, nodeEnv: 'production' });
    const hash = await service.hash(passphrase);

    expect(bcrypt.getRounds(hash)).toBe(12);
    await expect(service.verify(passphrase, hash)).resolves.toBe(true);
  });

  it('uses its cost for the dummy hash', async () => {
    const compare = vi.spyOn(bcrypt, 'compare');
    const service = await createPasswordService({ cost: 5, nodeEnv: 'test' });

    await service.verify(passphrase, null);

    expect(bcrypt.getRounds(String(compare.mock.calls[0]?.[1]))).toBe(5);
  });
});

describe('password hashing and verification', () => {
  it('matches the right password only', async () => {
    const service = await fast();
    const hash = await service.hash(passphrase);

    await expect(service.verify(passphrase, hash)).resolves.toBe(true);
    await expect(service.verify(`${passphrase}!`, hash)).resolves.toBe(false);
    await expect(service.verify('', hash)).resolves.toBe(false);
  });

  it('normalizes to NFC for both operations', async () => {
    const service = await fast();
    const composed = 'café synthetic passphrase'.normalize('NFC');
    const decomposed = composed.normalize('NFD');
    expect(decomposed).not.toBe(composed);

    await expect(service.verify(decomposed, await service.hash(composed))).resolves.toBe(true);
    await expect(service.verify(composed, await service.hash(decomposed))).resolves.toBe(true);
  });

  it.each([
    ['empty', ''],
    ['over 72 bytes', 'a'.repeat(73)],
    ['over 72 bytes in two-byte characters', 'é'.repeat(37)],
    ['holding NUL', `${passphrase}\0`],
  ])('refuses to hash input that is %s', async (_label, password) => {
    await expect((await fast()).hash(password)).rejects.toThrow('cannot be hashed');
  });

  it('never truncates: a longer input does not match the hash of its first 72 bytes', async () => {
    const service = await fast();
    const hash = await service.hash('a'.repeat(72));

    await expect(service.verify('a'.repeat(72), hash)).resolves.toBe(true);
    await expect(service.verify(`${'a'.repeat(72)}b`, hash)).resolves.toBe(false);
  });

  it('does not match when NUL bytes are added to the right password', async () => {
    const service = await fast();
    const hash = await service.hash(passphrase);

    for (const password of [`${passphrase}\0`, `${passphrase}\0suffix`, `\0${passphrase}`]) {
      await expect(service.verify(password, hash)).resolves.toBe(false);
    }
  });

  it('does not match an empty or unusable input against the hash of an empty text', async () => {
    const service = await fast();
    const emptyHash = await bcrypt.hash('', 4);

    await expect(service.verify('', emptyHash)).resolves.toBe(false);
    await expect(service.verify('a'.repeat(73), emptyHash)).resolves.toBe(false);
  });

  it.each([
    ['a correct password', passphrase, 'stored'],
    ['a wrong password', 'another synthetic passphrase', 'stored'],
    ['no stored hash', passphrase, null],
    ['a malformed stored hash', passphrase, 'not-a-hash'],
    ['an excessive stored cost', passphrase, `$2b$31$${'a'.repeat(53)}`],
    ['an over-long password', 'a'.repeat(200), 'stored'],
    ['a NUL byte', 'abc\0def', 'stored'],
    ['an empty password', '', null],
  ])('performs exactly one comparison against a real hash for %s', async (_l, password, kind) => {
    const service = await fast();
    const hash = await service.hash(passphrase);
    const compare = vi.spyOn(bcrypt, 'compare');

    const matched = await service.verify(password, kind === 'stored' ? hash : kind);

    expect(matched).toBe(password === passphrase && kind === 'stored');
    expect(compare).toHaveBeenCalledTimes(1);
    expect(compare.mock.calls[0]?.[1]).toMatch(/^\$2b\$04\$[./A-Za-z0-9]{53}$/);
  });
});
