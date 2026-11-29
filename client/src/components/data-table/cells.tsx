/** Consistent cell content for both variants. Empty values show an em dash. */
import { Money, type MoneyProps } from '@/components/data-display/Money';
import { EMPTY_VALUE, formatDate, formatDateTime } from '@/lib/dates';
import { formatCount } from '@/lib/money';
import { cn } from '@/lib/utils';

type Text = string | null | undefined;
type Amount = number | null | undefined;

export function TextCell({ value }: { value: Text }) {
  return <>{value === null || value === undefined || value === '' ? EMPTY_VALUE : value}</>;
}

/** Give the column the `NUMERIC_COLUMN` meta so that it is right aligned. */
export function MoneyCell({
  minor,
  ...props
}: Omit<MoneyProps, 'minor' | 'size'> & { minor: Amount }) {
  return minor === null || minor === undefined ? (
    <>{EMPTY_VALUE}</>
  ) : (
    <Money minor={minor} {...props} />
  );
}

/** Give the column the `NUMERIC_COLUMN` meta. */
export function CountCell({ value }: { value: Amount }) {
  return <>{value === null || value === undefined ? EMPTY_VALUE : formatCount(value)}</>;
}

export function DateCell({ iso }: { iso: Text }) {
  return <span className="whitespace-nowrap">{formatDate(iso)}</span>;
}

export function DateTimeCell({ iso }: { iso: Text }) {
  return <span className="whitespace-nowrap">{formatDateTime(iso)}</span>;
}

/** A value with a secondary line, for example a name over an identifier. */
export function StackedCell({ primary, secondary }: { primary: Text; secondary?: Text }) {
  return (
    <span className="flex min-w-0 flex-col">
      <span>
        <TextCell value={primary} />
      </span>
      {secondary ? (
        <span className="text-xs text-fg-muted group-hover/row:text-fg-on-soft">{secondary}</span>
      ) : null}
    </span>
  );
}

/**
 * A long value cut to one line in the table, with the full text in `title`; the record
 * list wraps it. Never for amounts, statuses, or identifiers, and the detail view must
 * show it in full.
 */
export function ClippedCell({ value }: { value: Text }) {
  if (!value) return <>{EMPTY_VALUE}</>;
  return (
    <span
      title={value}
      className={cn(
        'block max-w-64 truncate @max-[48rem]/table:max-w-44',
        '@max-[40rem]/table:max-w-none @max-[40rem]/table:whitespace-normal',
      )}
    >
      {value}
    </span>
  );
}
