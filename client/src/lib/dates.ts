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
