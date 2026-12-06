/**
 * Writes and reads of the `sessions` collection (11, section 4; 08 §7). Every condition
 * is in the update filter.
 */
import type { ClientSession, Types } from 'mongoose';
import { odm } from '../../shared/odm.js';
import { type Session, SessionModel } from './session.model.js';

export const SESSION_MS = 24 * 60 * 60 * 1000;
export const REMEMBERED_SESSION_MS = 7 * SESSION_MS;
/** OI-08: how long the immediately previous token is a conflict and not a reuse. */
export const REFRESH_GRACE_MS = 10_000;

type RevocationReason = NonNullable<Session['revokedReason']>;
type Id = Types.ObjectId | string;

export async function createSession(
  fields: {
    readonly id: Types.ObjectId;
    readonly employeeId: Types.ObjectId;
    readonly refreshTokenHash: string;
    readonly rememberMe: boolean;
    readonly now: Date;
    /** Shorter than the standard lifetime only; the hosted demo uses it. */
    readonly lifetimeMs?: number;
  },
  session: ClientSession,
): Promise<{ readonly expiresAt: Date }> {
  // Absolute: rotation never extends it.
  const standard = fields.rememberMe ? REMEMBERED_SESSION_MS : SESSION_MS;
  const lifetime = Math.min(standard, fields.lifetimeMs ?? standard);
  const expiresAt = new Date(fields.now.getTime() + lifetime);
  const document = new SessionModel({
    _id: fields.id,
    employeeId: fields.employeeId,
    refreshTokenHash: fields.refreshTokenHash,
    rememberMe: fields.rememberMe,
    expiresAt,
  });
  await document.save({ session });
  return { expiresAt };
}

export function findSessionWithHashes(sessionId: Id) {
  return SessionModel.findById(sessionId).select('+refreshTokenHash +previousTokenHash').lean();
}

/** Whether the presented token is the immediately previous one, still in the window. */
export function isWithinGrace(
  session: Pick<Session, 'previousTokenHash' | 'rotatedAt'>,
  presentedHash: string,
  at: Date,
): boolean {
  return (
    session.previousTokenHash === presentedHash &&
    session.rotatedAt !== null &&
    at.getTime() - session.rotatedAt.getTime() <= REFRESH_GRACE_MS
  );
}

/**
 * The single conditional rotation. Only the caller that gets `true` may hand out the
 * new token.
 */
export async function rotateSession(
  sessionId: Id,
  currentHash: string,
  nextHash: string,
  at: Date,
): Promise<boolean> {
  const result = await SessionModel.updateOne(
    {
      _id: sessionId,
      refreshTokenHash: currentHash,
      revokedAt: null,
      expiresAt: odm.trusted({ $gt: at }),
    },
    {
      $set: { refreshTokenHash: nextHash, previousTokenHash: currentHash, rotatedAt: at },
      $inc: { rotationCount: 1 },
    },
  );
  return result.modifiedCount === 1;
}

/**
 * Writes the session inside a transaction, only while it is usable. A revocation that
 * runs at the same time then conflicts with the transaction instead of passing it.
 */
export async function claimLiveSession(
  sessionId: Id,
  at: Date,
  session: ClientSession,
): Promise<boolean> {
  const result = await SessionModel.updateOne(
    { _id: sessionId, revokedAt: null, expiresAt: odm.trusted({ $gt: at }) },
    { $set: { updatedAt: at } },
    { session },
  );
  return result.matchedCount === 1;
}

/** Revokes one session; `null` if it does not exist or was already revoked. */
export function revokeSession(
  sessionId: Id,
  reason: RevocationReason,
  at: Date,
  session: ClientSession,
) {
  return SessionModel.findOneAndUpdate(
    { _id: sessionId, revokedAt: null },
    { $set: { revokedAt: at, revokedReason: reason } },
    { session, projection: { employeeId: 1 } },
  ).lean();
}

/**
 * Revokes every session of one employee, in the transaction that changes the
 * employee's credentials or status and increments the version (08 §7).
 */
export async function revokeEmployeeSessions(
  employeeId: Types.ObjectId,
  reason: RevocationReason,
  at: Date,
  session: ClientSession,
): Promise<number> {
  if (!session.inTransaction()) throw new Error('Revoking all sessions needs a transaction.');
  const result = await SessionModel.updateMany(
    { employeeId, revokedAt: null },
    { $set: { revokedAt: at, revokedReason: reason } },
    { session },
  );
  return result.modifiedCount;
}
