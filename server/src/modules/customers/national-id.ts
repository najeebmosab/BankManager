/** National ID rules (OI-10). Synthetic values only; there is no checksum or KYC check. */
export const NATIONAL_ID_PATTERN = /^\d{9}$/;
const VISIBLE_DIGITS = 4;

/** Only the last four digits stay visible. Anything unexpected is masked completely. */
export function maskNationalId(value: string): string {
  if (!NATIONAL_ID_PATTERN.test(value)) return '*'.repeat(9);
  return `${'*'.repeat(value.length - VISIBLE_DIGITS)}${value.slice(-VISIBLE_DIGITS)}`;
}

/**
 * A national ID may only be searched as a complete value, so partial searches cannot
 * reconstruct a masked one. Returns the exact value to match, or `undefined`.
 */
export function exactNationalIdSearch(term: string): string | undefined {
  const trimmed = term.trim();
  return NATIONAL_ID_PATTERN.test(trimmed) ? trimmed : undefined;
}
