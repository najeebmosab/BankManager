import mongoose from 'mongoose';

/**
 * The application's own Mongoose instance. Every model and connection uses it, so the
 * settings below apply regardless of import order.
 *
 * Documented limits: update validators do not run for `$inc` and several other
 * operators. Critical invariants are therefore also enforced by collection validators,
 * unique indexes, and conditional atomic update filters.
 */
export const odm = new mongoose.Mongoose();

odm.set('strictQuery', 'throw');
odm.set('runValidators', true);
// Operator objects in filters are neutralized. Server-built operators are marked
// explicitly with `odm.trusted()`.
odm.set('sanitizeFilter', true);
// Collections and indexes are created only by the explicit initialization step.
odm.set('autoIndex', false);
odm.set('autoCreate', false);
// A query without a connection fails immediately instead of waiting.
odm.set('bufferCommands', false);

/** Money is stored as BSON int64 and must arrive as a `bigint`: no implicit conversion. */
mongoose.Schema.Types.BigInt.cast((value: unknown) => {
  if (value === null || value === undefined || typeof value === 'bigint') return value;
  throw new TypeError('expected a bigint');
});

/** Strings are never produced from numbers or objects (for example a national ID). */
mongoose.Schema.Types.String.cast((value: unknown) => {
  if (value === null || value === undefined || typeof value === 'string') return value;
  throw new TypeError('expected a string');
});

export const { Schema, Types } = mongoose;
export const mongo = mongoose.mongo;
