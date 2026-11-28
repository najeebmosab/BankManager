import { describe, expect, it } from 'vitest';
import {
  generateIdentifier,
  IDENTIFIER_ALPHABET,
  IdentifierGenerationError,
  identifierPattern,
  insertWithIdentifier,
  isIdentifierCollision,
} from './identifiers.js';

const duplicate = (...fields: string[]) =>
  Object.assign(new Error('duplicate'), {
    code: 11_000,
    keyPattern: Object.fromEntries(fields.map((field) => [field, 1])),
  });

describe('T-CON-05 identifier format', () => {
  it('uses the 32-character Crockford alphabet', () => {
    expect(IDENTIFIER_ALPHABET).toBe('0123456789ABCDEFGHJKMNPQRSTVWXYZ');
  });

  it.each(['CUS', 'ACC', 'EMP', 'TRX'] as const)('generates a %s identifier', (prefix) => {
    const specified = new RegExp(`^${prefix}-[0-9A-HJKMNP-TV-Z]{8}$`);
    const values = Array.from({ length: 200 }, () => generateIdentifier(prefix));
    for (const value of values) {
      expect(value).toMatch(specified);
      expect(value).toMatch(identifierPattern(prefix));
    }
    expect(new Set(values).size).toBe(200);
  });

  it('draws every character from the supplied source over the whole alphabet', () => {
    const bounds: number[] = [];
    const first = generateIdentifier('CUS', (maximum) => {
      bounds.push(maximum);
      return 0;
    });
    expect(first).toBe('CUS-00000000');
    expect(generateIdentifier('CUS', (maximum) => maximum - 1)).toBe('CUS-ZZZZZZZZ');
    expect(bounds).toStrictEqual(Array(8).fill(32));
  });

  it.each(['CUS-0000000I', 'CUS-0000000L', 'CUS-0000000O', 'CUS-0000000U', 'cus-00000000'])(
    'does not match %s',
    (value) => {
      expect(value).not.toMatch(identifierPattern('CUS'));
    },
  );
});

describe('T-CON-05 collision detection and bounded retry', () => {
  it('recognizes only a collision on the identifier index of the prefix', () => {
    expect(isIdentifierCollision(duplicate('customerNumber'), 'CUS')).toBe(true);
    expect(isIdentifierCollision(duplicate('customerNumber'), 'ACC')).toBe(false);
    expect(isIdentifierCollision(duplicate('nationalId'), 'CUS')).toBe(false);
    expect(isIdentifierCollision(duplicate('customerNumber', 'x'), 'CUS')).toBe(false);
    expect(isIdentifierCollision(new Error('other'), 'CUS')).toBe(false);
    expect(isIdentifierCollision(undefined, 'CUS')).toBe(false);
  });

  const failing = (failures: number, error: Error) => {
    const used: string[] = [];
    let next = 0;
    const run = insertWithIdentifier(
      'ACC',
      (identifier) => {
        used.push(identifier);
        return used.length > failures ? Promise.resolve(identifier) : Promise.reject(error);
      },
      () => `ACC-${String((next += 1))}`,
    );
    return { run, used };
  };

  it('succeeds on the fifth attempt with a new value each time', async () => {
    const { run, used } = failing(4, duplicate('accountNumber'));
    await expect(run).resolves.toBe('ACC-5');
    expect(used).toStrictEqual(['ACC-1', 'ACC-2', 'ACC-3', 'ACC-4', 'ACC-5']);
  });

  it('fails after 5 attempts and keeps the cause', async () => {
    const error = duplicate('accountNumber');
    const { run, used } = failing(99, error);
    const failure: unknown = await run.catch((reason: unknown) => reason);
    expect(failure).toBeInstanceOf(IdentifierGenerationError);
    expect(failure).toMatchObject({ code: 'IDENTIFIER_GENERATION_FAILED', cause: error });
    expect(used).toHaveLength(5);
  });

  it('propagates any other error at once', async () => {
    const error = duplicate('email');
    const { run, used } = failing(99, error);
    await expect(run).rejects.toBe(error);
    expect(used).toHaveLength(1);
  });
});
