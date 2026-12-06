import { EMPTY_VALUE } from '@/lib/dates';
import { cn } from '@/lib/utils';

/** One recorded field of an audit entry: before, after, or only that it changed. */
export interface ChangeRow {
  /** The stored field name; the readable `field` is only a label. */
  id?: string;
  /** A readable field name. */
  field: string;
  /** `redacted`: the value was never recorded (BR-AUD-03). */
  redacted?: boolean;
  before?: string | undefined;
  after?: string | undefined;
}

export interface ChangeDiffProps {
  rows: readonly ChangeRow[];
  className?: string;
}

const REDACTED_TEXT = 'Changed — value not recorded';

/**
 * The comparison of an audit entry (AUD-02): a table of field, before, and after, with
 * the columns headed in words. A redacted field never shows a value. Nothing here
 * renders markup from the data: values are text.
 */
export function ChangeDiff({ rows, className }: ChangeDiffProps) {
  return (
    <div className={cn('overflow-x-auto', className)}>
      <table className="w-full min-w-[22rem] border-collapse text-left text-sm">
        <caption className="sr-only">Recorded changes</caption>
        <thead>
          <tr className="text-xs text-fg-muted">
            <th scope="col" className="py-2 pe-3 font-medium">
              Field
            </th>
            <th scope="col" className="py-2 pe-3 font-medium">
              Before
            </th>
            <th scope="col" className="py-2 font-medium">
              After
            </th>
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr key={row.id ?? row.field} className="border-t border-border-subtle align-top">
              <th scope="row" className="py-2 pe-3 font-medium wrap-anywhere">
                {row.field}
              </th>
              {row.redacted ? (
                <td colSpan={2} className="py-2 text-fg-muted">
                  {REDACTED_TEXT}
                </td>
              ) : (
                <>
                  <td className="py-2 pe-3 wrap-anywhere">{row.before ?? EMPTY_VALUE}</td>
                  <td className="py-2 wrap-anywhere">{row.after ?? EMPTY_VALUE}</td>
                </>
              )}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
