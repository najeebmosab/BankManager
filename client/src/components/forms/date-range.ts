export interface DateRangeValue {
  /** `YYYY-MM-DD` business date (Asia/Jerusalem), or "" for open. */
  from: string;
  to: string;
}

export interface DateRangeRules {
  /** Longest inclusive span in days, for example 366 for reports. Needs both dates. */
  maxDays?: number | undefined;
  /** Both dates must be given (reports): an empty end is an error, not "open". */
  required?: boolean | undefined;
}

export type DateRangeCheck =
  | { status: 'valid' }
  /** Not yet complete: nothing is applied and no error is shown. */
  | { status: 'incomplete' }
  | { status: 'invalid'; error: string };

const DAY_MS = 86_400_000;
/** While a year is being typed, the browser reports dates such as 0002-01-01. */
const isPartial = (date: string) => date !== '' && date < '1000';

export function checkDateRange(
  { from, to }: DateRangeValue,
  { maxDays, required = false }: DateRangeRules = {},
): DateRangeCheck {
  if (isPartial(from) || isPartial(to)) return { status: 'incomplete' };
  if (required && (from === '' || to === '')) {
    return { status: 'invalid', error: 'Choose both dates.' };
  }
  if (from !== '' && to !== '' && from > to) {
    return { status: 'invalid', error: 'The end date must not be before the start date.' };
  }
  if (maxDays === undefined) return { status: 'valid' };
  if (from === '' || to === '') return { status: 'incomplete' };
  // Calendar dates compared as UTC midnights, so daylight saving cannot shift the count.
  const days = (Date.parse(to) - Date.parse(from)) / DAY_MS + 1;
  return days > maxDays
    ? { status: 'invalid', error: `Choose a range of at most ${String(maxDays)} days.` }
    : { status: 'valid' };
}
