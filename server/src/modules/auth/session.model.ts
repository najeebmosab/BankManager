import type { Types as MongooseTypes } from 'mongoose';
import {
  bson,
  closedDocument,
  type CollectionDefinition,
  hideInJson,
  SCHEMA_OPTIONS,
  refuseReplacement,
} from '../../shared/model-support.js';
import { odm, Schema } from '../../shared/odm.js';

/** `email_change` is reserved: sign-in email changes are not supported (OI-27). */
export const SESSION_REVOKED_REASONS = [
  'logout',
  'password_change',
  'password_reset',
  'employee_deactivated',
  'email_change',
  'reuse_detected',
  'replaced_at_sign_in',
] as const;

/** One document per sign-in. Only hashes of refresh tokens are ever stored. */
export interface Session {
  employeeId: MongooseTypes.ObjectId;
  refreshTokenHash: string;
  previousTokenHash: string | null;
  rotatedAt: Date | null;
  rotationCount: number;
  rememberMe: boolean;
  /** Absolute expiry. TTL removal is asynchronous: every use must check this value. */
  expiresAt: Date;
  revokedAt: Date | null;
  revokedReason: (typeof SESSION_REVOKED_REASONS)[number] | null;
  createdAt: Date;
  updatedAt: Date;
}

const hash = { type: String, match: /^[0-9a-f]{64}$/, select: false } as const;

const sessionSchema = new Schema<Session>(
  {
    employeeId: { type: Schema.Types.ObjectId, ref: 'Employee', required: true, immutable: true },
    refreshTokenHash: { ...hash, required: true },
    previousTokenHash: { ...hash, default: null },
    rotatedAt: { type: Date, default: null },
    rotationCount: { type: Schema.Types.Int32, required: true, default: 0 },
    rememberMe: { type: Boolean, required: true, immutable: true },
    expiresAt: { type: Date, required: true, immutable: true },
    revokedAt: { type: Date, default: null },
    revokedReason: { type: String, default: null, enum: [...SESSION_REVOKED_REASONS, null] },
  },
  {
    ...SCHEMA_OPTIONS,
    collection: 'sessions',
    timestamps: true,
    toJSON: hideInJson(['refreshTokenHash', 'previousTokenHash']),
  },
);

sessionSchema.pre('validate', function () {
  if ((this.revokedAt === null) !== (this.revokedReason === null)) {
    this.invalidate('revokedReason', 'must be set exactly when the session is revoked');
  }
});

refuseReplacement(sessionSchema, 'sessions');

export const SessionModel = odm.model('Session', sessionSchema);

/** The check every future use of a session must make, independently of TTL removal. */
export function isSessionUsable(
  session: Pick<Session, 'expiresAt' | 'revokedAt'>,
  now: Date = new Date(),
): boolean {
  return session.revokedAt === null && session.expiresAt.getTime() > now.getTime();
}

export const sessionCollection: CollectionDefinition = {
  name: 'sessions',
  validator: {
    $jsonSchema: closedDocument(
      [
        'employeeId',
        'refreshTokenHash',
        'previousTokenHash',
        'rotatedAt',
        'rotationCount',
        'rememberMe',
        'expiresAt',
        'revokedAt',
        'revokedReason',
        'createdAt',
        'updatedAt',
      ],
      {
        employeeId: bson.objectId,
        refreshTokenHash: bson.sha256,
        previousTokenHash: bson.nullableSha256,
        rotatedAt: bson.nullableDate,
        rotationCount: bson.counter,
        rememberMe: bson.bool,
        expiresAt: bson.date,
        revokedAt: bson.nullableDate,
        revokedReason: bson.enumOf([...SESSION_REVOKED_REASONS, null]),
        createdAt: bson.date,
        updatedAt: bson.date,
      },
    ),
    $or: [
      { revokedAt: null, revokedReason: null },
      { revokedAt: { $type: 'date' }, revokedReason: { $type: 'string' } },
    ],
  },
  indexes: [
    { name: 'employeeId_revokedAt', key: { employeeId: 1, revokedAt: 1 } },
    { name: 'expiresAt_ttl', key: { expiresAt: 1 }, expireAfterSeconds: 0 },
  ],
};
