/**
 * Guard against sensitive data in audit change information (BR-AUD-03). The Stage 04
 * audit writer will additionally allowlist the fields recorded for each action.
 */
export const REDACTED = '[REDACTED]';

/** Personal data: only the fact of a change is recorded. */
export const PERSONAL_FIELDS = ['nationalId', 'email', 'phone', 'dateOfBirth', 'address'] as const;

/** Never recorded, whatever the value. Compared without case, `_`, or `-`. */
const FORBIDDEN_KEY =
  /password|passwd|secret|token|cookie|authorization|credential|idempotencykey|fingerprint|connectionstring|mongodburi|privatekey|resetlink|activationlink/;
export const FORBIDDEN_TOP_LEVEL_FIELDS = [
  'password',
  'passwordHash',
  'newPassword',
  'currentPassword',
  'token',
  'tokenHash',
  'refreshToken',
  'refreshTokenHash',
  'previousTokenHash',
  'accessToken',
  'credentialToken',
  'idempotencyKey',
  'requestFingerprint',
  'cookie',
  'secret',
  'connectionString',
] as const;

/** Each of these takes time in proportion to the length of the value, whatever it is. */
const SECRET_VALUES = [
  /mongodb(\+srv)?:\/\//i,
  /\$2[aby]\$\d{2}\$/,
  /-----BEGIN [A-Z ]*PRIVATE KEY-----/,
  /[?#&]token=/i,
];

const NOT_BASE64URL = /[^\w-]/;
const TOKEN_PAYLOAD = /^[\w-]{5,}$/;
const TOKEN_HEADER_START = /\beyJ/;
/** `eyJ` and at least five more characters. */
const MIN_TOKEN_HEADER = 8;

/**
 * Whether the value holds the form of a JSON web token,
 * `\beyJ[\w-]{5,}\.[\w-]{5,}\.`. Written as steps: as one expression it takes
 * quadratic time on input such as a long run of `eyJ-`.
 */
function holdsWebToken(value: string): boolean {
  const parts = value.split('.');
  // A header and a payload, each followed by a dot.
  for (let index = 0; index + 2 < parts.length; index += 1) {
    const header = parts[index]?.split(NOT_BASE64URL).at(-1) ?? '';
    // The first start leaves the longest header, so no later one needs a look.
    const start = header.search(TOKEN_HEADER_START);
    if (start < 0 || header.length - start < MIN_TOKEN_HEADER) continue;
    if (TOKEN_PAYLOAD.test(parts[index + 1] ?? '')) return true;
  }
  return false;
}

const holdsSecret = (value: string) =>
  SECRET_VALUES.some((pattern) => pattern.test(value)) || holdsWebToken(value);

const MAX_DEPTH = 4;

/** Returns the paths that must not be stored; an empty list means acceptable. */
export function findAuditChangeViolations(changes: unknown): string[] {
  const violations: string[] = [];

  const visit = (value: unknown, path: string, depth: number): void => {
    if (typeof value === 'string') {
      if (holdsSecret(value)) violations.push(path);
      return;
    }
    if (value === null || ['number', 'bigint', 'boolean'].includes(typeof value)) return;
    if (value instanceof Date) return;
    if (depth >= MAX_DEPTH || typeof value !== 'object') {
      violations.push(path);
      return;
    }
    if (Array.isArray(value)) {
      value.forEach((item, index) => {
        visit(item, `${path}.${String(index)}`, depth + 1);
      });
      return;
    }
    // Only plain objects: a class instance could hide what would be serialized.
    if (Object.getPrototypeOf(value) !== Object.prototype) {
      violations.push(path);
      return;
    }
    for (const [key, item] of Object.entries(value)) {
      const itemPath = path === '' ? key : `${path}.${key}`;
      const normalized = key.toLowerCase().replace(/[._-]/g, '');
      if (FORBIDDEN_KEY.test(normalized)) {
        violations.push(itemPath);
      } else if (PERSONAL_FIELDS.some((field) => normalized.endsWith(field.toLowerCase()))) {
        if (item !== REDACTED) violations.push(itemPath);
      } else {
        visit(item, itemPath, depth + 1);
      }
    }
  };

  if (changes !== null && (typeof changes !== 'object' || Array.isArray(changes))) return [''];
  visit(changes, '', 0);
  return violations;
}
