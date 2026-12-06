import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import express from 'express';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { clientSite, requireHttps } from './site.js';
import { parseEnv } from '../config/env.js';

let dist = '';
const config = parseEnv({
  NODE_ENV: 'production',
  DEPLOYMENT_PROFILE: 'demo',
  HOST: '0.0.0.0',
  CLIENT_ORIGIN: 'https://demo.example.test',
});

beforeAll(() => {
  dist = mkdtempSync(path.join(tmpdir(), 'bankmanager-site-'));
  mkdirSync(path.join(dist, 'assets'));
  writeFileSync(path.join(dist, 'index.html'), '<!doctype html><title>BankManager</title>');
  writeFileSync(path.join(dist, 'assets', 'app-abc123.js'), 'console.log(1)');
});
afterAll(() => {
  rmSync(dist, { recursive: true, force: true });
});

function app() {
  const server = express();
  server.set('trust proxy', 1);
  server.use(requireHttps(config));
  for (const handler of clientSite(dist)) server.use(handler);
  server.get('/api/v1/ping', (_req, res) => {
    res.json({ ok: true });
  });
  server.use((_req, res) => {
    res.status(404).json({ error: 'api-not-found' });
  });
  return server;
}
const https = { 'X-Forwarded-Proto': 'https' };

describe('demo site hosting', () => {
  it('serves the application with its own content policy', async () => {
    const response = await request(app()).get('/').set(https);
    expect(response.status).toBe(200);
    expect(response.text).toContain('BankManager');
    const policy = String(response.headers['content-security-policy']);
    expect(policy).toContain("script-src 'self'");
    expect(policy).toContain("frame-ancestors 'none'");
    expect(policy).not.toContain("'unsafe-eval'");
    expect(policy).not.toMatch(/script-src[^;]*unsafe-inline/);
    expect(response.headers['cache-control']).toBe('no-cache');
  });

  it('falls back to the application for client routes and refreshes', async () => {
    for (const route of ['/customers', '/accounts/ACC-1/history', '/login']) {
      const response = await request(app()).get(route).set(https);
      expect(response.status, route).toBe(200);
      expect(response.text).toContain('BankManager');
    }
  });

  it('caches hashed assets for a year and never answers API paths with the page', async () => {
    const asset = await request(app()).get('/assets/app-abc123.js').set(https);
    expect(asset.headers['cache-control']).toBe('public, max-age=31536000, immutable');
    const api = await request(app()).get('/api/v1/ping').set(https);
    expect(api.body).toStrictEqual({ ok: true });
    const unknown = await request(app()).get('/api/v1/missing').set(https);
    expect(unknown.status).toBe(404);
    expect(unknown.body).toStrictEqual({ error: 'api-not-found' });
    const post = await request(app()).post('/customers').set(https);
    expect(post.status).toBe(404);
  });

  it('redirects reads to the configured origin and refuses other plain-http requests', async () => {
    const read = await request(app()).get('/customers?x=1').set('Host', 'evil.example.test');
    expect(read.status).toBe(308);
    expect(read.headers['location']).toBe('https://demo.example.test/customers?x=1');
    const write = await request(app()).post('/api/v1/auth/logout');
    expect(write.status).toBe(403);
    expect((await request(app()).get('/health')).status).toBe(404); // exempt from the redirect only
  });
});
