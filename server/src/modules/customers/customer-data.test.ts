import { describe, expect, it } from 'vitest';
import { businessDate, isCalendarDate } from '../../shared/business-date.js';
import { isValidDateOfBirth } from './customer.model.js';
import { exactNationalIdSearch, maskNationalId } from './national-id.js';

describe('T-DB-12 national ID', () => {
  it('shows only the last four digits', () => {
    expect(maskNationalId('123456789')).toBe('*****6789');
  });

  it.each(['', '12345', '1234567890', '12345678a', ' 123456789'])(
    'masks the unexpected value "%s" completely',
    (value) => {
      expect(maskNationalId(value)).toBe('*********');
    },
  );

  it('searches only an exact full value', () => {
    expect(exactNationalIdSearch(' 123456789 ')).toBe('123456789');
    for (const term of ['12345678', '6789', '^123456789', '12345.789', '1234567890', '']) {
      expect(exactNationalIdSearch(term)).toBeUndefined();
    }
  });
});

describe('T-DB-03 date of birth', () => {
  const today = '2026-06-15';

  it.each(['2026-06-14', '1990-01-31', '2000-02-29', '1906-06-15'])('accepts %s', (value) => {
    expect(isValidDateOfBirth(value, today)).toBe(true);
  });

  it.each([
    '2026-06-15',
    '2026-06-16',
    '1906-06-14',
    '2001-02-29',
    '1900-02-29',
    '1990-13-01',
    '1990-04-31',
    '1990-1-1',
    '1990-01-01T00:00:00Z',
    '',
  ])('rejects "%s"', (value) => {
    expect(isValidDateOfBirth(value, today)).toBe(false);
  });

  it('handles a leap day as today', () => {
    expect(isValidDateOfBirth('1908-02-29', '2028-02-29')).toBe(true);
    expect(isValidDateOfBirth('1908-02-28', '2028-02-29')).toBe(false);
  });

  it('uses the Asia/Jerusalem calendar date', () => {
    expect(businessDate(new Date('2026-01-14T21:59:59Z'))).toBe('2026-01-14');
    expect(businessDate(new Date('2026-01-14T22:00:00Z'))).toBe('2026-01-15');
    expect(businessDate(new Date('2026-07-14T21:00:00Z'))).toBe('2026-07-15');
    expect(isCalendarDate('2026-02-30')).toBe(false);
  });
});
