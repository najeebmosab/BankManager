import type { Types as MongooseTypes } from 'mongoose';
import {
  bson,
  closedDocument,
  type CollectionDefinition,
  hideInJson,
  lengthBetween,
  requiredText,
  SCHEMA_OPTIONS,
  setOnCreate,
  refuseReplacement,
} from '../../shared/model-support.js';
import { odm, Schema } from '../../shared/odm.js';
import { SYSTEM_ADMINISTRATOR_KEY } from './default-roles.js';
import { PERMISSION_KEYS } from './permission-catalog.js';

export const ROLE_NAME_MIN_LENGTH = 2;
export const ROLE_NAME_MAX_LENGTH = 60;
export const ROLE_DESCRIPTION_MAX_LENGTH = 250;
/** Role names are unique regardless of letter case. Queries by name use it too. */
export const ROLE_NAME_COLLATION = { locale: 'en', strength: 2 } as const;

export interface Role {
  name: string;
  description: string;
  permissionIds: MongooseTypes.ObjectId[];
  isSystemRole: boolean;
  /** Present only on the protected role; the sole identifier used for protection. */
  systemKey?: typeof SYSTEM_ADMINISTRATOR_KEY;
  version: number;
  /** Administration guard; present only on the protected role. */
  guardVersion?: number;
  createdAt: Date;
  updatedAt: Date;
}

const roleSchema = new Schema<Role>(
  {
    name: requiredText(ROLE_NAME_MIN_LENGTH, ROLE_NAME_MAX_LENGTH),
    description: {
      type: String,
      default: '',
      trim: true,
      validate: lengthBetween(0, ROLE_DESCRIPTION_MAX_LENGTH),
    },
    permissionIds: {
      type: [{ type: Schema.Types.ObjectId, ref: 'Permission' }],
      required: true,
      default: [],
      validate: {
        validator: (ids: MongooseTypes.ObjectId[]) =>
          new Set(ids.map((id) => id.toString())).size === ids.length,
        message: 'must not contain duplicates',
      },
    },
    isSystemRole: { type: Boolean, required: true, immutable: true },
    systemKey: { type: String, enum: [SYSTEM_ADMINISTRATOR_KEY], immutable: true },
    version: { type: Schema.Types.Int32, required: true, default: 0 },
    guardVersion: { type: Schema.Types.Int32 },
  },
  {
    ...SCHEMA_OPTIONS,
    collection: 'roles',
    timestamps: true,
    toJSON: hideInJson(['version', 'guardVersion']),
  },
);

setOnCreate(roleSchema, { isSystemRole: false });
refuseReplacement(roleSchema, 'roles');

export const RoleModel = odm.model('Role', roleSchema);

/** Protection decisions use the system key, never the name or the permission set. */
export function isProtectedRole(role: { systemKey?: string | null }): boolean {
  return role.systemKey === SYSTEM_ADMINISTRATOR_KEY;
}

export const roleCollection: CollectionDefinition = {
  name: 'roles',
  validator: {
    $jsonSchema: {
      ...closedDocument(
        [
          'name',
          'description',
          'permissionIds',
          'isSystemRole',
          'version',
          'createdAt',
          'updatedAt',
        ],
        {
          name: bson.text(ROLE_NAME_MIN_LENGTH, ROLE_NAME_MAX_LENGTH),
          description: bson.text(0, ROLE_DESCRIPTION_MAX_LENGTH),
          permissionIds: {
            bsonType: 'array',
            uniqueItems: true,
            maxItems: PERMISSION_KEYS.length,
            items: bson.objectId,
          },
          isSystemRole: bson.bool,
          systemKey: bson.enumOf([SYSTEM_ADMINISTRATOR_KEY]),
          version: bson.counter,
          guardVersion: bson.counter,
          createdAt: bson.date,
          updatedAt: bson.date,
        },
      ),
      // Either the protected role, complete, or an ordinary role with none of its marks.
      oneOf: [
        {
          required: ['systemKey', 'guardVersion'],
          properties: {
            isSystemRole: { enum: [true] },
            permissionIds: { minItems: PERMISSION_KEYS.length },
          },
        },
        {
          properties: { isSystemRole: { enum: [false] } },
          not: { anyOf: [{ required: ['systemKey'] }, { required: ['guardVersion'] }] },
        },
      ],
    },
  },
  indexes: [
    {
      name: 'name_unique_caseInsensitive',
      key: { name: 1 },
      unique: true,
      collation: ROLE_NAME_COLLATION,
    },
    {
      name: 'systemKey_unique',
      key: { systemKey: 1 },
      unique: true,
      partialFilterExpression: { systemKey: { $exists: true } },
    },
  ],
};
