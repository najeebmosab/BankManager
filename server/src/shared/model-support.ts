/** Building blocks shared by the models and their collection definitions. No feature rules. */
import mongoose, { type Schema as MongooseSchema } from 'mongoose';
import { z } from 'zod';

export interface IndexDefinition {
  readonly name: string;
  readonly key: Readonly<Record<string, 1 | -1>>;
  readonly unique?: true;
  readonly partialFilterExpression?: Readonly<Record<string, unknown>>;
  readonly expireAfterSeconds?: number;
  readonly collation?: { readonly locale: string; readonly strength: number };
}

/** What the initialization step creates and verifies for one collection. */
export interface CollectionDefinition {
  readonly name: string;
  readonly validator: Readonly<Record<string, unknown>>;
  readonly indexes: readonly IndexDefinition[];
}

/** Schema options every model uses (specification 08 §1). */
export const SCHEMA_OPTIONS = {
  strict: 'throw',
  strictQuery: 'throw',
  versionKey: false,
  autoIndex: false,
  autoCreate: false,
} as const;

// ---- $jsonSchema fragments -------------------------------------------------

export const bson = {
  objectId: { bsonType: 'objectId' },
  nullableObjectId: { bsonType: ['objectId', 'null'] },
  date: { bsonType: 'date' },
  nullableDate: { bsonType: ['date', 'null'] },
  bool: { bsonType: 'bool' },
  counter: { bsonType: 'int', minimum: 0 },
  sha256: { bsonType: 'string', pattern: '^[0-9a-f]{64}$' },
  nullableSha256: { bsonType: ['string', 'null'], pattern: '^[0-9a-f]{64}$' },
  money: (minimum: number, maximum: number) => ({ bsonType: 'long', minimum, maximum }),
  /** A trimmed string with a length in characters. */
  text: (minLength: number, maxLength: number) => ({
    bsonType: 'string',
    minLength,
    maxLength,
    pattern: '^(\\S([\\s\\S]*\\S)?)?(?![\\s\\S])',
  }),
  /** A trimmed string without line breaks. */
  line: (minLength: number, maxLength: number) => ({
    bsonType: 'string',
    minLength,
    maxLength,
    pattern: '^(\\S([^\\r\\n]*\\S)?)?(?![\\s\\S])',
  }),
  enumOf: (values: readonly (string | null)[]) => ({ enum: [...values] }),
};

export const EMAIL_MAX_LENGTH = 254;
export const PHONE_PATTERN = /^\+?[0-9]{7,15}$/;

/** Lowercase ASCII addresses, matching what the application validator accepts. */
export const emailBson = {
  bsonType: 'string',
  maxLength: EMAIL_MAX_LENGTH,
  pattern: "^[a-z0-9_'+.-]*[a-z0-9_+-]@([a-z0-9][a-z0-9-]*\\.)+[a-z]{2,}$",
};

export const phoneBson = { bsonType: 'string', pattern: PHONE_PATTERN.source };

/**
 * In the database's regular expressions a final `$` also matches before a trailing
 * newline. Every validator pattern is therefore anchored to the true end.
 */
function anchorPatterns(node: unknown): unknown {
  if (Array.isArray(node)) return node.map(anchorPatterns);
  if (typeof node !== 'object' || node === null) return node;
  return Object.fromEntries(
    Object.entries(node).map(([key, value]) => [
      key,
      key === 'pattern' && typeof value === 'string'
        ? value.replace(/\$$/, '(?![\\s\\S])')
        : anchorPatterns(value),
    ]),
  );
}

/** Every document is closed: unknown fields are rejected by the database as well. */
export function closedDocument(
  required: readonly string[],
  properties: Readonly<Record<string, unknown>>,
): Record<string, unknown> {
  return {
    bsonType: 'object',
    additionalProperties: false,
    required: ['_id', ...required],
    properties: { _id: { bsonType: 'objectId' }, ...(anchorPatterns(properties) as object) },
  };
}

// ---- Mongoose field options ------------------------------------------------

/** Length in Unicode code points, matching the database validator. */
export function lengthBetween(minimum: number, maximum: number) {
  return {
    validator: (value: string) => {
      const length = Array.from(value).length;
      return length >= minimum && length <= maximum;
    },
    message: `must have ${String(minimum)} to ${String(maximum)} characters`,
  };
}

