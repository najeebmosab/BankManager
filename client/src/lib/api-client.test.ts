import { describe, expect, it, vi } from 'vitest';
import { z } from 'zod';
import { createApiClient, pageSchema } from './api-client';

const schema = z.object({ status: z.literal('ok') });

function respond(status: number, body: string) {
  return vi.fn<typeof fetch>(() => Promise.resolve(new Response(body, { status })));
}

describe('API client', () => {
  it('requests the base URL and returns validated data', async () => {
    const fetchImpl = respond(200, '{"success":true,"data":{"status":"ok"}}');

    const data = await createApiClient('/api/v1', fetchImpl).request('/probe', { schema });

    expect(data).toStrictEqual({ status: 'ok' });
    expect(fetchImpl).toHaveBeenCalledWith('/api/v1/probe', {
      method: 'GET',
      headers: { Accept: 'application/json' },
    });
  });

  it('keeps the pagination of a list only when asked (P5-01)', async () => {
    const body =
      '{"success":true,"data":[{"status":"ok"}],"pagination":{"page":2,"pageSize":20,"totalItems":21,"totalPages":2}}';

    const rows = await createApiClient('', respond(200, body)).request('/list', {
      schema: z.array(schema),
    });
    const page = await createApiClient('', respond(200, body)).request('/list', {
      schema: pageSchema(schema),
      envelope: true,
    });

    expect(rows).toStrictEqual([{ status: 'ok' }]);
    expect(page).toStrictEqual({
      data: [{ status: 'ok' }],
      pagination: { page: 2, pageSize: 20, totalItems: 21, totalPages: 2 },
    });
  });

  it('refuses a list whose pagination is missing or malformed', async () => {
    for (const pagination of [
      '',
      ',"pagination":{"page":0,"pageSize":20,"totalItems":0,"totalPages":0}',
    ]) {
      await expect(
        createApiClient('', respond(200, `{"success":true,"data":[]${pagination}}`)).request(
          '/list',
          { schema: pageSchema(schema), envelope: true },
        ),
      ).rejects.toMatchObject({ code: 'INVALID_RESPONSE' });
    }
  });

  it('sends a JSON body', async () => {
    const fetchImpl = respond(201, '{"success":true,"data":{"status":"ok"}}');

    await createApiClient('/api/v1', fetchImpl).request('/probe', {
      schema,
      method: 'POST',
      body: { value: 1 },
    });

    expect(fetchImpl).toHaveBeenCalledWith('/api/v1/probe', {
      method: 'POST',
      headers: { Accept: 'application/json', 'Content-Type': 'application/json' },
      body: '{"value":1}',
    });
  });

  it('adds the given headers and credentials mode', async () => {
    const fetchImpl = respond(200, '{"success":true,"data":{"status":"ok"}}');

    await createApiClient('/api/v1', fetchImpl).request('/probe', {
      schema,
      method: 'POST',
      headers: { 'X-BankManager-CSRF': '1' },
      credentials: 'include',
    });

    expect(fetchImpl).toHaveBeenCalledWith('/api/v1/probe', {
      method: 'POST',
      headers: { Accept: 'application/json', 'X-BankManager-CSRF': '1' },
      credentials: 'include',
    });
  });

  it('keeps the field details of a refusal', async () => {
    const fetchImpl = respond(
      400,
      '{"success":false,"error":{"code":"VALIDATION_ERROR","message":"Invalid.","requestId":"req_1","details":[{"field":"email","message":"Invalid email."}]}}',
    );

    await expect(
      createApiClient('', fetchImpl).request('/probe', { schema }),
    ).rejects.toMatchObject({ details: [{ field: 'email', message: 'Invalid email.' }] });
  });

  it('maps the error envelope to ApiError without retrying', async () => {
    const fetchImpl = respond(
      404,
      '{"success":false,"error":{"code":"ROUTE_NOT_FOUND","message":"Missing.","requestId":"req_1"}}',
    );

    await expect(
      createApiClient('', fetchImpl).request('/probe', { schema }),
    ).rejects.toMatchObject({
      status: 404,
      code: 'ROUTE_NOT_FOUND',
      message: 'Missing.',
      requestId: 'req_1',
    });
    expect(fetchImpl).toHaveBeenCalledTimes(1);
  });

  it.each([
    [200, '<html></html>'],
    [200, '{"success":true,"data":{"status":"other"}}'],
    [200, '{"success":false}'],
    [502, 'Bad gateway'],
  ])('rejects an unexpected response (%i %s)', async (status, body) => {
    await expect(
      createApiClient('', respond(status, body)).request('/probe', { schema }),
    ).rejects.toMatchObject({ status, code: 'INVALID_RESPONSE' });
  });

  it('reports an unreachable server', async () => {
    const fetchImpl = vi.fn<typeof fetch>(() => Promise.reject(new TypeError('fetch failed')));

    await expect(
      createApiClient('', fetchImpl).request('/probe', { schema }),
    ).rejects.toMatchObject({ status: 0, code: 'NETWORK_ERROR' });
  });

  it('preserves cancellation while the body is being read', async () => {
    const controller = new AbortController();
    const abort = new DOMException('aborted', 'AbortError');
    const response = new Response('{}');
    vi.spyOn(response, 'json').mockImplementation(() => {
      controller.abort();
      return Promise.reject(abort);
    });
    const fetchImpl = vi.fn<typeof fetch>(() => Promise.resolve(response));

    await expect(
      createApiClient('', fetchImpl).request('/probe', { schema, signal: controller.signal }),
    ).rejects.toBe(abort);
  });

  it('passes the cancellation signal to the transport', async () => {
    const { signal } = new AbortController();
    const fetchImpl = respond(200, '{"success":true,"data":{"status":"ok"}}');

    await createApiClient('', fetchImpl).request('/probe', { schema, signal });

    expect(fetchImpl).toHaveBeenCalledWith('/probe', expect.objectContaining({ signal }));
  });

  it('preserves cancellation', async () => {
    const controller = new AbortController();
    controller.abort();
    const abort = new DOMException('aborted', 'AbortError');
    const fetchImpl = vi.fn<typeof fetch>(() => Promise.reject(abort));

    await expect(
      createApiClient('', fetchImpl).request('/probe', { schema, signal: controller.signal }),
    ).rejects.toBe(abort);
  });
});
