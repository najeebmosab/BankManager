import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { buildTestApp } from '../../tests/test-app.js';
import { healthResponseSchema } from './health.schema.js';

describe('T-DOM-13 GET /health', () => {
  it('returns exactly the minimal liveness body', async () => {
    const response = await request(buildTestApp().app).get('/health');

    expect(response.status).toBe(200);
    expect(response.body).toStrictEqual({ success: true, data: { status: 'ok' } });
    expect(healthResponseSchema.safeParse(response.body).success).toBe(true);
    expect(response.headers['cache-control']).toBe('no-store');
  });

  it('discloses no environment details, paths, or technology headers', async () => {
    const response = await request(buildTestApp({ NODE_ENV: 'production' }).app).get('/health');
    const exposed = `${response.text}\n${JSON.stringify(response.headers)}`;

    expect(exposed).not.toContain(process.cwd());
    expect(exposed).not.toMatch(/mongodb|node_modules|production|stack/i);
    expect(response.headers).not.toHaveProperty('x-powered-by');
    expect(response.headers).not.toHaveProperty('server');
  });

  it('is not exposed under the versioned base path', async () => {
    const response = await request(buildTestApp().app).get('/api/v1/health');

    expect(response.status).toBe(404);
  });
});
