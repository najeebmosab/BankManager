import { once } from 'node:events';
import { request as httpRequest } from 'node:http';
import { brotliCompressSync, deflateSync, gzipSync } from 'node:zlib';
import express from 'express';
import request from 'supertest';
import { describe, expect, it, vi } from 'vitest';
import { errorHandler } from '../middlewares/error-handler.js';
import { requestId } from '../middlewares/request-id.js';
import { errorResponseSchema } from '../shared/envelope.js';
import { createLogger } from '../shared/logger.js';
import { buildTestApp } from './test-app.js';

const JSON_LIMIT_BYTES = 102_400;

/** A valid JSON document of exactly `bytes` bytes. */
function jsonOfSize(bytes: number): string {
  const wrapper = JSON.stringify({ value: '' });
  return JSON.stringify({ value: 'x'.repeat(bytes - wrapper.length) });
}

describe('T-API-02 unknown routes', () => {
  it.each([
    ['get', '/missing'],
    ['get', '/api/v1'],
    // Not implemented before Stage 10 (the dashboard and reports exist since Stage 09).
    ['get', '/api/v1/audit-logs'],
    // A path that exists, with a method that does not.
    ['get', '/api/v1/auth/login'],
    ['post', '/api/v1/auth/unknown'],
    ['delete', '/health'],
  ] as const)('answers %s %s with the standard 404 envelope', async (method, path) => {
    const response = await request(buildTestApp().app)[method](path);
    // The strict schema also rejects any additional field, such as a stack.
    const body = errorResponseSchema.parse(response.body);

    expect(response.status).toBe(404);
    expect(body.error).toStrictEqual({
      code: 'ROUTE_NOT_FOUND',
      message: 'The requested resource does not exist.',
      requestId: response.headers['x-request-id'],
    });
    expect(response.text).not.toContain(path);
  });
});

describe('T-API-01 JSON body limit', () => {
  const routes = [
    ['post', '/api/v1/anything', 404],
    ['post', '/missing', 404],
    ['get', '/health', 200],
    ['get', '/api/openapi.json', 200],
  ] as const;

  it.each(routes)('parses exactly the limit on %s %s', async (method, path, status) => {
    const body = jsonOfSize(JSON_LIMIT_BYTES);
    expect(Buffer.byteLength(body)).toBe(JSON_LIMIT_BYTES);

    const response = await request(buildTestApp({ NODE_ENV: 'development' }).app)
      [method](path)
      .set('Content-Type', 'application/json')
      .send(body);

    expect(response.status).toBe(status);
  });

  it.each(routes)('rejects one byte over the limit on %s %s', async (method, path) => {
    const { app, logLines } = buildTestApp({ NODE_ENV: 'development' });
    const response = await request(app)
      [method](path)
      .set('Content-Type', 'application/json')
      .send(jsonOfSize(JSON_LIMIT_BYTES + 1));
    const body = errorResponseSchema.parse(response.body);

    expect(response.status).toBe(413);
    expect(body.error).toStrictEqual({
      code: 'PAYLOAD_TOO_LARGE',
      message: 'The request body is too large.',
      requestId: response.headers['x-request-id'],
    });
    expect(response.text + logLines.join('\n')).not.toContain('xxxxxxxx');
  });

  it.each([
    ['gzip', gzipSync],
    ['deflate', deflateSync],
    ['br', brotliCompressSync],
  ])('refuses a %s body without decompressing it', async (encoding, compress) => {
    const upload = request(buildTestApp().app)
      .post('/api/v1/anything')
      .set('Content-Type', 'application/json')
      .set('Content-Encoding', encoding);
    // `write` sends the compressed bytes as they are, without serialization.
    upload.write(compress(JSON.stringify({ value: 'small' })));
    const response = await upload;

    expect(response.status).toBe(400);
    expect(errorResponseSchema.parse(response.body).error.code).toBe('MALFORMED_REQUEST');
  });
});

