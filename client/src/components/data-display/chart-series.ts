/**
 * Fills of chart series and distribution parts (D9-09). The three movement series differ
 * by pattern as well as colour: `deposit` solid, `withdrawal` hatched, `transfer`
 * outlined. Among the distribution tones `success`, `primary`, and `neutral` are all
 * solid and differ by colour only, so every distribution also lists each value and its
 * share as text (WCAG 1.4.1); `warning` is hatched and `info` outlined. The utilities are defined in styles/theme.css from the design tokens.
 */
export type SeriesTone = 'deposit' | 'withdrawal' | 'transfer';

export type SwatchTone = SeriesTone | 'primary' | 'success' | 'warning' | 'info' | 'neutral';

export const SWATCH_FILL: Readonly<Record<SwatchTone, string>> = {
  deposit: 'series-deposit',
  withdrawal: 'series-withdrawal',
  transfer: 'series-transfer',
  primary: 'series-primary',
  success: 'series-success',
  warning: 'series-warning',
  info: 'series-info',
  neutral: 'series-neutral',
};

/** A whole percentage of a part, for text beside a distribution; 0 when nothing is counted. */
export function shareOf(value: number, total: number): number {
  return total > 0 ? Math.round((value / total) * 100) : 0;
}

/**
 * The top of a value axis (prototype `ui.barChart`): small counts get an even maximum so
 * that the middle label is distinct; an empty series still has a scale.
 */
export function axisMaximum(peak: number): number {
  if (peak < 2) return 2;
  if (peak < 10) return peak + (peak % 2);
  return peak;
}
