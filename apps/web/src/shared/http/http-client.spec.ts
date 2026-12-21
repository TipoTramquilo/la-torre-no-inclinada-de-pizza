import { describe, expect, it, vi } from 'vitest';
import { ApiProblemError } from './api-problem-error';
import { HttpClient } from './http-client';

describe('HttpClient (RFC 9457)', () => {
  it('parsea respuestas 422 application/problem+json con invalid-params', async () => {
    const mockFetch = vi.fn<typeof fetch>(async () =>
      new Response(
        JSON.stringify({
          type: 'https://agd.negroprimero.local/errors/validation-error',
          title: 'Unprocessable Entity',
          status: 422,
          detail: 'Los datos enviados no son válidos.',
          instance: '/api/expedientes',
          'invalid-params': [{ name: 'masterBl', reason: 'El Master BL es obligatorio.' }],
        }),
        {
          status: 422,
          headers: { 'Content-Type': 'application/problem+json' },
        },
      ),
    );

    const client = new HttpClient({ baseUrl: '/api', fetchImpl: mockFetch });

    await expect(client.post('/expedientes', {})).rejects.toMatchObject({
      name: 'ApiProblemError',
      status: 422,
      detail: 'Los datos enviados no son válidos.',
      invalidParams: [{ name: 'masterBl', reason: 'El Master BL es obligatorio.' }],
    });
  });

  it('enmascara detail en errores 5xx y dispara onUnauthorized en 401', async () => {
    const onUnauthorized = vi.fn<() => void>();
    const mockFetch = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            type: 'https://agd.negroprimero.local/errors/internal-server-error',
            title: 'Internal Server Error',
            status: 500,
            detail: 'Leak interno que nunca debería verse',
            instance: '/api/containers',
          }),
          { status: 500, headers: { 'Content-Type': 'application/problem+json' } },
        ),
      )
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            type: 'https://agd.negroprimero.local/errors/unauthorized',
            title: 'Unauthorized',
            status: 401,
            detail: 'Sesión expirada.',
            instance: '/api/containers',
          }),
          { status: 401, headers: { 'Content-Type': 'application/problem+json' } },
        ),
      );

    const client = new HttpClient({
      baseUrl: '/api',
      onUnauthorized,
      fetchImpl: mockFetch,
    });

    const serverError = await client.get('/containers').catch((err: unknown) => err);
    expect(serverError).toBeInstanceOf(ApiProblemError);
    expect((serverError as ApiProblemError).detail).not.toContain('Leak interno');

    await expect(client.get('/containers')).rejects.toBeInstanceOf(ApiProblemError);
    expect(onUnauthorized).toHaveBeenCalledTimes(1);
  });

  it('envía cabecera Idempotency-Key en mutaciones cuando se provee', async () => {
    const mockFetch = vi.fn<typeof fetch>(async () =>
      new Response(JSON.stringify({ ok: true }), {
        status: 201,
        headers: { 'Content-Type': 'application/json' },
      }),
    );

    const client = new HttpClient({ baseUrl: '/api', fetchImpl: mockFetch });
    const res = await client.post(
      '/containers/receipt',
      { siglas: 'MSKU1234567' },
      { idempotencyKey: 'idem-001' },
    );

    expect(res).toEqual({ ok: true });
    const [, init] = mockFetch.mock.calls[0];
    const headers = (init?.headers ?? {}) as Record<string, string>;
    expect(headers['Idempotency-Key']).toBe('idem-001');
  });
});
