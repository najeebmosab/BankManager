import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { z } from 'zod';
import packageJson from '../../package.json' with { type: 'json' };
import { inspectRoutes } from '../tests/support/route-walker.js';
import { buildTestApp } from '../tests/test-app.js';
import { buildOpenApiDocument } from './openapi.js';

describe('API documentation (OI-14)', () => {
  it('describes implemented endpoints only and matches the package version', () => {
    const document = buildOpenApiDocument();

    expect(Object.keys(document.paths)).toStrictEqual([
      '/health',
      '/api/v1/auth/login',
      '/api/v1/auth/logout',
      '/api/v1/auth/refresh',
      '/api/v1/auth/me',
      '/api/v1/auth/forgot-password',
      '/api/v1/auth/reset-password',
      '/api/v1/auth/change-password',
      '/api/v1/customers',
      '/api/v1/customers/{id}',
      '/api/v1/customers/{id}/status',
      '/api/v1/customers/{id}/accounts',
      '/api/v1/accounts',
      '/api/v1/accounts/{id}',
      '/api/v1/accounts/{id}/freeze',
      '/api/v1/accounts/{id}/unfreeze',
      '/api/v1/accounts/{id}/close',
      '/api/v1/accounts/{id}/transactions',
      '/api/v1/customers/{id}/transactions',
      '/api/v1/transactions',
      '/api/v1/transactions/{id}',
      '/api/v1/transactions/deposit',
      '/api/v1/transactions/withdraw',
      '/api/v1/transactions/transfer',
      '/api/v1/transactions/operations',
      '/api/v1/transactions/operations/pending',
      '/api/v1/transactions/operations/cancel',
      '/api/v1/transactions/operations/{id}/execute',
      '/api/v1/transactions/operations/{id}/cancel',
      '/api/v1/employees',
      '/api/v1/employees/{id}',
      '/api/v1/employees/{id}/status',
      '/api/v1/employees/{id}/role',
      '/api/v1/roles',
      '/api/v1/roles/permissions',
      '/api/v1/roles/{id}',
      '/api/v1/dashboard/summary',
      '/api/v1/dashboard/activity',
      '/api/v1/dashboard/recent-transactions',
      '/api/v1/reports/financial',
      '/api/v1/reports/customers',
      '/api/v1/reports/accounts',
      '/api/v1/reports/employees',
      '/api/v1/audit-logs',
      '/api/v1/settings',
    ]);
    expect(document.info.version).toBe(packageJson.version);
  });

  it('describes the exact health response', () => {
    const success = buildOpenApiDocument().paths['/health'].get.responses['200'];

    expect(success.content['application/json'].schema).toMatchObject({
      additionalProperties: false,
      required: ['success', 'data'],
      properties: {
        success: { const: true },
        data: { additionalProperties: false, properties: { status: { const: 'ok' } } },
      },
    });
  });

  it('lists the refusals that reach the health route (10, section 1.3)', () => {
    const { responses } = buildOpenApiDocument().paths['/health'].get;

    expect(Object.keys(responses).sort()).toStrictEqual(['200', '403', '429', '500']);
  });

  it('serves the OpenAPI document in development', async () => {
    const { app } = buildTestApp({ NODE_ENV: 'development' });
    const response = await request(app).get('/api/openapi.json');

    expect(response.status).toBe(200);
    expect(response.body).toStrictEqual(JSON.parse(JSON.stringify(buildOpenApiDocument())));
  });

  it('serves Swagger UI with a same-origin script policy', async () => {
    const { app } = buildTestApp({ NODE_ENV: 'development' });
    const redirect = await request(app).get('/api/docs');
    const page = await request(app).get('/api/docs/');

    expect(redirect.status).toBe(301);
    expect(redirect.headers['location']).toBe('/api/docs/');
    expect(page.status).toBe(200);
    expect(page.text).toContain('swagger-ui');
    expect(page.headers['content-security-policy']).toContain("script-src 'self';");
    expect(page.headers['content-security-policy']).not.toMatch(/https?:|unsafe-eval/);
  });

  it('serves the files the page needs', async () => {
    const { app } = buildTestApp({ NODE_ENV: 'development' });

    for (const file of ['swagger-ui-init.js', 'swagger-ui.css', 'swagger-ui-bundle.js']) {
      expect((await request(app).get(`/api/docs/${file}`)).status, file).toBe(200);
    }
  });

  it.each([
    ['get', '/api/docs/index.html'],
    ['get', '/api/docs/swagger-initializer.js'],
    ['get', '/api/docs/package.json'],
    ['get', '/api/docs/unknown/path'],
    ['post', '/api/docs'],
    ['delete', '/api/docs/'],
  ] as const)('answers %s %s with the standard 404', async (method, path) => {
    const response = await request(buildTestApp({ NODE_ENV: 'development' }).app)[method](path);

    expect(response.status).toBe(404);
    expect(response.body).toMatchObject({ error: { code: 'ROUTE_NOT_FOUND' } });
  });

  it.each(['/api/openapi.json', '/api/docs', '/api/docs/', '/api/docs/swagger-ui-init.js'])(
    'is disabled in production: %s',
    async (path) => {
      const response = await request(buildTestApp({ NODE_ENV: 'production' }).app).get(path);

      expect(response.status).toBe(404);
      expect(response.body).toMatchObject({ error: { code: 'ROUTE_NOT_FOUND' } });
    },
  );
});

