/** T-API-01, the S4-6 cases and their scope (plan constraint C5). */
import { once } from 'node:events';
import { type ClientRequest, type IncomingMessage, request as httpRequest } from 'node:http';
import { text } from 'node:stream/consumers';
import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { errorResponseSchema } from '../shared/envelope.js';
import { buildTestApp, TEST_ORIGIN } from './test-app.js';

const app = () => buildTestApp({ NODE_ENV: 'development' }).app;

/** Every kind of path: unmatched, health, documentation, and under the API base. */
const routes = [
  ['post', '/missing', 404],
  ['post', '/api/v1/anything', 404],
  // An existing route: with an empty body it reaches the CSRF check.
  ['post', '/api/v1/auth/login', 403],
  ['get', '/health', 200],
  ['get', '/api/openapi.json', 200],
  ['get', '/api/docs/', 200],
] as const;

describe('T-API-01 non-JSON bodies (S4-6)', () => {
  it.each(routes)('refuses a text body on %s %s', async (method, path) => {
    const { app: built, logLines } = buildTestApp({ NODE_ENV: 'development' });
    const response = await request(built)
      [method](path)
      // The client's origin: a foreign page is refused earlier (M-1).
      .set('Origin', TEST_ORIGIN)
      .set('Content-Type', 'text/plain')
      .send('do-not-echo');

    expect(response.status).toBe(400);
    expect(errorResponseSchema.parse(response.body).error).toStrictEqual({
      code: 'MALFORMED_REQUEST',
      message: 'The request could not be processed.',
      requestId: response.headers['x-request-id'],
    });
    expect(response.text + logLines.join('\n')).not.toContain('do-not-echo');
  });

  it.each([
    'application/x-www-form-urlencoded',
    'multipart/form-data; boundary=x',
    'text/plain; charset=utf-8',
    'application/xml',
    'application/problem+json',
    'application/jsonx',
    'text/json',
    'application/json, text/plain',
    'json',
    'garbage',
    '',
  ])('refuses the content type "%s"', async (type) => {
    const response = await request(app())
      .post('/api/v1/anything')
      .set('Content-Type', type)
      .send('a=1');

    expect(response.status).toBe(400);
    expect(errorResponseSchema.parse(response.body).error.code).toBe('MALFORMED_REQUEST');
  });

  it('refuses a body without a content type', async () => {
    const response = await send({ 'Content-Length': '2' }, ['{}']);

    expect(response.status).toBe(400);
    expect(response.code).toBe('MALFORMED_REQUEST');
  });

  it.each([
    'application/json',
    'APPLICATION/JSON',
    'application/json; charset=utf-8',
    'application/json;charset="UTF-8"',
    'application/json; profile=synthetic',
  ])('accepts "%s"', async (type) => {
    const response = await request(app()).post('/missing').set('Content-Type', type).send('{}');

    expect(response.status).toBe(404);
  });

  it.each(['latin1', 'us-ascii', 'windows-1255', 'utf-16', 'utf-16le', 'utf-32', 'utf-7'])(
    'refuses the charset %s, because JSON is UTF-8',
    async (charset) => {
      const response = await request(app())
        .post('/missing')
        .set('Content-Type', `application/json; charset=${charset}`)
        .send('{}');

      expect(response.status).toBe(400);
      expect(errorResponseSchema.parse(response.body).error.code).toBe('MALFORMED_REQUEST');
    },
  );

  it('still parses, and so still refuses, malformed JSON', async () => {
    const response = await request(app())
      .post('/missing')
      .set('Content-Type', 'application/json')
      .send('not json');

    expect(response.status).toBe(400);
  });

  it('refuses a large non-JSON body with 400, not 413', async () => {
    const response = await request(app())
      .post('/missing')
      .set('Content-Type', 'text/plain')
      .send('x'.repeat(200_000));

    expect(response.status).toBe(400);
  });

  it.each(routes)(
    'needs no content type for an empty body: %s %s',
    async (method, path, status) => {
      const response = await request(app())[method](path);

      expect(response.status).toBe(status);
    },
  );

  it('accepts a declared length of zero with any content type', async () => {
    const response = await send({ 'Content-Type': 'text/plain', 'Content-Length': '0' }, []);

    expect(response.status).toBe(404);
  });

  it('keeps answering a CORS preflight', async () => {
    const response = await request(app())
      .options('/api/v1/anything')
      .set('Origin', TEST_ORIGIN)
      .set('Access-Control-Request-Method', 'POST');

    expect(response.status).toBe(204);
  });

  it('keeps the security and CORS headers on a refusal', async () => {
    const response = await request(app())
      .post('/missing')
      .set('Origin', TEST_ORIGIN)
      .set('Content-Type', 'text/plain')
      .send('x');

    expect(response.headers['access-control-allow-origin']).toBe(TEST_ORIGIN);
    expect(response.headers['content-security-policy']).toContain("default-src 'none'");
  });
});

