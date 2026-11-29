/**
 * Presentation and string parsing of money. Amounts are integer agorot
 * (1 ILS = 100 agorot); no floating-point arithmetic is used (ADR-005, BR-FIN-01).
 * The server remains the authority on every limit.
 */
const MAX_TRANSACTION_MINOR = 100_000_000;
const MAX_MESSAGE = 'The maximum amount is ₪1,000,000.00.';
const MINUS = '−';

const group = (digits: string): string => digits.replace(/\B(?=(\d{3})+(?!\d))/g, ',');

export interface FormatMoneyOptions {
  /** Prefix a positive amount with "+", for signed account history. */
  signed?: boolean;
}

export function formatMoney(minor: number, options: FormatMoneyOptions = {}): string {
  if (!Number.isSafeInteger(minor)) {
    throw new RangeError('A money amount must be a whole number of agorot.');
  }
  const digits = String(Math.abs(minor)).padStart(3, '0');
  const text = `₪${group(digits.slice(0, -2))}.${digits.slice(-2)}`;
  if (minor < 0) return `${MINUS}${text}`;
  return options.signed && minor > 0 ? `+${text}` : text;
}

export function formatCount(value: number): string {
  return group(String(value));
}

export type ParsedAmount = { ok: true; minor: number } | { ok: false; error: string };

const fail = (error: string): ParsedAmount => ({ ok: false, error });

/** Parses a typed ILS amount into agorot. Rejects signs, exponents, and a third decimal. */
export function parseAmount(input: string): ParsedAmount {
  const text = input.trim().replace(/^₪\s*/, '');
  if (text === '') return fail('Enter an amount.');
  if (!/^(\d+|\d{1,3}(,\d{3})+)(\.\d*)?$/.test(text)) {
    return fail('Use digits only, for example 1250.50.');
  }
  const [whole = '', fraction = ''] = text.replaceAll(',', '').split('.');
  if (fraction.length > 2) return fail('Use at most two decimal places.');
  const digits = (whole + fraction.padEnd(2, '0')).replace(/^0+(?=\d)/, '');
  if (digits.length > 12) return fail(MAX_MESSAGE);
  const minor = Number(digits);
  if (minor < 1) return fail('The amount must be greater than ₪0.00.');
  if (minor > MAX_TRANSACTION_MINOR) return fail(MAX_MESSAGE);
  return { ok: true, minor };
}
