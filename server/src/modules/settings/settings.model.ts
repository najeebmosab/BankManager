import type { Types as MongooseTypes } from 'mongoose';
import { BUSINESS_TIME_ZONE } from '../../shared/business-date.js';
import {
  bson,
  type CollectionDefinition,
  requiredText,
  SCHEMA_OPTIONS,
  setOnCreate,
  refuseReplacement,
} from '../../shared/model-support.js';
import { CURRENCY } from '../../shared/money.js';
import { odm, Schema } from '../../shared/odm.js';

export const SETTINGS_ID = 'system';
export const BANK_NAME_MIN_LENGTH = 2;
export const BANK_NAME_MAX_LENGTH = 100;
export const DEFAULT_BANK_NAME = 'BankManager';

export interface Settings {
  _id: typeof SETTINGS_ID;
  bankName: string;
  currency: typeof CURRENCY;
  timezone: typeof BUSINESS_TIME_ZONE;
  updatedBy: MongooseTypes.ObjectId | null;
  updatedAt: Date;
}

const settingsSchema = new Schema<Settings>(
  {
    _id: { type: String, enum: [SETTINGS_ID], default: SETTINGS_ID, immutable: true },
    bankName: requiredText(BANK_NAME_MIN_LENGTH, BANK_NAME_MAX_LENGTH),
    currency: {
      type: String,
      required: true,
      enum: [CURRENCY],
      immutable: true,
    },
    timezone: {
      type: String,
      required: true,
      enum: [BUSINESS_TIME_ZONE],
      immutable: true,
    },
    updatedBy: { type: Schema.Types.ObjectId, ref: 'Employee', default: null },
  },
  {
    ...SCHEMA_OPTIONS,
    collection: 'settings',
    timestamps: { createdAt: false, updatedAt: true },
  },
);

setOnCreate(settingsSchema, { currency: CURRENCY, timezone: BUSINESS_TIME_ZONE });
refuseReplacement(settingsSchema, 'settings');

export const SettingsModel = odm.model('Settings', settingsSchema);

export const settingsCollection: CollectionDefinition = {
  name: 'settings',
  validator: {
    $jsonSchema: {
      bsonType: 'object',
      additionalProperties: false,
      required: ['_id', 'bankName', 'currency', 'timezone', 'updatedBy', 'updatedAt'],
      properties: {
        // A fixed identifier: no second record can exist.
        _id: bson.enumOf([SETTINGS_ID]),
        bankName: bson.text(BANK_NAME_MIN_LENGTH, BANK_NAME_MAX_LENGTH),
        currency: bson.enumOf([CURRENCY]),
        timezone: bson.enumOf([BUSINESS_TIME_ZONE]),
        updatedBy: bson.nullableObjectId,
        updatedAt: bson.date,
      },
    },
  },
  indexes: [],
};
