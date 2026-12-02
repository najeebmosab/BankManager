/**
 * BR-AUTH-06 and S4-10, applied only when a password is set. The common and
 * compromised password part of the rule is not met while S4-9 is deferred.
 */
import type { BlocklistSource } from './blocklist.js';

export const MIN_PASSWORD_CODE_POINTS = 15;
/** bcrypt reads no further; longer input is refused, never truncated. */
export const MAX_PASSWORD_BYTES = 72;
/**
 * Longer input is refused before it is normalized, whose cost can grow faster than
 * the length. Normalization joins only a few code points into one, so nothing this
 * long could come within `MAX_PASSWORD_BYTES`.
 */
export const MAX_PASSWORD_INPUT_CHARACTERS = 1024;

const PRODUCT_NAME = 'BankManager';
const MIN_TOKEN_LETTERS = 4;
const MAX_REPEATED_UNIT = 4;

export type PasswordRefusalReason =
  'too_short' | 'too_long' | 'contains_nul' | 'context_words' | 'repetition' | 'listed';

/**
 * The approved wording (decision D4). D4 words no refusal for `contains_nul` or
 * `listed`: those two are the interim texts of the implementation design, section 6,
 * until the owner decides them.
 */
export const PASSWORD_REFUSAL_MESSAGES: Readonly<Record<PasswordRefusalReason, string>> = {
  too_short: 'Use at least 15 characters.',
  too_long:
    'This password is too long: the limit is 72 bytes, and non-Latin characters use more than one.',
  contains_nul: 'This password contains a character that is not allowed.',
  context_words:
    'This password is built only from the bank name or your email address. Choose a different one.',
  repetition: 'This password repeats a short pattern. Choose a different one.',
  listed: 'Choose a different password.',
};

export interface PasswordContext {
  readonly email: string;
  /** The configured bank name. */
  readonly bankName: string;
}

export type PasswordCheck =
  | { readonly accepted: true; readonly password: string }
  | { readonly accepted: false; readonly reason: PasswordRefusalReason };

export function normalizePassword(password: string): string {
  return password.normalize('NFC');
}

/** Whether a normalized password can be given to bcrypt without losing any of it. */
export function isHashablePassword(normalized: string): boolean {
  return (
    normalized !== '' &&
    !normalized.includes('\0') &&
    Buffer.byteLength(normalized, 'utf8') <= MAX_PASSWORD_BYTES
  );
}

/** Code points, as BR-AUTH-06 and S4-10 count, not graphemes or UTF-16 units. */
const codePoints = (text: string) => Array.from(text);

const lettersOf = (text: string) =>
  (text.normalize('NFC').toLowerCase().match(/\p{L}/gu) ?? []).join('');

function contextTokens({ email, bankName }: PasswordContext): ReadonlySet<string> {
  const at = email.lastIndexOf('@');
  const localPart = (at < 0 ? email : email.slice(0, at)).normalize('NFC');
  const candidates = [
    PRODUCT_NAME,
    bankName,
    ...bankName.split(/\s+/u),
    localPart,
    ...localPart.split(/\P{L}+/u),
  ];
  return new Set(
    candidates.map(lettersOf).filter((token) => codePoints(token).length >= MIN_TOKEN_LETTERS),
  );
}

/** Whether the letters of the password are entirely a sequence of context tokens. */
function isBuiltFromContext(password: string, context: PasswordContext): boolean {
  const letters = lettersOf(password);
  const tokens = Array.from(contextTokens(context));
  const reachable = new Set([0]);
  for (let start = 0; start < letters.length; start += 1) {
    if (!reachable.has(start)) continue;
    for (const token of tokens) {
      if (letters.startsWith(token, start)) reachable.add(start + token.length);
    }
  }
  return letters !== '' && reachable.has(letters.length);
}

/** One unit of one to four code points through the whole password, last one partial. */
function isShortRepetition(password: string): boolean {
  const points = codePoints(password.toLowerCase());
  for (let unit = 1; unit <= MAX_REPEATED_UNIT && unit < points.length; unit += 1) {
    if (points.every((point, index) => index < unit || point === points[index - unit])) {
      return true;
    }
  }
  return false;
}

/** The rules that need no list. The first failing rule is reported. */
export function checkPasswordRules(password: string, context: PasswordContext): PasswordCheck {
  const refuse = (reason: PasswordRefusalReason): PasswordCheck => ({ accepted: false, reason });
  if (codePoints(password).length > MAX_PASSWORD_INPUT_CHARACTERS) return refuse('too_long');
  const normalized = normalizePassword(password);

  if (codePoints(normalized).length < MIN_PASSWORD_CODE_POINTS) return refuse('too_short');
  if (Buffer.byteLength(normalized, 'utf8') > MAX_PASSWORD_BYTES) return refuse('too_long');
  if (normalized.includes('\0')) return refuse('contains_nul');
  if (isBuiltFromContext(normalized, context)) return refuse('context_words');
  if (isShortRepetition(normalized)) return refuse('repetition');
  return { accepted: true, password: normalized };
}

/**
 * The whole policy. The list is consulted only for a password that passes the rules;
 * a failing source rejects with 503, so no password is accepted unchecked.
 */
export async function checkPassword(
  password: string,
  context: PasswordContext,
  blocklist: BlocklistSource,
): Promise<PasswordCheck> {
  const result = checkPasswordRules(password, context);
  if (!result.accepted) return result;
  if (await blocklist.isListed(result.password)) return { accepted: false, reason: 'listed' };
  return result;
}