describe('error responses', () => {
  it('generates a new request ID and ignores a client-supplied one', async () => {
    const { app } = buildTestApp();
    const first = await request(app).get('/health').set('X-Request-Id', 'client-chosen');
    const second = await request(app).get('/health');

    expect(first.headers['x-request-id']).toMatch(/^req_[0-9a-f-]{36}$/);
    expect(second.headers['x-request-id']).not.toBe(first.headers['x-request-id']);
  });

  it('rejects malformed JSON without echoing it', async () => {
    const { app, logLines } = buildTestApp();
    const response = await request(app)
      .post('/api/v1/anything')
      .set('Content-Type', 'application/json')
      .send('{"password":"do-not-echo"');

    const { error } = errorResponseSchema.parse(response.body);
    expect(response.status).toBe(400);
    expect(error.code).toBe('MALFORMED_REQUEST');
    expect(error.requestId).toBe(response.headers['x-request-id']);
    expect(response.text + logLines.join('\n')).not.toContain('do-not-echo');
  });

  it('treats an unsupported request charset as malformed', async () => {
    const response = await request(buildTestApp().app)
      .post('/api/v1/anything')
      .set('Content-Type', 'application/json; charset=latin9')
      .send('{}');

    expect(response.status).toBe(400);
    expect(errorResponseSchema.parse(response.body).error.code).toBe('MALFORMED_REQUEST');
  });

  it('hides the details of an unexpected failure from the response and the log', async () => {
    const logLines: string[] = [];
    const app = express();
    app.use(requestId);
    app.get('/boom', () => {
      throw new Error('connection string with secret-detail');
    });
    app.use(errorHandler(createLogger('error', (line) => logLines.push(line))));

    const response = await request(app).get('/boom');
    const body = errorResponseSchema.parse(response.body);

    expect(response.status).toBe(500);
    expect(body.error).toMatchObject({
      code: 'INTERNAL_ERROR',
      message: 'An unexpected error occurred.',
    });
    expect(body.error.requestId).toBe(response.headers['x-request-id']);
    expect(response.text).not.toMatch(/secret-detail|errors\.test|node_modules/);
    expect(logLines).toHaveLength(1);
    expect(logLines[0]).toContain(body.error.requestId);
    expect(logLines[0]).not.toContain('secret-detail');
  });

  function failingApp(handler: express.RequestHandler) {
    const logLines: string[] = [];
    const app = express();
    app.use(requestId);
    app.get('/boom', handler);
    app.use(errorHandler(createLogger('error', (line) => logLines.push(line))));
    return { app, logLines };
  }

  it('does not trust a status carried by an arbitrary error', async () => {
    const { app, logLines } = failingApp(() => {
      throw Object.assign(new Error('upstream'), { status: 404 });
    });

    const response = await request(app).get('/boom');

    expect(response.status).toBe(500);
    expect(logLines).toHaveLength(1);
  });

  it('removes a multi-line message from the logged stack', async () => {
    const { app, logLines } = failingApp(() => {
      throw new Error('first line\n    at secret-detail');
    });

    await request(app).get('/boom');

    expect(logLines.join()).toContain('errors.test');
    expect(logLines.join()).not.toContain('secret-detail');
  });

  it('does not log message lines that imitate stack frames', async () => {
    const { app, logLines } = failingApp(() => {
      const error = new Error('first line\n    at secret-detail');
      // The stack text is built on first read. Read it, then change the message, so
      // that the old message can no longer be located in it.
      expect(error.stack).toContain('secret-detail');
      error.message = '';
      throw error;
    });

    await request(app).get('/boom');

    expect(logLines.join()).toContain('errors.test');
    expect(logLines.join()).not.toContain('secret-detail');
  });

  it('handles an error whose stack is not text', async () => {
    const { app, logLines } = failingApp(() => {
      throw Object.assign(new Error('secret-detail'), { stack: 42 });
    });

    const response = await request(app).get('/boom');

    expect(errorResponseSchema.parse(response.body).error.code).toBe('INTERNAL_ERROR');
    expect(logLines).toHaveLength(1);
    expect(logLines[0]).not.toContain('secret-detail');
  });

  it('answers an undecodable path parameter as a malformed request', async () => {
    const app = express();
    app.use(requestId);
    app.get('/items/:id', (_req, res) => void res.end());
    app.use(errorHandler(createLogger('silent')));

    const response = await request(app).get('/items/%E0%A4%A');

    expect(response.status).toBe(400);
    expect(errorResponseSchema.parse(response.body).error.code).toBe('MALFORMED_REQUEST');
  });

  it('closes a partly sent response without forwarding the raw error', async () => {
    const consoleError = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    // Express stays quiet when NODE_ENV is "test"; exercise its production behaviour.
    const { app, logLines } = failingApp((_req, res) => {
      res.write('partial');
      throw new Error('secret-detail');
    });
    app.set('env', 'production');

    await expect(request(app).get('/boom')).rejects.toThrow();
    await new Promise((resolve) => setImmediate(resolve));

    expect(consoleError).not.toHaveBeenCalled();
    expect(logLines).toHaveLength(1);
    expect(logLines[0]).not.toContain('secret-detail');
  });

  it('logs a request that the client abandons', async () => {
    const { app, logLines } = buildTestApp();
    const server = app.listen(0, '127.0.0.1');
    await once(server, 'listening');
    const address = server.address();
    if (address === null || typeof address === 'string') throw new Error('No port assigned.');

    const upload = httpRequest({
      host: '127.0.0.1',
      port: address.port,
      method: 'POST',
      path: '/api/v1/anything',
      headers: { 'Content-Type': 'application/json', 'Content-Length': '100' },
    });
    upload.on('error', () => undefined);
    // Send part of the body, then disconnect once the server has received the request.
    const received = once(server, 'request');
    upload.write('{');
    await received;
    upload.destroy();

    await expect.poll(() => logLines.join('\n')).toContain('request aborted');
    server.close();
  });

  it('does not log query strings or authorization headers', async () => {
    const { app, logLines } = buildTestApp();
    const response = await request(app)
      .get('/health?token=query-secret')
      .set('Authorization', 'Bearer header-secret');
    // The log entry is written when the response finishes.
    await expect.poll(() => logLines.length).toBe(1);

    expect(JSON.parse(logLines.join())).toMatchObject({
      message: 'request completed',
      requestId: response.headers['x-request-id'],
      method: 'GET',
      path: '/health',
      status: 200,
    });
    expect(logLines.join()).not.toMatch(/query-secret|header-secret/);
  });

  it('logs only the pathname of an absolute-form request target', async () => {
    const { app, logLines } = buildTestApp();
    const server = app.listen(0, '127.0.0.1');
    await once(server, 'listening');
    const address = server.address();
    if (address === null || typeof address === 'string') throw new Error('No port assigned.');

    httpRequest({
      host: '127.0.0.1',
      port: address.port,
      path: 'http://user:target-secret@example.invalid/health?token=query-secret',
    })
      .on('response', (response) => response.resume())
      .end();

    await expect.poll(() => logLines.length).toBe(1);
    server.close();
    expect(JSON.parse(logLines.join())).toMatchObject({ path: '/health' });
    expect(logLines.join()).not.toMatch(/target-secret|query-secret/);
  });
});
