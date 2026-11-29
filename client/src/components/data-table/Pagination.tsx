import { ChevronLeft, ChevronRight } from 'lucide-react';
import { useId } from 'react';
import { SelectInput } from '@/components/forms/SelectInput';
import { IconButton } from '@/components/ui/icon-button';
import { Label } from '@/components/ui/label';
import { formatCount } from '@/lib/money';
import { cn } from '@/lib/utils';
import { getPageCount, PAGE_SIZES, type PageSize } from './page-size';

export interface PaginationProps {
  /** 1-based, as the server parameter. */
  page: number;
  pageSize: PageSize;
  /** All matching records on the server. */
  total: number;
  onPageChange: (page: number) => void;
  /** The caller also returns to page 1. */
  onPageSizeChange: (pageSize: PageSize) => void;
  className?: string | undefined;
  /** Names the landmark; give each pagination a different name when a page shows several. */
  label?: string | undefined;
}

// `aria-disabled` rather than `disabled`: focus stays on the button at the last page.
const edgeClasses = [
  'aria-disabled:cursor-not-allowed aria-disabled:text-fg-muted aria-disabled:opacity-60',
  'aria-disabled:enabled:hover:bg-transparent',
].join(' ');

const sizeOptions = PAGE_SIZES.map((size) => ({ value: String(size), label: String(size) }));

export function Pagination({
  page,
  pageSize,
  total,
  onPageChange,
  onPageSizeChange,
  label = 'Pagination',
  className,
}: PaginationProps) {
  const sizeId = useId();
  const count = Number.isSafeInteger(total) && total > 0 ? total : 0;
  const pages = getPageCount(count, pageSize);
  const current = Number.isSafeInteger(page) && page > 0 ? page : 1;
  const beyond = current > pages;
  const from = (current - 1) * pageSize + 1;
  const to = Math.min(current * pageSize, count);
  const atStart = current <= 1;
  const atEnd = current >= pages;

  const shown = beyond ? '0' : `${formatCount(from)}–${formatCount(to)}`;
  const range = count === 0 ? '0 of 0' : `${shown} of ${formatCount(count)}`;

  return (
    <nav
      aria-label={label}
      className={cn(
        'flex flex-wrap items-center justify-between gap-3 text-fg-secondary',
        className,
      )}
    >
      <p>{range}</p>
      <div className="flex flex-wrap items-center gap-2">
        <div className="flex items-center gap-2">
          <Label htmlFor={sizeId} className="font-normal whitespace-nowrap">
            Rows per page
          </Label>
          <SelectInput
            id={sizeId}
            className="w-20"
            options={sizeOptions}
            value={String(pageSize)}
            onValueChange={(value) => {
              const next = PAGE_SIZES.find((size) => String(size) === value);
              if (next !== undefined) onPageSizeChange(next);
            }}
          />
        </div>
        {/* Previous, page number, and next stay together when the row wraps. */}
        <div className="flex items-center gap-2">
          <IconButton
            label="Previous page"
            aria-disabled={atStart || undefined}
            className={edgeClasses}
            onClick={() => {
              // From past the end, "previous" lands on the last page.
              if (!atStart) onPageChange(Math.min(current - 1, pages));
            }}
          >
            <ChevronLeft aria-hidden="true" />
          </IconButton>
          <span>
            {beyond
              ? 'Past the last page'
              : `Page ${formatCount(current)} of ${formatCount(pages)}`}
          </span>
          <IconButton
            label="Next page"
            aria-disabled={atEnd || undefined}
            className={edgeClasses}
            onClick={() => {
              if (!atEnd) onPageChange(current + 1);
            }}
          >
            <ChevronRight aria-hidden="true" />
          </IconButton>
        </div>
      </div>
    </nav>
  );
}
