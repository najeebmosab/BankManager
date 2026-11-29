export const PAGE_SIZES = [20, 50, 100] as const;

export type PageSize = (typeof PAGE_SIZES)[number];

export const DEFAULT_PAGE_SIZE: PageSize = 20;

/** At least 1, also for an empty or nonsensical total. */
export function getPageCount(total: number, pageSize: number): number {
  const pages = Math.ceil(total / pageSize);
  return Number.isFinite(pages) && pages > 1 ? pages : 1;
}