/**
 * Sends a request with exactly these headers. Without a `Content-Length`, Node uses
 * chunked encoding for the written pieces.
 */
async function send(
  headers: Record<string, string>,
  pieces: readonly string[],
  { pauseMs = 0, path = '/missing' } = {},
): Promise<{ status: number | undefined; code: string | undefined }> {
  const server = app().listen(0, '127.0.0.1');
  await once(server, 'listening');
  const address = server.address();
  if (address === null || typeof address === 'string') throw new Error('No port assigned.');

  try {
    const upload: ClientRequest = httpRequest({
      host: '127.0.0.1',
      port: address.port,
      method: 'POST',
      path,
      headers,
    });
    const answered = once(upload, 'response') as Promise<[IncomingMessage]>;
    upload.flushHeaders();
    for (const piece of pieces) {
      if (pauseMs > 0) await new Promise((resolve) => setTimeout(resolve, pauseMs));
      upload.write(piece);
    }
    upload.end();
    const [response] = await answered;
    const body = errorResponseSchema.parse(JSON.parse(await text(response)));
    return { status: response.statusCode, code: body.error.code };
  } finally {
    server.closeAllConnections();
    server.close();
  }
}

describe('T-API-01 chunked bodies (S4-6)', () => {
  const chunked = { 'Transfer-Encoding': 'chunked' };

  it.each<[string, Record<string, string>]>([
    ['a text type', { ...chunked, 'Content-Type': 'text/plain' }],
    ['no type', chunked],
  ])('refuses a non-empty body with %s', async (_label, headers) => {
    const response = await send(headers, ['a=1']);

    expect(response).toEqual({ status: 400, code: 'MALFORMED_REQUEST' });
  });

  it('refuses data that arrives after the headers', async () => {
    const response = await send({ ...chunked, 'Content-Type': 'text/plain' }, ['a', 'b'], {
      pauseMs: 30,
    });

    expect(response.status).toBe(400);
  });

  it('refuses a body sent in many pieces', async () => {
    const response = await send(chunked, Array<string>(50).fill('x'.repeat(4_000)));

    expect(response.status).toBe(400);
  });

  it.each<[string, Record<string, string>]>([
    ['a text type', { ...chunked, 'Content-Type': 'text/plain' }],
    ['no type', chunked],
    ['the JSON type', { ...chunked, 'Content-Type': 'application/json' }],
  ])('passes an empty body with %s', async (_label, headers) => {
    const response = await send(headers, []);

    expect(response).toEqual({ status: 404, code: 'ROUTE_NOT_FOUND' });
  });

  it('parses a JSON body', async () => {
    const accepted = await send({ ...chunked, 'Content-Type': 'application/json' }, ['{', '}']);
    const refused = await send({ ...chunked, 'Content-Type': 'application/json' }, ['{']);

    expect(accepted.status).toBe(404);
    expect(refused).toEqual({ status: 400, code: 'MALFORMED_REQUEST' });
  });

  it('applies the size limit to a chunked JSON body', async () => {
    const response = await send({ ...chunked, 'Content-Type': 'application/json' }, [
      `"${'x'.repeat(110_000)}"`,
    ]);

    expect(response).toEqual({ status: 413, code: 'PAYLOAD_TOO_LARGE' });
  });

  it('ends a request that the client abandons before any data', async () => {
    const { app: built, logLines } = buildTestApp();
    const server = built.listen(0, '127.0.0.1');
    await once(server, 'listening');
    const address = server.address();
    if (address === null || typeof address === 'string') throw new Error('No port assigned.');

    const upload = httpRequest({
      host: '127.0.0.1',
      port: address.port,
      method: 'POST',
      path: '/missing',
      headers: { ...chunked, 'Content-Type': 'text/plain' },
    });
    upload.on('error', () => undefined);
    const received = once(server, 'request');
    upload.flushHeaders();
    await received;
    upload.destroy();

    await expect.poll(() => logLines.join('\n')).toContain('request aborted');
    expect(logLines.join('\n')).not.toContain('unhandled error');
    server.close();
  });
});

describe('T-API-01 JSON is UTF-8 (10, section 1)', () => {
  it.each(['utf-16le', 'utf-32le'] as const)(
    'refuses a correctly encoded %s body',
    async (name) => {
      const body =
        name === 'utf-16le'
          ? Buffer.from('{}', 'utf16le')
          : Buffer.from([0x7b, 0, 0, 0, 0x7d, 0, 0, 0]);
      const upload = request(app())
        .post('/missing')
        .set('Content-Type', `application/json; charset=${name}`);
      upload.write(body);
      const response = await upload;

      expect(response.status).toBe(400);
      expect(errorResponseSchema.parse(response.body).error.code).toBe('MALFORMED_REQUEST');
    },
  );
});