describe('API-01 to 13 and 28 to 39 in the document', () => {
  const { paths } = buildOpenApiDocument();
  const operations = Object.entries(paths).flatMap(([path, item]) =>
    Object.entries(item).map(([method, operation]) => ({
      name: `${method} ${path}`,
      operation: operation as Record<string, unknown>,
    })),
  );
  const bodyOf = (operation: Record<string, unknown>) =>
    (
      operation['requestBody'] as
        { content: { 'application/json': { schema: Record<string, unknown> } } } | undefined
    )?.content['application/json'].schema;

  it('describes every registered route, and no other', () => {
    const { app } = buildTestApp({ NODE_ENV: 'production' });
    // Health is mounted outside the API base path.
    const registered = inspectRoutes(app).routes.map(({ method, path }) =>
      path === '/health'
        ? `${method} ${path}`
        : `${method} /api/v1${path.replace(/:([a-z]+)/g, '{$1}')}`,
    );

    expect(operations.map(({ name }) => name).sort()).toStrictEqual(registered.sort());
    expect(operations).toHaveLength(55);
  });

  it('closes every request body, with the fields of the validation schema', () => {
    // API-11 and 12: never customerNumber, status, or createdBy (mass assignment).
    const CUSTOMER_FIELDS = [
      'firstName',
      'lastName',
      'nationalId',
      'email',
      'phone',
      'dateOfBirth',
      'address',
    ];
    const bodies = Object.fromEntries(
      operations.flatMap(({ name, operation }): [string, string[] | string[][]][] => {
        const schema = bodyOf(operation);
        if (schema === undefined) return [];
        // A discriminated union (API-51): every branch is closed.
        const branches = (schema['oneOf'] ?? schema['anyOf']) as
          Record<string, unknown>[] | undefined;
        if (branches !== undefined) {
          return [
            [
              name,
              branches.map((branch) => {
                expect(branch['additionalProperties'], name).toBe(false);
                return Object.keys(branch['properties'] as object);
              }),
            ],
          ];
        }
        expect(schema['additionalProperties'], name).toBe(false);
        return [[name, Object.keys(schema['properties'] as object)]];
      }),
    );

    // T-SEC-27: only sign-in and recovery take an email, and neither stores it.
    expect(bodies).toStrictEqual({
      'post /api/v1/auth/login': ['email', 'password', 'rememberMe'],
      'patch /api/v1/auth/me': ['firstName', 'lastName', 'phone'],
      'post /api/v1/auth/forgot-password': ['email'],
      'post /api/v1/auth/reset-password': ['token', 'newPassword'],
      'post /api/v1/auth/change-password': ['currentPassword', 'newPassword'],
      'post /api/v1/customers': CUSTOMER_FIELDS,
      // P6-03: the version an edit was prepared from, required.
      'patch /api/v1/customers/{id}': ['expectedUpdatedAt', ...CUSTOMER_FIELDS],
      'patch /api/v1/customers/{id}/status': ['status'],
      // API-18: never a balance, currency, number, or status (BR-ACC-02).
      'post /api/v1/accounts': ['customerId', 'accountType'],
      // API-25 to 27 and 51: never a currency, balance, number, or status (10 §6).
      'post /api/v1/transactions/deposit': ['destinationAccountId', 'amountMinor', 'description'],
      'post /api/v1/transactions/withdraw': ['sourceAccountId', 'amountMinor', 'description'],
      'post /api/v1/transactions/transfer': [
        'sourceAccountId',
        'destinationAccountId',
        'amountMinor',
        'description',
      ],
      'post /api/v1/transactions/operations': [
        ['destinationAccountId', 'amountMinor', 'description', 'operation'],
        ['sourceAccountId', 'amountMinor', 'description', 'operation'],
        ['sourceAccountId', 'destinationAccountId', 'amountMinor', 'description', 'operation'],
      ],
      // API-30 alone takes a new employee's email (OI-27).
      'post /api/v1/employees': ['firstName', 'lastName', 'email', 'phone', 'roleId'],
      'patch /api/v1/employees/{id}': ['firstName', 'lastName', 'phone'],
      'patch /api/v1/employees/{id}/status': ['status'],
      'patch /api/v1/employees/{id}/role': ['roleId'],
      'post /api/v1/roles': ['name', 'description', 'permissionKeys'],
      'patch /api/v1/roles/{id}': ['name', 'description', 'permissionKeys'],
      'patch /api/v1/settings': ['bankName'],
    });
  });

  it('requires a token for the self-service and administration routes only', () => {
    const bearer = operations
      .filter(({ operation }) => JSON.stringify(operation['security']).includes('bearerAuth'))
      .map(({ name }) => name);

    expect(bearer).toStrictEqual([
      'get /api/v1/auth/me',
      'patch /api/v1/auth/me',
      'post /api/v1/auth/change-password',
      'get /api/v1/customers',
      'post /api/v1/customers',
      'get /api/v1/customers/{id}',
      'patch /api/v1/customers/{id}',
      'patch /api/v1/customers/{id}/status',
      'get /api/v1/customers/{id}/accounts',
      'get /api/v1/accounts',
      'post /api/v1/accounts',
      'get /api/v1/accounts/{id}',
      'post /api/v1/accounts/{id}/freeze',
      'post /api/v1/accounts/{id}/unfreeze',
      'post /api/v1/accounts/{id}/close',
      'get /api/v1/accounts/{id}/transactions',
      'get /api/v1/customers/{id}/transactions',
      'get /api/v1/transactions',
      'get /api/v1/transactions/{id}',
      'post /api/v1/transactions/deposit',
      'post /api/v1/transactions/withdraw',
      'post /api/v1/transactions/transfer',
      'post /api/v1/transactions/operations',
      'get /api/v1/transactions/operations/pending',
      'post /api/v1/transactions/operations/cancel',
      'post /api/v1/transactions/operations/{id}/execute',
      'post /api/v1/transactions/operations/{id}/cancel',
      'get /api/v1/employees',
      'post /api/v1/employees',
      'get /api/v1/employees/{id}',
      'patch /api/v1/employees/{id}',
      'patch /api/v1/employees/{id}/status',
      'patch /api/v1/employees/{id}/role',
      'get /api/v1/roles',
      'post /api/v1/roles',
      'get /api/v1/roles/permissions',
      'get /api/v1/roles/{id}',
      'patch /api/v1/roles/{id}',
      'delete /api/v1/roles/{id}',
      'get /api/v1/dashboard/summary',
      'get /api/v1/dashboard/activity',
      'get /api/v1/dashboard/recent-transactions',
      'get /api/v1/reports/financial',
      'get /api/v1/reports/customers',
      'get /api/v1/reports/accounts',
      'get /api/v1/reports/employees',
      'get /api/v1/audit-logs',
      'get /api/v1/settings',
      'patch /api/v1/settings',
    ]);
  });

  it('requires the edit version and documents the customer mutation answers (P6-03, P6-04)', () => {
    const edit = operations.find(({ name }) => name === 'patch /api/v1/customers/{id}')?.operation;
    if (edit === undefined) throw new Error('API-12 is missing from the document.');
    expect(bodyOf(edit)?.['required']).toStrictEqual(['expectedUpdatedAt']);
    const text = JSON.stringify(
      operations.filter(({ name }) => name.includes('/api/v1/customers')),
    );
    // The acknowledgement holds no personal field; the detail form is the other answer.
    expect(text).toContain('"required":["id","customerNumber","status","updatedAt"]');
    expect(JSON.stringify(edit)).toContain('CONCURRENT_MODIFICATION');
    expect(text).not.toContain('activityVersion');
  });

  it('documents the account answers without internal fields (OI-07, D7-04, D7-09)', () => {
    const text = JSON.stringify(operations.filter(({ name }) => name.includes('/accounts')));
    // The acknowledgement holds no balance or customer; the Account is the other answer.
    expect(text).toContain('"required":["id","accountNumber","status","updatedAt"]');
    expect(text).toContain('CUSTOMER_NOT_ACTIVE');
    expect(text).toContain('ACCOUNT_BALANCE_NOT_ZERO');
    expect(text).not.toMatch(/openedBy|idempotencyKey|requestFingerprint|nationalId|"email"/);
    for (const action of ['freeze', 'unfreeze', 'close']) {
      const operation = operations.find(
        ({ name }) => name === `post /api/v1/accounts/{id}/${action}`,
      )?.operation;
      if (operation === undefined) throw new Error(`${action} is missing from the document.`);
      // No body is defined for the status changes (10 §5).
      expect(bodyOf(operation)).toBeUndefined();
    }
  });

  it('names no stored secret in any response', () => {
    expect(JSON.stringify(paths)).not.toMatch(
      /passwordHash|credentialToken|tokenHash|refreshTokenHash|previousTokenHash|"version"/,
    );
  });
});

