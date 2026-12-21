import { afterEach, describe, expect, it, vi } from 'vitest';
import type { ConfigService } from '@nestjs/config';
import { Either } from '@core/types';
import type { IExchangeRateRepository } from '../../application/ports/i-exchange-rate-repository.interface';
import { DolarApiExchangeRateAdapter } from './dolar-api-exchange-rate.adapter';

describe('DolarApiExchangeRateAdapter (Postgres + memoria sin Redis)', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  const createConfig = () =>
    ({
      get: (key: string) =>
        key === 'DOLARAPI_BASE_URL' ? 'https://ve.dolarapi.com/v1/dolares/oficial' : 3000,
    }) as unknown as ConfigService;

  it('devuelve tasa desde Postgres si ya fue consultada hoy sin llamar a DolarApi', async () => {
    const today = new Date();
    const todayStr = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`;

    const fetchSpy = vi.spyOn(globalThis, 'fetch');
    const repository: IExchangeRateRepository = {
      findLatest: vi.fn<IExchangeRateRepository['findLatest']>(async () =>
        Either.right({ rate: 52.45, date: todayStr, fetchedOn: todayStr }),
      ),
      upsert: vi.fn<IExchangeRateRepository['upsert']>(async () => Either.right(undefined)),
    };

    const adapter = new DolarApiExchangeRateAdapter(createConfig(), repository);
    const result = await adapter.getCurrent();

    expect(result.isRight()).toBe(true);
    expect(result.getRight()).toEqual({ rate: 52.45, date: todayStr });
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it('hace fallback a la última tasa conocida en Postgres si DolarApi falla', async () => {
    vi.spyOn(globalThis, 'fetch').mockRejectedValue(new Error('network down'));

    const repository: IExchangeRateRepository = {
      findLatest: vi.fn<IExchangeRateRepository['findLatest']>(async () =>
        Either.right({ rate: 51.8, date: '2026-12-19', fetchedOn: '2026-12-19' }),
      ),
      upsert: vi.fn<IExchangeRateRepository['upsert']>(async () => Either.right(undefined)),
    };

    const adapter = new DolarApiExchangeRateAdapter(createConfig(), repository);
    const result = await adapter.getCurrent();

    expect(result.isRight()).toBe(true);
    expect(result.getRight()).toEqual({ rate: 51.8, date: '2026-12-19' });
  });
});
