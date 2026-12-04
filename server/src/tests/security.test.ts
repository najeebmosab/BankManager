import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { buildTestApp, TEST_ORIGIN } from './test-app.js';

describe('HTTP security headers', () => {
  it('sets a deny-all content security policy and defensive headers', async () => {
    const response = await request(buildTestApp().app).get('/health');

    expect(response.headers['content-security-policy']).toBe(
      "default-src 'none';base-uri 'none';form-action 'none';frame-ancestors 'none'",
    );
    expect(response.headers['referrer-policy']).toBe('no-referrer');
    expect(response.headers['x-content-type-options']).toBe('nosniff');
    expect(response.headers['x-frame-options']).toBe('DENY');
  });

  it('sends HSTS only in production', async () => {
    const development = await request(buildTestApp().app).get('/health');
    const production = await request(buildTestApp({ NODE_ENV: 'production' }).app).get('/health');

    expect(development.headers).not.toHaveProperty('strict-transport-security');
    expect(production.headers['strict-transport-security']).toContain('max-age=');
  });

  it('applies the headers to error responses too', async () => {
    const response = await request(buildTestApp().app).get('/missing');

    expect(response.headers['content-security-policy']).toContain("default-src 'none'");
  });
});

describe('CORS', () => {
  it('allows the configured origin with credentials', async () => {
    const response = await request(buildTestApp().app).get('/health').set('Origin', TEST_ORIGIN);

    expect(response.headers['access-control-allow-origin']).toBe(TEST_ORIGIN);
    expect(response.headers['access-control-allow-credentials']).toBe('true');
    // The replay marker of a financial answer is readable by the client (10 §6).
    expect(response.headers['access-control-expose-headers']).toBe(
      'X-Request-Id,Idempotent-Replayed',
    );
  });

  it('answers a preflight from the configured origin', async () => {
    const response = await request(buildTestApp().app)
      .options('/api/v1/anything')
      .set('Origin', TEST_ORIGIN)
      .set('Access-Control-Request-Method', 'POST');

    expect(response.status).toBe(204);
    expect(response.headers['access-control-allow-origin']).toBe(TEST_ORIGIN);
    expect(response.headers['access-control-allow-methods']).toContain('POST');
  });

  it.each(['https://evil.example', 'null', `${TEST_ORIGIN}.evil.example`, 'http://localhost:9999'])(
    'does not allow the origin %s',
    async (origin) => {
      const { app } = buildTestApp();
      const simple = await request(app).get('/health').set('Origin', origin);
      const preflight = await request(app)
        .options('/api/v1/anything')
        .set('Origin', origin)
        .set('Access-Control-Request-Method', 'POST');

      expect(simple.headers).not.toHaveProperty('access-control-allow-origin');
      expect(preflight.headers).not.toHaveProperty('access-control-allow-origin');
    },
  );
});
