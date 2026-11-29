import { describe, expect, it } from 'vitest';
import { formatDate, formatDateTime } from './dates';

describe('business dates', () => {
  it('shows the Asia/Jerusalem date and time in winter and summer', () => {
    expect(formatDateTime('2026-11-27T12:05:00Z')).toBe('27 Nov 2026, 14:05');
    expect(formatDateTime('2026-07-01T21:30:00Z')).toBe('02 Jul 2026, 00:30');
  });

  it('shows a dash for a missing or invalid value', () => {
    expect(formatDate(null)).toBe('—');
    expect(formatDateTime('not a date')).toBe('—');
  });
});
