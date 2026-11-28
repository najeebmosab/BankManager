import type { Types as MongooseTypes } from 'mongoose';
import { identifierPattern } from '../../shared/identifiers.js';
import {
  bson,
  closedDocument,
  type CollectionDefinition,
  emailBson,
  emailField,
  hideInJson,
  phoneBson,
  phoneField,
  requiredText,
  SCHEMA_OPTIONS,
  refuseReplacement,
} from '../../shared/model-support.js';
import { odm, Schema } from '../../shared/odm.js';

export const EMPLOYEE_STATUSES = ['active', 'inactive'] as const;
export const CREDENTIAL_PURPOSES = ['activation', 'password_reset'] as const;
export const EMPLOYEE_NAME_MAX_LENGTH = 50;
/** A bcrypt hash. Any other value, including a plain password, is rejected. */
const BCRYPT_HASH = /^\$2[aby]\$\d{2}\$[./A-Za-z0-9]{53}$/;

export interface CredentialToken {
  tokenHash: string;
  purpose: (typeof CREDENTIAL_PURPOSES)[number];
  expiresAt: Date;
  issuedAt: Date;
  issuedBy: MongooseTypes.ObjectId | null;
}

export interface Employee {
  employeeNumber: string;
  firstName: string;
  lastName: string;
  /** Sign-in and recovery identity; immutable through the application (OI-27). */
  email: string;
  passwordHash: string | null;
  phone: string;
  roleId: MongooseTypes.ObjectId;
  status: (typeof EMPLOYEE_STATUSES)[number];
  activatedAt: Date | null;
  passwordChangedAt: Date | null;
  credentialToken?: CredentialToken;
  lastLoginAt: Date | null;
  version: number;
  createdAt: Date;
  updatedAt: Date;
}

const credentialTokenSchema = new Schema<CredentialToken>(
  {
    tokenHash: { type: String, required: true, match: /^[0-9a-f]{64}$/ },
    purpose: { type: String, required: true, enum: CREDENTIAL_PURPOSES },
    expiresAt: { type: Date, required: true },
    issuedAt: { type: Date, required: true },
    issuedBy: { type: Schema.Types.ObjectId, ref: 'Employee', default: null },
  },
  { _id: false, strict: 'throw' },
);

const employeeSchema = new Schema<Employee>(
  {
    employeeNumber: {
      type: String,
      required: true,
      immutable: true,
      match: identifierPattern('EMP'),
    },
    firstName: requiredText(1, EMPLOYEE_NAME_MAX_LENGTH),
    lastName: requiredText(1, EMPLOYEE_NAME_MAX_LENGTH),
    // OI-27: updates drop this path or fail, and replacements are refused. Explicit
    // override options and driver calls are not covered; no endpoint may accept it.
    email: { ...emailField, immutable: true },
    passwordHash: { type: String, default: null, match: BCRYPT_HASH, select: false },
    phone: phoneField,
    roleId: { type: Schema.Types.ObjectId, ref: 'Role', required: true },
    status: { type: String, required: true, enum: EMPLOYEE_STATUSES, default: 'active' },
    activatedAt: { type: Date, default: null },
    passwordChangedAt: { type: Date, default: null },
    credentialToken: { type: credentialTokenSchema, required: false, select: false },
    lastLoginAt: { type: Date, default: null },
    version: { type: Schema.Types.Int32, required: true, default: 0 },
  },
  {
    ...SCHEMA_OPTIONS,
    collection: 'employees',
    timestamps: true,
    toJSON: hideInJson(['passwordHash', 'credentialToken', 'version']),
    toObject: { transform: false },
  },
);

refuseReplacement(employeeSchema, 'employees');

export const EmployeeModel = odm.model('Employee', employeeSchema);

export const employeeCollection: CollectionDefinition = {
  name: 'employees',
  validator: {
    $jsonSchema: closedDocument(
      [
        'employeeNumber',
        'firstName',
        'lastName',
        'email',
        'passwordHash',
        'phone',
        'roleId',
        'status',
        'activatedAt',
        'passwordChangedAt',
        'lastLoginAt',
        'version',
        'createdAt',
        'updatedAt',
      ],
      {
        employeeNumber: { bsonType: 'string', pattern: identifierPattern('EMP').source },
        firstName: bson.text(1, EMPLOYEE_NAME_MAX_LENGTH),
        lastName: bson.text(1, EMPLOYEE_NAME_MAX_LENGTH),
        email: emailBson,
        passwordHash: { bsonType: ['string', 'null'], pattern: BCRYPT_HASH.source },
        phone: phoneBson,
        roleId: bson.objectId,
        status: bson.enumOf(EMPLOYEE_STATUSES),
        activatedAt: bson.nullableDate,
        passwordChangedAt: bson.nullableDate,
        credentialToken: {
          bsonType: 'object',
          additionalProperties: false,
          required: ['tokenHash', 'purpose', 'expiresAt', 'issuedAt', 'issuedBy'],
          properties: {
            tokenHash: bson.sha256,
            purpose: bson.enumOf(CREDENTIAL_PURPOSES),
            expiresAt: bson.date,
            issuedAt: bson.date,
            issuedBy: bson.nullableObjectId,
          },
        },
        lastLoginAt: bson.nullableDate,
        version: bson.counter,
        createdAt: bson.date,
        updatedAt: bson.date,
      },
    ),
    // An activated employee always has a password hash.
    $or: [{ activatedAt: null }, { passwordHash: { $type: 'string' } }],
  },
  indexes: [
    { name: 'employeeNumber_unique', key: { employeeNumber: 1 }, unique: true },
    // Addresses are stored lowercase (enforced by the validator), so no collation.
    { name: 'email_unique', key: { email: 1 }, unique: true },
    {
      name: 'credentialTokenHash_unique',
      key: { 'credentialToken.tokenHash': 1 },
      unique: true,
      partialFilterExpression: { 'credentialToken.tokenHash': { $exists: true } },
    },
    { name: 'roleId_status', key: { roleId: 1, status: 1 } },
    { name: 'status_createdAt_id', key: { status: 1, createdAt: 1, _id: 1 } },
    { name: 'lastName_firstName_id', key: { lastName: 1, firstName: 1, _id: 1 } },
    { name: 'createdAt_id', key: { createdAt: 1, _id: 1 } },
  ],
};
