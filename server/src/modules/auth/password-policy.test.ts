/**
 * T-SEC-20, unit level: the rules and the list loader. The lists here are invented, so
 * nothing in this file shows any compromised-password screening (NOT_TESTED, S4-9).
 */
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { AppError } from '../../shared/errors.js';
import { createBlocklistSource, SYNTHETIC_INDEX_HEADER } from './blocklist.js';
import {
  checkPassword,
  checkPasswordRules,
  isHashablePassword,
  PASSWORD_REFUSAL_MESSAGES,
  type PasswordRefusalReason,
} from './password-policy.js';

const context = { email: 'dana.levi@bank.example', bankName: 'Harbor Trust Bank' };

const reasonFor = (password: string, values = context): PasswordRefusalReason | 'accepted' => {
  const result = checkPasswordRules(password, values);
  return result.accepted ? 'accepted' : result.reason;
};

/** Distinct letters, so that no repetition or context rule applies. */
const LETTERS = 'qwhzkvjxmpfgybnudclrtsoiea';

describe('password length and characters (BR-AUTH-06)', () => {
  it('requires 15 code points', () => {
    expect(reasonFor(LETTERS.slice(0, 14))).toBe('too_short');
    expect(reasonFor(LETTERS.slice(0, 15))).toBe('accepted');
    expect(reasonFor('')).toBe('too_short');
  });

  it('counts code points, not UTF-16 units', () => {
    // Fourteen characters of two UTF-16 units each.
    const fourteen = Array.from({ length: 14 }, (_, i) => String.fromCodePoint(0x1f600 + i));
    expect(reasonFor(fourteen.join(''))).toBe('too_short');
    expect(reasonFor(`${fourteen.join('')}!`)).toBe('accepted');
  });

  it('allows 72 bytes and refuses 73', () => {
    const seventyTwo = LETTERS.repeat(3).slice(0, 72);
    expect(reasonFor(seventyTwo)).toBe('accepted');
    expect(reasonFor(`${seventyTwo}1`)).toBe('too_long');
  });

  it.each([
    ['two-byte', 0x05d0, 36],
    ['three-byte', 0x4e00, 24],
    ['four-byte', 0x1f600, 18],
  ])('applies the byte limit to %s characters', (_label, start, maximum) => {
    const text = (length: number) =>
      Array.from({ length }, (_, i) => String.fromCodePoint(start + i)).join('');

    expect(reasonFor(text(maximum))).toBe('accepted');
    expect(reasonFor(text(maximum + 1))).toBe('too_long');
  });

  it('counts both limits after NFC normalization', () => {
    // "e" and a combining accent become one code point.
    const decomposed = `é${LETTERS.slice(0, 13)}`.normalize('NFD');
    expect(Array.from(decomposed)).toHaveLength(15);
    expect(reasonFor(decomposed)).toBe('too_short');

    // 36 accented letters are 108 bytes as typed and 72 after normalization.
    const accented = [0xe9, 0xfc, 0xf6].map((code) => String.fromCharCode(code));
    const long = Array.from({ length: 36 }, (_, i) => accented[(i % 5) % 3])
      .join('')
      .normalize('NFD');
    expect(Buffer.byteLength(long)).toBe(108);
    expect(reasonFor(long)).toBe('accepted');
  });

  it('returns the normalized password and never truncates', () => {
    const composed = `é${LETTERS}`.normalize('NFC');
    const result = checkPasswordRules(composed.normalize('NFD'), context);
    expect(result).toEqual({ accepted: true, password: composed });
  });

  it.each(['\0', `\0${LETTERS}`, `${LETTERS}\0`, `${LETTERS.slice(0, 10)}\0${LETTERS}`])(
    'never accepts a NUL byte (case %#)',
    (password) => {
      expect(checkPasswordRules(password, context).accepted).toBe(false);
      expect(isHashablePassword(password)).toBe(false);
    },
  );

  it('reports a NUL byte in an otherwise acceptable password', () => {
    expect(reasonFor(`${LETTERS}\0`)).toBe('contains_nul');
  });

  it.each([
    'abcdefghijklmnopqrstuvwxyz',
    'ALL CAPITAL WORDS HERE',
    '918273645546372819',
    'كلمة مرور تجريبية طويلة',
    '  spaces are kept as typed  ',
  ])('has no composition rule: accepts "%s"', (password) => {
    expect(reasonFor(password)).toBe('accepted');
  });
});

