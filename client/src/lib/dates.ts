/** Business dates are shown in Asia/Jerusalem as "27 Nov 2026, 14:05". */
export const BUSINESS_TIME_ZONE = 'Asia/Jerusalem';
export const EMPTY_VALUE = '—';

const dateFormat = new Intl.DateTimeFormat('en-GB', {
  timeZone: BUSINESS_TIME_ZONE,
  day: '2-digit',
  month: 'short',
  year: 'numeric',
});
const timeFormat = new Intl.DateTimeFormat('en-GB', {
  timeZone: BUSINESS_TIME_ZONE,
  hour: '2-digit',
  minute: '2-digit',
  hourCycle: 'h23',
});

function toDate(iso: string | null | undefined): Date | null {
  if (!iso) return null;
  const date = new Date(iso);
  return Number.isNaN(date.getTime()) ? null : date;
}

export function formatDate(iso: string | null | undefined): string {
  const date = toDate(iso);
  return date ? dateFormat.format(date) : EMPTY_VALUE;
}

export function formatDateTime(iso: string | null | undefined): string {
  const date = toDate(iso);
  return date ? `${dateFormat.format(date)}, ${timeFormat.format(date)}` : EMPTY_VALUE;
}

/*
 * Business dates (`YYYY-MM-DD`, Asia/Jerusalem) of the dashboard and the reports
 * (BR-RPT-03). They are calendar dates: arithmetic on them uses UTC midnights, so
 * daylight saving can never shift a day.
 */
const DAY_MS = 86_400_000;
const BUSINESS_DATE = /^\d{4}-\d{2}-\d{2}$/;

const calendarFormat = new Intl.DateTimeFormat('en-CA', {
  timeZone: BUSINESS_TIME_ZONE,
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
});
const shortDateFormat = new Intl.DateTimeFormat('en-GB', {
  timeZone: 'UTC',
  day: '2-digit',
  month: 'short',
});
const longDateFormat = new Intl.DateTimeFormat('en-GB', {
  timeZone: 'UTC',
  day: '2-digit',
  month: 'short',
  year: 'numeric',
});

/** A real calendar date written `YYYY-MM-DD`. */
export function isBusinessDate(text: string): boolean {
  if (!BUSINESS_DATE.test(text)) return false;
  const time = Date.parse(`${text}T00:00:00Z`);
  return !Number.isNaN(time) && new Date(time).toISOString().startsWith(text);
}

/** The Asia/Jerusalem business date of an instant, for example today's. */
export function businessDateOf(instant: Date): string {
  const parts = Object.fromEntries(
    calendarFormat.formatToParts(instant).map((part) => [part.type, part.value]),
  );
  return `${parts.year ?? ''}-${parts.month ?? ''}-${parts.day ?? ''}`;
}

/** The business date `days` calendar days after `date` (before it when negative). */
export function addBusinessDays(date: string, days: number): string {
  return new Date(Date.parse(`${date}T00:00:00Z`) + days * DAY_MS).toISOString().slice(0, 10);
}

/** Calendar days from `from` to `to`, both included. */
export function inclusiveDays(from: string, to: string): number {
  return (Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / DAY_MS + 1;
}

/** "27 Nov 2026" for a business date; an em dash when it is not one. */
export function formatBusinessDate(date: string): string {
  return isBusinessDate(date) ? longDateFormat.format(new Date(`${date}T00:00:00Z`)) : EMPTY_VALUE;
}

/** "27 Nov", for chart axes. */
export function formatShortBusinessDate(date: string): string {
  return isBusinessDate(date) ? shortDateFormat.format(new Date(`${date}T00:00:00Z`)) : EMPTY_VALUE;
}
