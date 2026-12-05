import { describe, expect, it } from 'vitest';
import {
  addBusinessDays,
  businessDateOf,
  formatBusinessDate,
  formatDate,
  formatDateTime,
  formatShortBusinessDate,
  inclusiveDays,
  isBusinessDate,
} from './dates';

describe('business dates', () => {
  it('shows the Asia/Jerusalem date and time in winter and summer', () => {
    expect(formatDateTime('2026-11-27T12:05:00Z')).toBe('27 Nov 2026, 14:05');
    expect(formatDateTime('2026-07-01T21:30:00Z')).toBe('02 Jul 2026, 00:30');
  });

  it('shows a dash for a missing or invalid value', () => {
    expect(formatDate(null)).toBe('—');
    expect(formatDateTime('not a date')).toBe('—');
    expect(formatBusinessDate('2026-02-30')).toBe('—');
  });

  it('reads the business date of an instant in Asia/Jerusalem', () => {
    // 22:30 UTC is already the next day in Jerusalem, in winter and in summer.
    expect(businessDateOf(new Date('2026-11-27T22:30:00Z'))).toBe('2026-11-28');
    expect(businessDateOf(new Date('2026-07-01T21:30:00Z'))).toBe('2026-07-02');
    expect(businessDateOf(new Date('2026-11-27T21:30:00Z'))).toBe('2026-11-27');
  });

  it('counts calendar days across daylight-saving changes', () => {
    expect(addBusinessDays('2026-11-27', -29)).toBe('2026-10-29');
    expect(addBusinessDays('2026-03-26', 2)).toBe('2026-03-28');
    expect(inclusiveDays('2026-10-29', '2026-11-27')).toBe(30);
    expect(inclusiveDays('2025-01-01', '2025-12-31')).toBe(365);
  });

  it('formats business dates without a time zone shift', () => {
    expect(formatBusinessDate('2026-10-29')).toBe('29 Oct 2026');
    expect(formatShortBusinessDate('2026-11-03')).toBe('03 Nov');
    expect(isBusinessDate('2026-13-01')).toBe(false);
    expect(isBusinessDate('2026-12-31')).toBe(true);
  });
});
