export const BUSINESS_TIME_ZONE = 'Asia/Jerusalem';

const formatter = new Intl.DateTimeFormat('en-CA', {
  timeZone: BUSINESS_TIME_ZONE,
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
});

/** The calendar date (`YYYY-MM-DD`) of an instant in the business time zone. */
export function businessDate(instant: Date = new Date()): string {
  return formatter.format(instant);
}

/** True for an existing calendar date written as `YYYY-MM-DD`. */
export function isCalendarDate(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const parsed = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(parsed.getTime()) && parsed.toISOString().startsWith(value);
}

const offsetFormatter = new Intl.DateTimeFormat('en-US', {
  timeZone: BUSINESS_TIME_ZONE,
  timeZoneName: 'longOffset',
});

/** Minutes the business time zone is ahead of UTC at `instant` (`GMT+02:00` gives 120). */
function businessOffsetMinutes(instant: Date): number {
  const name =
    offsetFormatter.formatToParts(instant).find(({ type }) => type === 'timeZoneName')?.value ??
    'GMT';
  if (name === 'GMT') return 0;
  // Before 1918 the zone used local mean time, whose offset has seconds (G1-F4).
  const match = /^GMT([+-])(\d{2}):(\d{2})(?::(\d{2}))?$/.exec(name);
  if (match === null) throw new Error('The business time zone offset is not readable.');
  const minutes = Number(match[2]) * 60 + Number(match[3]) + Number(match[4] ?? 0) / 60;
  return match[1] === '-' ? -minutes : minutes;
}

/**
 * The instant at which a business date (`YYYY-MM-DD`, a valid calendar date) begins in
 * Asia/Jerusalem. The first guess uses the offset at UTC midnight; the second the
 * offset at that guess, which is local midnight. Clock changes there happen at 02:00
 * local time, never at midnight, so the second offset is the one in force.
 */
export function businessDayStart(date: string): Date {
  return startOfBusinessDay(Date.parse(`${date}T00:00:00Z`));
}

/** The business day that begins on the calendar date whose UTC midnight is given. */
function startOfBusinessDay(utcMidnight: number): Date {
  const guess = utcMidnight - businessOffsetMinutes(new Date(utcMidnight)) * 60_000;
  return new Date(utcMidnight - businessOffsetMinutes(new Date(guess)) * 60_000);
}

/** The start of the business day after `date`: the exclusive end of a `to` filter. */
export function businessDayEnd(date: string): Date {
  // No text round trip: 9999-12-31 is followed by the year 10000 (G3-CS-7).
  return startOfBusinessDay(Date.parse(`${date}T00:00:00Z`) + 24 * 60 * 60_000);
}

const DAY_MILLISECONDS = 24 * 60 * 60_000;

/** UTC midnight of a calendar date: date arithmetic only, never a business instant. */
const utcMidnight = (date: string) => Date.parse(`${date}T00:00:00Z`);

/**
 * The calendar date `days` after `date` (before it when negative). The arithmetic is on
 * calendar dates at UTC midnight, where every day has 24 hours, so a daylight-saving
 * change in the business time zone cannot skip or repeat a date.
 */
export function addCalendarDays(date: string, days: number): string {
  return new Date(utcMidnight(date) + days * DAY_MILLISECONDS).toISOString().slice(0, 10);
}

/** The number of calendar dates from `from` to `to`, both included (`from ≤ to`). */
export function calendarDaysInclusive(from: string, to: string): number {
  return Math.round((utcMidnight(to) - utcMidnight(from)) / DAY_MILLISECONDS) + 1;
}

/** Every calendar date from `from` to `to`, both included, oldest first. */
export function calendarDates(from: string, to: string): string[] {
  const count = calendarDaysInclusive(from, to);
  return Array.from({ length: Math.max(count, 0) }, (_, index) => addCalendarDays(from, index));
}