export const singleLine = {
  validator: (value: string) => !/[\r\n]/.test(value),
  message: 'must be a single line',
};

export const requiredText = (minimum: number, maximum: number) =>
  ({
    type: String,
    required: true,
    trim: true,
    validate: lengthBetween(minimum, maximum),
  }) as const;

const email = z.email();

export const emailField = {
  type: String,
  required: true,
  trim: true,
  lowercase: true,
  maxlength: EMAIL_MAX_LENGTH,
  validate: {
    validator: (value: string) => email.safeParse(value).success,
    message: 'must be a valid email address',
  },
} as const;

export const phoneField = {
  type: String,
  required: true,
  trim: true,
  match: [PHONE_PATTERN, 'must be an optional + followed by 7 to 15 digits'],
} as const;

/** A schema without HTTP behaviour removes these paths from every JSON serialization. */
export function hideInJson(paths: readonly string[]) {
  return {
    transform: (_document: unknown, result: Record<string, unknown>) => {
      for (const path of paths) Reflect.deleteProperty(result, path);
      return result;
    },
  };
}

/**
 * Assigns fixed starting values to new documents only. A schema `default` cannot be used
 * on an immutable path: with `strict: 'throw'`, Mongoose applies it while loading a
 * stored document and then rejects that document as an attempted change.
 */
export function setOnCreate<T>(
  schema: MongooseSchema<T>,
  values: Readonly<Record<string, unknown>>,
): void {
  schema.pre('validate', function () {
    if (!this.isNew) return;
    for (const [path, value] of Object.entries(values)) {
      // A value that failed to cast is also unset: assigning here would erase its error.
      if (this.get(path) === undefined && this.$isValid(path)) this.set(path, value);
    }
  });
}

function sanitize(filter: unknown): void {
  if (typeof filter === 'object' && filter !== null) mongoose.sanitizeFilter(filter);
}

export class ReplacementViolation extends Error {
  override readonly name = 'ReplacementViolation';

  constructor(collection: string) {
    super(`Documents in ${collection} cannot be replaced.`);
  }
}

/**
 * Mongoose does not apply `immutable` to replacement operations, so they are refused.
 * Like every hook, this does not cover direct driver calls.
 */
export function refuseReplacement<T>(schema: MongooseSchema<T>, collection: string): void {
  const refuse = () => {
    throw new ReplacementViolation(collection);
  };
  schema.pre(['replaceOne', 'findOneAndReplace'], { document: false, query: true }, refuse);
  // `sanitizeFilter` is not applied to bulk writes by Mongoose, so it is applied here.
  schema.pre('bulkWrite', function (operations) {
    for (const operation of operations) {
      if ('replaceOne' in operation) refuse();
      if ('updateOne' in operation) sanitize(operation.updateOne.filter);
      if ('updateMany' in operation) sanitize(operation.updateMany.filter);
      if ('deleteOne' in operation) sanitize(operation.deleteOne.filter);
      if ('deleteMany' in operation) sanitize(operation.deleteMany.filter);
    }
  });
}

export class AppendOnlyViolation extends Error {
  override readonly name = 'AppendOnlyViolation';

  constructor(collection: string) {
    super(`Records in ${collection} cannot be changed or deleted.`);
  }
}

/**
 * Rejects Mongoose updates and deletions of an append-only model. This is a guard rail:
 * it does not cover direct driver calls. The enforcing control is the runtime database
 * user, which has no update or remove privilege on these collections.
 */
export function makeAppendOnly<T>(schema: MongooseSchema<T>, collection: string): void {
  const refuse = () => {
    throw new AppendOnlyViolation(collection);
  };
  schema.pre(
    [
      'updateOne',
      'updateMany',
      'findOneAndUpdate',
      'replaceOne',
      'findOneAndReplace',
      'deleteOne',
      'deleteMany',
      'findOneAndDelete',
    ],
    { document: false, query: true },
    refuse,
  );
  schema.pre(['updateOne', 'deleteOne'], { document: true, query: false }, refuse);
  schema.pre('save', function () {
    if (!this.isNew) refuse();
  });
  schema.pre('bulkWrite', refuse);
}
