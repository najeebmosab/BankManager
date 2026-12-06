/**
 * The API document. Request bodies come from the validation schemas that the routes
 * apply, and response bodies from strict schemas that the tests hold the real answers
 * to. Test: every registered route is described, and nothing else is.
 */
import { z } from 'zod';
import { CSRF_HEADER, CSRF_HEADER_VALUE } from '../middlewares/csrf.js';
import {
  credentialsSchema,
  emptyDataSchema,
  meSchema,
  recoveryAcceptedSchema,
} from '../modules/auth/auth.dto.js';
import {
  changePasswordBodySchema,
  forgotPasswordBodySchema,
  loginBodySchema,
  profileBodySchema,
  resetPasswordBodySchema,
} from '../modules/auth/auth.schemas.js';
import { healthResponseSchema } from '../modules/health/health.schema.js';
import {
  ADMINISTRATION_OPERATIONS,
  type AdministrationOperation,
  paginationSchema,
} from './openapi-administration.js';
import { ACCOUNT_OPERATIONS } from './openapi-accounts.js';
import { TRANSACTION_OPERATIONS } from './openapi-transactions.js';
import { CUSTOMER_OPERATIONS } from './openapi-customers.js';
import { DASHBOARD_OPERATIONS } from './openapi-dashboard.js';
import { REPORT_OPERATIONS } from './openapi-reports.js';
import { SYSTEM_OPERATIONS } from './openapi-system.js';
import { errorResponseSchema } from '../shared/envelope.js';

function jsonContent(schema: z.ZodType, io: 'input' | 'output' = 'output') {
  const jsonSchema = z.toJSONSchema(schema, { target: 'draft-2020-12', io });
  delete jsonSchema.$schema;
  return { 'application/json': { schema: jsonSchema } };
}

const success = (data: z.ZodType) => z.strictObject({ success: z.literal(true), data });

type ErrorsByStatus = Readonly<Record<number, readonly string[]>>;

/** Codes that any of these endpoints can answer (10, section 1.3). */
const COMMON: ErrorsByStatus = {
  400: ['VALIDATION_ERROR', 'MALFORMED_REQUEST'],
  // A request of another website, or a missing origin or CSRF header (11, section 10).
  403: ['CSRF_REJECTED'],
  413: ['PAYLOAD_TOO_LARGE'],
  429: ['RATE_LIMITED'],
  500: ['INTERNAL_ERROR'],
  503: ['SERVICE_UNAVAILABLE'],
};
const BEARER: ErrorsByStatus = { 401: ['UNAUTHENTICATED', 'TOKEN_EXPIRED', 'SESSION_REVOKED'] };
const TRANSACTION: ErrorsByStatus = {
  409: ['CONCURRENT_MODIFICATION'],
  503: ['TRANSACTION_OUTCOME_UNKNOWN'],
};

function errorResponses(...sources: readonly ErrorsByStatus[]) {
  const codes = new Map<string, string[]>();
  for (const source of [COMMON, ...sources]) {
    for (const [status, added] of Object.entries(source)) {
      codes.set(status, [...(codes.get(status) ?? []), ...added]);
    }
  }
  return Object.fromEntries(
    [...codes].map(([status, list]) => [
      status,
      { description: list.join(', '), content: jsonContent(errorResponseSchema) },
    ]),
  );
}

const originParameter = {
  name: 'Origin',
  in: 'header',
  required: true,
  description: 'Must equal the client origin. Browsers set it.',
  schema: { type: 'string' },
};

const csrfParameters = [
  {
    name: CSRF_HEADER,
    in: 'header',
    required: true,
    schema: { type: 'string', const: CSRF_HEADER_VALUE },
  },
  originParameter,
];

const setCookie = {
  'Set-Cookie': {
    description:
      'The refresh cookie `bm_refresh` (`__Secure-bm_refresh` in production): HttpOnly, ' +
      'SameSite=Strict, Path=/api/v1/auth, Secure over HTTPS.',
    schema: { type: 'string' },
  },
};

interface Operation {
  readonly operationId: string;
  readonly summary: string;
  readonly security: 'public' | 'bearer' | 'cookie' | 'optionalCookie';
  readonly csrf?: true;
  readonly body?: z.ZodType;
  readonly status?: 200 | 202;
  readonly data: z.ZodType;
  readonly cookie?: true;
  readonly errors?: readonly ErrorsByStatus[];
}

