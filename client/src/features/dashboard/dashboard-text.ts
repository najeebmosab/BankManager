import { ApiError } from '@/lib/api-error';
import { formatCount } from '@/lib/money';
import { AGGREGATE_OUT_OF_RANGE } from './dashboard-model';

/** "1 deposit", "3 deposits". */
export function countOf(count: number, noun: string): string {
  return `${formatCount(count)} ${noun}${count === 1 ? '' : 's'}`;
}

/** The server refused a total it cannot calculate exactly: no figure may be shown. */
export function isOutOfRange(error: unknown): boolean {
  return error instanceof ApiError && error.code === AGGREGATE_OUT_OF_RANGE;
}

export function requestIdOf(error: unknown): string | undefined {
  return error instanceof ApiError ? error.requestId : undefined;
}
