/**
 * List parameters and the paginated envelope (10, sections 1.1 and 1.2). Query values
 * arrive as strings; a repeated parameter arrives as an array and is refused.
 */
import type { Response } from 'express';
import { z } from 'zod';

export const DEFAULT_PAGE_SIZE = 20;
export const MAX_PAGE_SIZE = 100;
/** Beyond any realistic list; it keeps `skip` bounded. */
export const MAX_PAGE = 10_000;
export const SEARCH_MAX_LENGTH = 100;
// eslint-disable-next-line no-control-regex -- the control characters are what it finds.
const CONTROL_CHARACTER = /[\u0000-\u001F\u007F]/;

const positiveInteger = (maximum: number) =>
  z
    .string()
    .regex(/^[1-9][0-9]{0,5}$/)
    .transform(Number)
    .pipe(z.int().min(1).max(maximum));

/** Paging and sorting, for a list that names no search field. */
export function pagedQueryShape<const Sort extends readonly [string, ...string[]]>(
  sortFields: Sort,
) {
  return {
    page: positiveInteger(MAX_PAGE).default(1),
    pageSize: positiveInteger(MAX_PAGE_SIZE).default(DEFAULT_PAGE_SIZE),
    sort: z.enum(sortFields).optional(),
    order: z.enum(['asc', 'desc']).optional(),
  };
}

/** The shared parameters, for a list whose sort fields are `sortFields`. */
export function listQueryShape<const Sort extends readonly [string, ...string[]]>(
  sortFields: Sort,
) {
  return {
    ...pagedQueryShape(sortFields),
    search: z
      .string()
      .trim()
      .max(SEARCH_MAX_LENGTH)
      // A control character can match no stored text, and the database refuses a NUL
      // inside an expression (G1-F3 of Stage 06).
      .refine((value) => !CONTROL_CHARACTER.test(value))
      .optional()
      .transform((value) => (value === '' ? undefined : value)),
  };
}

/** A 24-character hexadecimal identifier, in a path or a query. */
export const objectIdString = z.string().regex(/^[0-9a-f]{24}$/);

/** The text matches itself only: every regular-expression character is escaped. */
export function escapeRegExp(text: string): string {
  return text.replace(/[.*+?^${}()|[\]\\/-]/g, '\\$&');
}

export interface Page {
  readonly page: number;
  readonly pageSize: number;
}

export interface Pagination extends Page {
  readonly totalItems: number;
  readonly totalPages: number;
}

export function paginationOf({ page, pageSize }: Page, totalItems: number): Pagination {
  return { page, pageSize, totalItems, totalPages: Math.ceil(totalItems / pageSize) };
}

export function sendPage(res: Response, data: readonly object[], pagination: Pagination): void {
  res.status(200).json({ success: true, data, pagination });
}