describe('context words (S4-10)', () => {
  it.each([
    'BankManager2026!!!!',
    'bankmanagerbankmanager',
    'Harbor Trust Bank 1234',
    'HarborTrustBank!!!!!!',
    'harbor-bank-trust-harbor',
    'dana.levi@2026!!!!!!',
    'LeviDanaLeviDana',
    'dana_BankManager_Harbor',
    '2026!! TRUST !! 2026',
  ])('refuses "%s"', (password) => {
    expect(reasonFor(password)).toBe('context_words');
  });

  it.each([
    'I walk to Harbor Trust Bank every sunny morning',
    'BankManager is a quiet purple giraffe',
    'dana keeps seven green umbrellas',
    // Only part of a token, and a token of fewer than four letters, do not count.
    'harbharbtrusharbor',
  ])('accepts the longer text "%s"', (password) => {
    expect(reasonFor(password)).toBe('accepted');
  });

  it('ignores tokens of fewer than four letters', () => {
    const short = { email: 'ab.cde@bank.example', bankName: 'The Sun' };
    // "The", "Sun", "cde" are too short alone; "thesun" and "abcde" are tokens.
    expect(reasonFor('sun the cde sun the 99', short)).toBe('accepted');
    expect(reasonFor('TheSun-abcde-TheSun', short)).toBe('context_words');
  });

  it('matches non-Latin bank names, with or without combining marks', () => {
    const hebrew = { email: 'x@bank.example', bankName: 'בנק הנמל' };
    expect(reasonFor('בנקהנמל 2026 בנקהנמל', hebrew)).toBe('context_words');
    expect(reasonFor('הַנמל הנמל הנמל הנמל', hebrew)).toBe('context_words');
  });

  it('does not treat a password without letters as built from context', () => {
    expect(reasonFor('918273645546372819')).toBe('accepted');
  });

  it('uses the whole text when the email has no separator', () => {
    expect(reasonFor('someoneSOMEONE123', { email: 'someone', bankName: '' })).toBe(
      'context_words',
    );
  });
});

describe('trivial repetition (S4-10)', () => {
  it.each([
    'a'.repeat(15),
    'aAaAaAaAaAaAaAa',
    'abababababababa',
    'xyzxyzxyzxyzxyzx',
    '1234123412341234123',
    ' '.repeat(20),
    '😀🎈'.repeat(8),
  ])('refuses "%s"', (password) => {
    expect(reasonFor(password)).toBe('repetition');
  });

  it.each(['abcdeabcdeabcde', 'a'.repeat(14) + 'b', 'b' + 'a'.repeat(14)])(
    'accepts "%s": no unit of one to four code points covers it',
    (password) => {
      expect(reasonFor(password)).toBe('accepted');
    },
  );
});

describe('approved refusal wording (D4)', () => {
  it('uses the approved text, and the interim text of the design for two reasons', () => {
    expect(PASSWORD_REFUSAL_MESSAGES).toStrictEqual({
      too_short: 'Use at least 15 characters.',
      too_long:
        'This password is too long: the limit is 72 bytes, and non-Latin characters use more than one.',
      contains_nul: 'This password contains a character that is not allowed.',
      context_words:
        'This password is built only from the bank name or your email address. Choose a different one.',
      repetition: 'This password repeats a short pattern. Choose a different one.',
      listed: 'Choose a different password.',
    });
  });
});

