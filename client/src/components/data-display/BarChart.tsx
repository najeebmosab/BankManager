import { formatBusinessDate, formatShortBusinessDate } from '@/lib/dates';
import { cn } from '@/lib/utils';
import { axisMaximum, type SeriesTone, SWATCH_FILL } from './chart-series';
import { Swatch } from './Swatch';

export interface BarSeries<TKey extends string> {
  key: TKey;
  label: string;
  tone: SeriesTone;
}

export interface BarPoint<TKey extends string> {
  /** A `YYYY-MM-DD` business date (Asia/Jerusalem). */
  date: string;
  /** One non-negative value per series, for example integer agorot or a count. */
  values: Readonly<Record<TKey, number>>;
}

export interface BarChartProps<TKey extends string> {
  /** Names the chart and its table. */
  title: string;
  series: readonly BarSeries<TKey>[];
  /** Oldest first, one per business date. */
  points: readonly BarPoint<TKey>[];
  /** Axis labels and table cells, for example `formatMoney` or `formatCount`. */
  format: (value: number) => string;
  /**
   * A sentence for the chart's accessible name, for example the period totals that the
   * server returned. Without it the highest daily value is described.
   */
  summary?: string | undefined;
  className?: string | undefined;
}

/** Narrow charts draw only the last seven periods of a long series (prototype). */
const TAIL = 7;

function describe<TKey extends string>({
  title,
  series,
  points,
  format,
  summary,
}: BarChartProps<TKey>): string {
  const first = points[0];
  const last = points.at(-1);
  const period =
    first && last ? `, ${formatBusinessDate(first.date)} to ${formatBusinessDate(last.date)}` : '';
  let detail = summary;
  if (detail === undefined) {
    let best: { value: number; label: string; date: string } | null = null;
    for (const point of points) {
      for (const item of series) {
        const value = point.values[item.key];
        if (value > 0 && (best === null || value > best.value)) {
          best = { value, label: item.label, date: point.date };
        }
      }
    }
    detail = best
      ? `Highest daily value: ${format(best.value)}, ${best.label.toLowerCase()} on ${formatBusinessDate(best.date)}.`
      : 'No values in this period.';
  }
  return `${title}${period}. ${detail} Every value is listed in the table below the chart.`;
}

/**
 * A grouped bar chart per business date, drawn with plain elements like the approved
 * prototype (`ui.barChart`); no chart library (D9-09). The drawing is one image with a
 * descriptive name; "View as table" lists every value. Bars grow on entry; reduced
 * motion removes it (base.css).
 */
