/**
 * Explicit creation and verification of collections, validators, and indexes. Nothing
 * is dropped: an index that exists with a different definition makes initialization
 * fail, so that a person decides what to do.
 */
import { isDeepStrictEqual } from 'node:util';
import type { Connection } from 'mongoose';
import { describeDatabaseError } from '../shared/database-errors.js';
import type { CollectionDefinition, IndexDefinition } from '../shared/model-support.js';
import { COLLECTIONS } from './collections.js';

type Database = NonNullable<Connection['db']>;

const NAMESPACE_EXISTS = 48;

export const VALIDATION_SETTINGS = {
  validationLevel: 'strict',
  validationAction: 'error',
} as const;

export interface ExistingCollection {
  readonly name: string;
  readonly type?: string;
  readonly options?: {
    readonly capped?: unknown;
    readonly collation?: unknown;
    readonly timeseries?: unknown;
    readonly validator?: unknown;
    readonly validationLevel?: unknown;
    readonly validationAction?: unknown;
  };
}

async function existingCollections(db: Database): Promise<Map<string, ExistingCollection>> {
  const found: ExistingCollection[] = await db.listCollections({}, { nameOnly: false }).toArray();
  return new Map(found.map((collection) => [collection.name, collection]));
}

function validatorMatches(existing: ExistingCollection, definition: CollectionDefinition) {
  const options = existing.options ?? {};
  return (
    isDeepStrictEqual(options.validator, definition.validator) &&
    (options.validationLevel ?? 'strict') === VALIDATION_SETTINGS.validationLevel &&
    (options.validationAction ?? 'error') === VALIDATION_SETTINGS.validationAction
  );
}

export interface InitializationResult {
  readonly created: string[];
  readonly validatorsUpdated: string[];
}

export async function initializeSchema(
  connection: Connection,
  definitions: readonly CollectionDefinition[] = COLLECTIONS,
): Promise<InitializationResult> {
  const db = requireDatabase(connection);
  const existing = await existingCollections(db);
  const result: InitializationResult = { created: [], validatorsUpdated: [] };

  for (const definition of definitions) {
    const options = { validator: { ...definition.validator }, ...VALIDATION_SETTINGS };
    let current = existing.get(definition.name);

    if (current === undefined) {
      try {
        await db.createCollection(definition.name, options);
        result.created.push(definition.name);
      } catch (error) {
        // Created by a concurrent run: apply the validator below.
        if (describeDatabaseError(error).code !== NAMESPACE_EXISTS) throw error;
        current = { name: definition.name };
      }
    }
    if (current !== undefined && !validatorMatches(current, definition)) {
      await db.command({ collMod: definition.name, ...options });
      result.validatorsUpdated.push(definition.name);
    }

    if (definition.indexes.length > 0) {
      await db
        .collection(definition.name)
        .createIndexes(
          definition.indexes.map(({ key, ...index }) => ({ ...index, key: { ...key } })),
        );
    }
  }
  return result;
}

export interface ExistingIndex {
  readonly name?: string;
  readonly key: Readonly<Record<string, unknown>>;
  readonly unique?: unknown;
  readonly sparse?: unknown;
  readonly hidden?: unknown;
  readonly partialFilterExpression?: unknown;
  readonly expireAfterSeconds?: unknown;
  readonly collation?: { readonly locale?: unknown; readonly strength?: unknown };
}

/** Everything that decides how an index behaves, in a comparable form. */
function signature(index: ExistingIndex | IndexDefinition) {
  const found: ExistingIndex = index;
  const expiry = found.expireAfterSeconds;
  return {
    key: Object.entries(found.key).map(([field, direction]) => `${field}:${String(direction)}`),
    unique: found.unique === true,
    sparse: found.sparse === true,
    hidden: found.hidden === true,
    partial: found.partialFilterExpression ?? null,
    expireAfterSeconds: expiry === undefined ? null : Number(expiry),
    collation:
      found.collation === undefined
        ? null
        : { locale: found.collation.locale, strength: Number(found.collation.strength) },
  };
}

function isExistingIndex(value: unknown): value is ExistingIndex {
  return typeof value === 'object' && value !== null && 'key' in value;
}

export async function listIndexes(connection: Connection, name: string): Promise<ExistingIndex[]> {
  const found: unknown[] = await requireDatabase(connection)
    .collection(name)
    .listIndexes()
    .toArray();
  return found.filter(isExistingIndex);
}

/**
 * Options that change what a collection does and that `collMod` cannot undo: a capped
 * collection discards old documents, and a collation changes what counts as equal.
 */
function unsafeOptions(existing: ExistingCollection): boolean {
  const { capped, collation, timeseries } = existing.options ?? {};
  return (
    (existing.type ?? 'collection') !== 'collection' ||
    capped === true ||
    collation !== undefined ||
    timeseries !== undefined
  );
}

/** Read-only comparison of the database with the definitions. Empty means exact. */
export async function findSchemaProblems(
  connection: Connection,
  definitions: readonly CollectionDefinition[] = COLLECTIONS,
): Promise<string[]> {
  const db = requireDatabase(connection);
  const existing = await existingCollections(db);
  const problems: string[] = [];

  for (const definition of definitions) {
    const current = existing.get(definition.name);
    if (current === undefined) {
      problems.push(`missing collection ${definition.name}`);
      continue;
    }
    if (unsafeOptions(current)) {
      problems.push(`unsafe collection options on ${definition.name}`);
    }
    if (!validatorMatches(current, definition)) {
      problems.push(`validator differs on ${definition.name}`);
    }
    const indexes = new Map(
      (await listIndexes(connection, definition.name)).map((index) => [index.name, index]),
    );
    indexes.delete('_id_');
    for (const expected of definition.indexes) {
      const actual = indexes.get(expected.name);
      if (actual === undefined) {
        problems.push(`missing index ${definition.name}.${expected.name}`);
      } else if (!isDeepStrictEqual(signature(actual), signature(expected))) {
        problems.push(`index differs: ${definition.name}.${expected.name}`);
      }
      indexes.delete(expected.name);
    }
    for (const name of indexes.keys()) {
      problems.push(`unexpected index ${definition.name}.${String(name)}`);
    }
  }

  const expectedNames = new Set(definitions.map((definition) => definition.name));
  for (const name of existing.keys()) {
    if (!expectedNames.has(name) && !name.startsWith('system.')) {
      problems.push(`unexpected collection ${name}`);
    }
  }
  return problems;
}

function requireDatabase(connection: Connection): Database {
  if (connection.db === undefined) throw new Error('The database connection is not open.');
  return connection.db;
}
