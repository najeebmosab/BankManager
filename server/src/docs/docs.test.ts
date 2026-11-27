import request from 'supertest';
import { describe, expect, it } from 'vitest';
import packageJson from '../../package.json' with { type: 'json' };
import { buildTestApp } from '../tests/test-app.js';
import { buildOpenApiDocument } from './openapi.js';

describe('API documentation (OI-14)', () => {
  it('describes implemented endpoints only and matches the package version', () => {
    const document = buildOpenApiDocument();

    expect(Object.keys(document.paths)).toStrictEqual(['/health']);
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