const SECURITY = {
  public: [],
  bearer: [{ bearerAuth: [] }],
  cookie: [{ refreshCookie: [] }],
  // Logout is idempotent: it also answers without a cookie.
  optionalCookie: [{ refreshCookie: [] }, {}],
} as const;

function operation({
  operationId,
  summary,
  security,
  csrf,
  body,
  status = 200,
  data,
  cookie,
  errors = [],
}: Operation) {
  return {
    operationId,
    summary,
    tags: ['Authentication'],
    security: SECURITY[security],
    // An unauthenticated operation is for the client origin only (11, section 10).
    ...(csrf
      ? { parameters: csrfParameters }
      : security === 'public'
        ? { parameters: [originParameter] }
        : {}),
    ...(body ? { requestBody: { required: true, content: jsonContent(body, 'input') } } : {}),
    responses: {
      [status]: {
        description: 'Success.',
        content: jsonContent(success(data)),
        ...(cookie ? { headers: setCookie } : {}),
      },
      ...errorResponses(...(security === 'bearer' ? [BEARER] : []), ...errors),
    },
  };
}

const PASSWORD_RULES =
  'At least 15 characters and at most 72 UTF-8 bytes after NFC normalization, no NUL, ' +
  'not built only from the bank name or the email address, and not a short repeated pattern.';

function authPaths() {
  return {
    '/api/v1/auth/login': {
      post: operation({
        operationId: 'login',
        summary: 'Sign in',
        security: 'public',
        csrf: true,
        body: loginBodySchema,
        data: credentialsSchema,
        cookie: true,
        errors: [{ 401: ['INVALID_CREDENTIALS'] }, TRANSACTION],
      }),
    },
    '/api/v1/auth/logout': {
      post: operation({
        operationId: 'logout',
        summary: 'Revoke the session of the cookie and clear it',
        security: 'optionalCookie',
        csrf: true,
        data: emptyDataSchema,
        cookie: true,
        errors: [TRANSACTION],
      }),
    },
    '/api/v1/auth/refresh': {
      post: operation({
        operationId: 'refresh',
        summary: 'Rotate the refresh token and issue an access token',
        security: 'cookie',
        csrf: true,
        data: credentialsSchema,
        cookie: true,
        errors: [
          { 401: ['UNAUTHENTICATED', 'SESSION_REVOKED', 'REFRESH_REUSE_DETECTED'] },
          { 409: ['REFRESH_CONFLICT_RETRY'] },
          TRANSACTION,
        ],
      }),
    },
    '/api/v1/auth/me': {
      get: operation({
        operationId: 'getMe',
        summary: 'Current identity and permissions',
        security: 'bearer',
        data: meSchema,
      }),
      patch: operation({
        operationId: 'updateMe',
        summary: 'Update own first name, last name, or phone',
        security: 'bearer',
        body: profileBodySchema,
        data: meSchema,
        errors: [TRANSACTION],
      }),
    },
    '/api/v1/auth/forgot-password': {
      post: operation({
        operationId: 'forgotPassword',
        summary: 'Request a reset or activation message; the answer is always the same',
        security: 'public',
        body: forgotPasswordBodySchema,
        status: 202,
        data: recoveryAcceptedSchema,
      }),
    },
    '/api/v1/auth/reset-password': {
      post: operation({
        operationId: 'resetPassword',
        summary: `Set a password with a reset or activation token. ${PASSWORD_RULES}`,
        security: 'public',
        body: resetPasswordBodySchema,
        data: emptyDataSchema,
        errors: [{ 400: ['INVALID_OR_EXPIRED_TOKEN', 'PASSWORD_POLICY_VIOLATION'] }, TRANSACTION],
      }),
    },
    '/api/v1/auth/change-password': {
      post: operation({
        operationId: 'changePassword',
        summary: `Change own password and end every session. ${PASSWORD_RULES}`,
        security: 'bearer',
        body: changePasswordBodySchema,
        data: emptyDataSchema,
        cookie: true,
        errors: [{ 400: ['CURRENT_PASSWORD_INCORRECT', 'PASSWORD_POLICY_VIOLATION'] }, TRANSACTION],
      }),
    },
  };
}

const idParameter = {
  name: 'id',
  in: 'path',
  required: true,
  schema: { type: 'string', pattern: '^[0-9a-f]{24}$' },
};

