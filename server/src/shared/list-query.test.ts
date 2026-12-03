/** List parameters (10 §1.1, §1.2): bounds, allowlists, and escaping (gate G3, F4). */
import { describe, expect, it } from 'vitest';
import { z } from 'zod';
import {
  DEFAULT_PAGE_SIZE,
  escapeRegExp,
  listQueryShape,
  MAX_PAGE,
  MAX_PAGE_SIZE,
  objectIdString,
  paginationOf,
  SEARCH_MAX_LENGTH,
} from './list-query.js';

const schema = z.strictObject(listQueryShape(['name', 'createdAt']));

describe('list parameters', () => {
  it('apply the defaults', () => {
    expect(schema.parse({})).toEqual({ page: 1, pageSize: DEFAULT_PAGE_SIZE });
  });

  it('accept the bounds and refuse what lies beyond them', () => {
    expect(schema.parse({ page: String(MAX_PAGE), pageSize: String(MAX_PAGE_SIZE) })).toEqual({
      page: MAX_PAGE,
      pageSize: MAX_PAGE_SIZE,
    });
    for (const page of ['0', '-1', '1.5', '01', 'abc', '', String(MAX_PAGE + 1), '1e3']) {
      expect(schema.safeParse({ page }).success, page).toBe(false);
    }
    expect(schema.safeParse({ pageSize: String(MAX_PAGE_SIZE + 1) }).success).toBe(false);
  });

  it('refuse a repeated parameter, an unknown parameter, and an unlisted sort', () => {
    expect(schema.safeParse({ page: ['1', '2'] }).success).toBe(false);
    expect(schema.safeParse({ filter: 'x' }).success).toBe(false);
    expect(schema.safeParse({ sort: 'passwordHash' }).success).toBe(false);
    expect(schema.safeParse({ order: 'up' }).success).toBe(false);
    expect(schema.parse({ sort: 'createdAt', order: 'desc' })).toMatchObject({
      sort: 'createdAt',
      order: 'desc',
    });
  });

  it('trim the search, drop an empty one, and bound its length', () => {
    expect(schema.parse({ search: '  teller ' }).search).toBe('teller');
    expect(schema.parse({ search: '   ' }).search).toBeUndefined();
    expect(schema.safeParse({ search: 'a'.repeat(SEARCH_MAX_LENGTH) }).success).toBe(true);
    expect(schema.safeParse({ search: 'a'.repeat(SEARCH_MAX_LENGTH + 1) }).success).toBe(false);
    expect(schema.safeParse({ search: { $ne: '' } }).success).toBe(false);
  });
});

describe('identifiers and escaping', () => {
  it('accept only 24 lowercase hexadecimal characters (I-10)', () => {
    expect(objectIdString.safeParse('0123456789abcdef01234567').success).toBe(true);
    for (const value of ['0123456789ABCDEF01234567', '0123', 'x'.repeat(24), { $gt: '' }]) {
      expect(objectIdString.safeParse(value).success).toBe(false);
    }
  });

  it('escape every regular-expression character, so a search matches itself only', () => {
    const text = 'a.b*c+d?e^f$g{h}i(j)k|l[m]n\\o/p-q';
    const pattern = new RegExp(`^${escapeRegExp(text)}$`);
    expect(pattern.test(text)).toBe(true);
    expect(pattern.test('aXb*c+d?e^f$g{h}i(j)k|l[m]n\\o/p-q')).toBe(false);
    expect(new RegExp(escapeRegExp('.*')).test('anything')).toBe(false);
  });

  it('count pages', () => {
    expect(paginationOf({ page: 1, pageSize: 20 }, 0)).toEqual({
      page: 1,
      pageSize: 20,
      totalItems: 0,
      totalPages: 0,
    });
    expect(paginationOf({ page: 2, pageSize: 20 }, 41).totalPages).toBe(3);
  });
});