describe('API-40 to 46 in the document (Stage 09)', () => {
  const { paths } = buildOpenApiDocument();
  const getParameters = z.object({
    parameters: z.array(z.object({ name: z.string(), required: z.boolean() })).optional(),
  });
  const parametersOf = (path: string) => {
    const item = Object.entries(paths).find(([name]) => name === path)?.[1];
    if (item === undefined || !('get' in item)) throw new Error(`${path} has no get.`);
    return (getParameters.parse(item.get).parameters ?? []).map(
      ({ name, required }) => `${name}${required ? '' : '?'}`,
    );
  };

  it('lists the allowlisted query parameters of each endpoint', () => {
    expect(parametersOf('/api/v1/dashboard/summary')).toStrictEqual([]);
    expect(parametersOf('/api/v1/dashboard/activity')).toStrictEqual(['days?']);
    expect(parametersOf('/api/v1/dashboard/recent-transactions')).toStrictEqual(['limit?']);
    for (const report of ['financial', 'customers', 'accounts']) {
      expect(parametersOf(`/api/v1/reports/${report}`), report).toStrictEqual(['from', 'to']);
    }
    expect(parametersOf('/api/v1/reports/employees')).toStrictEqual([
      'from',
      'to',
      'page?',
      'pageSize?',
      'sort?',
      'order?',
    ]);
  });

  it('documents AGGREGATE_OUT_OF_RANGE and names no employee field beyond EmployeeRef', () => {
    const text = JSON.stringify(
      Object.entries(paths).filter(([path]) => /\/(dashboard|reports)\//.test(path)),
    );
    expect(text).toContain('AGGREGATE_OUT_OF_RANGE');
    expect(text).not.toMatch(/"email"|"phone"|roleId|nationalId|idempotencyKey/);
  });
});