/** One query parameter per field of a strict query schema. */
const idempotencyKeyParameter = {
  name: 'Idempotency-Key',
  in: 'header',
  required: true,
  description:
    'A UUID chosen by the client for one financial request, kept for every retry of it (BR-IDM-01).',
  schema: { type: 'string', format: 'uuid' },
};

const replayedHeader = {
  'Idempotent-Replayed': {
    description: '`true` when the answer repeats an earlier result for the same key.',
    schema: { type: 'string', const: 'true' },
  },
};

function queryParameters(schema: z.ZodType) {
  const json = z.toJSONSchema(schema, { target: 'draft-2020-12', io: 'input' }) as {
    properties?: Record<string, object>;
    required?: string[];
  };
  return Object.entries(json.properties ?? {}).map(([name, fieldSchema]) => ({
    name,
    in: 'query',
    required: json.required?.includes(name) ?? false,
    schema: fieldSchema,
  }));
}

/** API-09 to 13 and 28 to 39: Bearer, a permission key, and transactional mutations. */
function administrationOperation(
  method: string,
  {
    operationId,
    summary,
    tag,
    permission,
    path,
    query,
    body,
    status = 200,
    data,
    paginated,
    idempotencyKey,
    replayHeader,
    errors = [],
  }: AdministrationOperation,
) {
  const parameters = [
    ...(path ? [idParameter] : []),
    ...(query ? queryParameters(query) : []),
    ...(idempotencyKey ? [idempotencyKeyParameter] : []),
  ];
  const response = paginated
    ? z.strictObject({ success: z.literal(true), data, pagination: paginationSchema })
    : success(data);
  return {
    operationId,
    summary: `${summary}. Permission: ${permission}.`,
    tags: [tag],
    security: SECURITY.bearer,
    ...(parameters.length > 0 ? { parameters } : {}),
    ...(body ? { requestBody: { required: true, content: jsonContent(body, 'input') } } : {}),
    responses: {
      [status]: {
        description: 'Success.',
        content: jsonContent(response),
        ...(replayHeader ? { headers: replayedHeader } : {}),
      },
      ...errorResponses(BEARER, ...(method === 'get' ? [] : [TRANSACTION]), ...errors),
    },
  };
}

function administrationPaths(
  operations: Readonly<Record<string, Readonly<Record<string, AdministrationOperation>>>>,
) {
  return Object.fromEntries(
    Object.entries(operations).map(([path, methods]) => [
      path,
      Object.fromEntries(
        Object.entries(methods).map(([method, described]) => [
          method,
          administrationOperation(method, described),
        ]),
      ),
    ]),
  );
}

/** Describes implemented endpoints only. Each stage adds the endpoints it delivers. */
export function buildOpenApiDocument() {
  return {
    openapi: '3.1.0',
    info: {
      title: 'BankManager API',
      version: '0.1.0',
      description: 'Educational system using simulated money and synthetic data only.',
    },
    components: {
      securitySchemes: {
        bearerAuth: { type: 'http', scheme: 'bearer', bearerFormat: 'JWT' },
        refreshCookie: { type: 'apiKey', in: 'cookie', name: 'bm_refresh' },
      },
    },
    paths: {
      '/health': {
        get: {
          operationId: 'getHealth',
          summary: 'Application liveness',
          tags: ['Health'],
          security: [],
          responses: {
            '200': {
              description: 'The application is running.',
              content: jsonContent(healthResponseSchema),
            },
            '403': {
              description: 'CSRF_REJECTED: a request that another website started.',
              content: jsonContent(errorResponseSchema),
            },
            '429': {
              description: 'RATE_LIMITED',
              content: jsonContent(errorResponseSchema),
            },
            '500': {
              description: 'Unexpected failure.',
              content: jsonContent(errorResponseSchema),
            },
          },
        },
      },
      ...authPaths(),
      ...administrationPaths(CUSTOMER_OPERATIONS),
      ...administrationPaths(ACCOUNT_OPERATIONS),
      ...administrationPaths(TRANSACTION_OPERATIONS),
      ...administrationPaths(ADMINISTRATION_OPERATIONS),
      ...administrationPaths(DASHBOARD_OPERATIONS),
      ...administrationPaths(REPORT_OPERATIONS),
      ...administrationPaths(SYSTEM_OPERATIONS),
    },
  };
}
