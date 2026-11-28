import {
  bson,
  closedDocument,
  type CollectionDefinition,
  requiredText,
  SCHEMA_OPTIONS,
  refuseReplacement,
} from '../../shared/model-support.js';
import { odm, Schema } from '../../shared/odm.js';
import { PERMISSION_KEYS, PERMISSION_MODULES, type PermissionKey } from './permission-catalog.js';

export interface Permission {
  key: PermissionKey;
  name: string;
  module: (typeof PERMISSION_MODULES)[number];
  description: string;
}

const permissionSchema = new Schema<Permission>(
  {
    key: { type: String, required: true, enum: PERMISSION_KEYS, immutable: true },
    name: requiredText(1, 60),
    module: { type: String, required: true, enum: PERMISSION_MODULES },
    description: requiredText(1, 200),
  },
  { ...SCHEMA_OPTIONS, collection: 'permissions' },
);

refuseReplacement(permissionSchema, 'permissions');

export const PermissionModel = odm.model('Permission', permissionSchema);

export const permissionCollection: CollectionDefinition = {
  name: 'permissions',
  validator: {
    $jsonSchema: closedDocument(['key', 'name', 'module', 'description'], {
      key: bson.enumOf(PERMISSION_KEYS),
      name: bson.text(1, 60),
      module: bson.enumOf(PERMISSION_MODULES),
      description: bson.text(1, 200),
    }),
  },
  indexes: [
    { name: 'key_unique', key: { key: 1 }, unique: true },
    { name: 'module', key: { module: 1 } },
  ],
};