describe('blocklist sources', () => {
  const listed = 'invented listed passphrase one';
  let folder: string;

  beforeAll(() => {
    folder = mkdtempSync(path.join(tmpdir(), 'bankmanager-index-'));
  });
  afterAll(() => {
    rmSync(folder, { recursive: true, force: true });
  });

  function indexSource(name: string, content: string | Buffer | undefined) {
    const indexPath = path.join(folder, name);
    if (content !== undefined) writeFileSync(indexPath, content);
    return createBlocklistSource({ mode: 'index', indexPath }, 'test');
  }

  it('lists nothing in rules-only mode', async () => {
    const source = createBlocklistSource({ mode: 'rules-only' }, 'development');

    expect(source.mode).toBe('rules-only');
    await expect(checkPassword(listed, context, source)).resolves.toMatchObject({
      accepted: true,
    });
  });

  it('refuses a whole listed value, in any letter case', async () => {
    const source = indexSource('good.txt', `${SYNTHETIC_INDEX_HEADER}\r\n${listed}\r\n`);

    for (const password of [listed, listed.toUpperCase()]) {
      await expect(checkPassword(password, context, source)).resolves.toEqual({
        accepted: false,
        reason: 'listed',
      });
    }
    await expect(checkPassword(`${listed} and more`, context, source)).resolves.toMatchObject({
      accepted: true,
    });
  });

  it('compares normalized forms', async () => {
    const composed = `café ${LETTERS}`.normalize('NFC');
    const decomposed = composed.normalize('NFD');
    expect(decomposed).not.toBe(composed);
    const source = indexSource(
      'nfc.txt',
      `${SYNTHETIC_INDEX_HEADER}
${decomposed}
`,
    );

    for (const password of [composed, decomposed]) {
      await expect(checkPassword(password, context, source)).resolves.toMatchObject({
        reason: 'listed',
      });
    }
  });

  it.each<[string, string | Buffer | undefined]>([
    ['is missing', undefined],
    ['is empty', ''],
    ['has no entry', `${SYNTHETIC_INDEX_HEADER}\n\n`],
    ['has no header', `${listed}\n`],
    ['is not UTF-8', Buffer.from([0xff, 0xfe, 0x00])],
  ])('refuses the operation with 503 when the index %s', async (label, content) => {
    const source = indexSource(`${label}.txt`, content);
    const failure = await checkPassword(listed, context, source).catch((error: unknown) => error);

    expect(failure).toBeInstanceOf(AppError);
    expect(failure).toMatchObject({ status: 503, code: 'SERVICE_UNAVAILABLE' });
    expect((failure as AppError).message).not.toContain(folder);
  });

  it('does not consult the list for a password that a rule already refuses', async () => {
    const isListed = vi.fn(() => Promise.resolve(false));

    await checkPassword('too short', context, { mode: 'index', isListed });

    expect(isListed).not.toHaveBeenCalled();
  });

  it.each([{ mode: 'rules-only' }, { mode: 'index', indexPath: 'unused' }] as const)(
    'cannot be built for production: $mode',
    (config) => {
      expect(() => createBlocklistSource(config, 'production')).toThrow('production');
    },
  );
});

describe('input too long to normalize', () => {
  it.each([
    ['letters', 'q'.repeat(100_000)],
    ['combining marks', `a${'\u0301\u0316'.repeat(40_000)}`],
    ['one character too many', 'q'.repeat(1_025)],
  ])('refuses %s as too long without normalizing it', (_label, password) => {
    const normalize = vi.spyOn(String.prototype, 'normalize');
    try {
      expect(reasonFor(password)).toBe('too_long');
      expect(normalize).not.toHaveBeenCalled();
    } finally {
      normalize.mockRestore();
    }
  });

  it('judges input at the limit by its normalized form', () => {
    const normalize = vi.spyOn(String.prototype, 'normalize');
    try {
      expect(reasonFor('q'.repeat(1_024))).toBe('too_long');
      expect(normalize).toHaveBeenCalled();
    } finally {
      normalize.mockRestore();
    }
  });
});
