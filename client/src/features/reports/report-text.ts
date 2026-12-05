import { formatBusinessDate, formatDateTime } from '@/lib/dates';
import type { ReportRange } from './report-keys';

/** "29 Oct 2026 to 27 Nov 2026": both ends are included (BR-RPT-03). */
export function periodText(period: ReportRange): string {
  return `${formatBusinessDate(period.from)} to ${formatBusinessDate(period.to)}`;
}

/** Current figures are a point in time, independent of the range (BR-RPT-04). */
export function asOfText(asOf: string): string {
  return `As of ${formatDateTime(asOf)} (Asia/Jerusalem). The date range does not change these figures.`;
}