export function BarChart<TKey extends string>(props: BarChartProps<TKey>) {
  const { title, series, points, format, className } = props;
  const count = points.length;
  const peak = Math.max(0, ...points.flatMap((point) => series.map((s) => point.values[s.key])));
  const max = axisMaximum(peak);
  const every = Math.max(1, Math.ceil(count / 7));
  const long = count > 14;
  const dense = count > 31;

  const labelClass = (index: number) => {
    const regular = index % every === 0;
    const tail = long && index >= count - TAIL;
    const narrowShown = long ? index === count - TAIL || index === count - 1 : index % 2 === 0;
    return cn(
      'block h-5 text-2xs leading-5 whitespace-nowrap text-fg-muted',
      tail && !regular && 'invisible',
      narrowShown
        ? long && '@max-[28rem]/chart:visible @max-[28rem]/chart:flex'
        : '@max-[28rem]/chart:invisible',
      long && index === count - 1 && '@max-[28rem]/chart:justify-end',
    );
  };

  return (
    <figure className={cn('@container/figure min-w-0', className)}>
      <ul className="mb-3 flex flex-wrap gap-x-4 gap-y-2 text-sm">
        {series.map((item) => (
          <li key={item.key} className="flex items-center gap-2">
            <Swatch tone={item.tone} />
            {item.label}
          </li>
        ))}
      </ul>
      <div className="@container/chart">
        <div
          role="img"
          aria-label={describe(props)}
          className="grid h-60 grid-cols-[auto_minmax(0,1fr)] gap-2"
        >
          <div className="flex flex-col justify-between pb-5 text-right text-2xs text-fg-muted tabular-nums">
            <span>{format(max)}</span>
            <span>{format(Math.round(max / 2))}</span>
            <span>{format(0)}</span>
          </div>
          <div
            className={cn(
              'relative flex min-w-0 items-stretch',
              dense ? 'gap-px' : 'gap-[2%]',
              long && '@max-[28rem]/chart:gap-[2%]',
            )}
          >
            <span className="absolute inset-x-0 top-0 h-px bg-chart-grid" />
            <span className="absolute inset-x-0 top-[calc((100%-var(--space-5))/2)] h-px bg-chart-grid" />
            {points.map((point, index) => (
              <div
                key={point.date}
                title={`${formatShortBusinessDate(point.date)}: ${series
                  .map((item) => `${item.label} ${format(point.values[item.key])}`)
                  .join(', ')}`}
                className={cn(
                  'relative flex min-w-0 flex-[1_1_0] flex-col',
                  long && index < count - TAIL && '@max-[28rem]/chart:hidden',
                )}
              >
                <div
                  className={cn(
                    'flex flex-1 items-end justify-center border-b border-control-border',
                    dense ? 'gap-0' : 'gap-px',
                  )}
                >
                  {series.map((item) => (
                    <span
                      key={item.key}
                      data-series={item.key}
                      className={cn(
                        'max-w-5 flex-[1_1_0] origin-bottom animate-grow rounded-t-[2px]',
                        SWATCH_FILL[item.tone],
                      )}
                      style={{ height: `${((point.values[item.key] / max) * 100).toFixed(2)}%` }}
                    />
                  ))}
                </div>
                <span className={labelClass(index)}>
                  {index % every === 0 || (long && index >= count - TAIL)
                    ? formatShortBusinessDate(point.date)
                    : ''}
                </span>
              </div>
            ))}
          </div>
        </div>
      </div>
      {long ? (
        <p className="hidden text-xs text-fg-muted @max-[28rem]/figure:block">
          This chart shows the last {TAIL} of {count} periods. The table has all of them.
        </p>
      ) : null}
      <details className="mt-3">
        <summary className="min-h-8 cursor-pointer leading-8 text-primary-text touch:min-h-11 touch:leading-11">
          View as table
        </summary>
        <div
          role="region"
          aria-label={`${title} data`}
          // A scroll region must be reachable by keyboard.
          tabIndex={0}
          className="relative mt-2 max-h-64 overflow-auto rounded-control border border-border"
        >
          <table className="w-full border-collapse text-sm @max-[28rem]/figure:text-xs">
            <caption className="sr-only">{title}</caption>
            <thead className="sticky top-0 bg-surface-sunken">
              <tr>
                <th
                  scope="col"
                  className="px-3 py-2 text-left font-semibold text-fg-secondary @max-[28rem]/figure:px-1"
                >
                  Date
                </th>
                {series.map((item) => (
                  <th
                    key={item.key}
                    scope="col"
                    className="px-3 py-2 text-right font-semibold text-fg-secondary @max-[28rem]/figure:px-1"
                  >
                    {item.label}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {points.map((point) => (
                <tr key={point.date} className="border-t border-border-subtle">
                  <th
                    scope="row"
                    className="px-3 py-2 text-left font-normal whitespace-nowrap @max-[28rem]/figure:px-1"
                  >
                    {formatBusinessDate(point.date)}
                  </th>
                  {series.map((item) => (
                    <td
                      key={item.key}
                      className="px-3 py-2 text-right whitespace-nowrap tabular-nums @max-[28rem]/figure:px-1"
                    >
                      {format(point.values[item.key])}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </details>
    </figure>
  );
}
