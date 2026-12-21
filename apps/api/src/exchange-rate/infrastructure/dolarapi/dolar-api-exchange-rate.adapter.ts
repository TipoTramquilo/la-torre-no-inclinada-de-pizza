import { Inject, Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Either } from '@core/types';
import { ErrorData, ErrorLayer } from '@core/errors';
import { INFRASTRUCTURE_ERROR_MESSAGES } from '@core/errors/contracts/infrastructure/infrastructure-error-messages';
import { DOLARAPI_DEFAULT_URL } from '../../../config/env.schema';
import { EXCHANGE_RATE_TOKENS } from '../../application/dependency-tokens/exchange-rate.tokens';
import type {
  ExchangeRate,
  IExchangeRateProvider,
} from '../../application/ports/i-exchange-rate-provider.interface';
import type {
  IExchangeRateRepository,
  StoredExchangeRate,
} from '../../application/ports/i-exchange-rate-repository.interface';

interface DolarApiResponse {
  readonly promedio?: unknown;
  readonly fechaActualizacion?: unknown;
}

const DEFAULT_TIMEOUT_MS = 5000;

function toExchangeRate(payload: DolarApiResponse): ExchangeRate | undefined {
  const rate = Number(payload.promedio);
  const date =
    typeof payload.fechaActualizacion === 'string' ? payload.fechaActualizacion.slice(0, 10) : '';
  return Number.isFinite(rate) && rate > 0 && date ? { rate, date } : undefined;
}

function localDay(date: Date): string {
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${date.getFullYear()}-${month}-${day}`;
}

/**
 * Proveedor de tasa oficial BCV (RF-26) sin Redis:
 * 1. Caché ligera en memoria para el día en curso.
 * 2. Última tasa persistida en PostgreSQL (`exchange_rates`).
 * 3. Consulta a DolarApi (keyless) con fallback a la última tasa conocida en Postgres.
 */
@Injectable()
export class DolarApiExchangeRateAdapter implements IExchangeRateProvider {
  private memoryCache?: StoredExchangeRate;

  public constructor(
    private readonly config: ConfigService,
    @Inject(EXCHANGE_RATE_TOKENS.REPOSITORY)
    private readonly repository: IExchangeRateRepository,
  ) {}

  public async getCurrent(): Promise<Either<ErrorData, ExchangeRate>> {
    const today = localDay(new Date());

    if (this.memoryCache?.fetchedOn === today) {
      return Either.right({ rate: this.memoryCache.rate, date: this.memoryCache.date });
    }

    const stored = await this.repository.findLatest();
    const known = stored.isRight() ? stored.getRight() : undefined;
    if (known?.fetchedOn === today) {
      this.memoryCache = known;
      return Either.right({ rate: known.rate, date: known.date });
    }

    const fetched = await this.fetchRate();
    if (fetched.isLeft()) {
      return known
        ? Either.right({ rate: known.rate, date: known.date })
        : Either.left(fetched.getLeft());
    }

    const rate = fetched.getRight();
    this.memoryCache = { ...rate, fetchedOn: today };
    await this.repository.upsert(rate);

    return Either.right(rate);
  }

  private async fetchRate(): Promise<Either<ErrorData, ExchangeRate>> {
    const baseUrl = this.config.get<string>('DOLARAPI_BASE_URL') ?? DOLARAPI_DEFAULT_URL;
    const timeoutMs = this.config.get<number>('DOLARAPI_TIMEOUT_MS') ?? DEFAULT_TIMEOUT_MS;

    return Either.tryCatchAsync<ErrorData, ExchangeRate>(
      async () => {
        const response = await fetch(baseUrl, {
          headers: { accept: 'application/json' },
          signal: AbortSignal.timeout(timeoutMs),
        });
        if (!response.ok) {
          throw new Error(`DolarApi respondió HTTP ${response.status}`);
        }

        const rate = toExchangeRate((await response.json()) as DolarApiResponse);
        if (!rate) {
          throw new Error('DolarApi devolvió una tasa inválida');
        }

        return rate;
      },
      (error) => this.toErrorData(error, baseUrl),
    );
  }

  private toErrorData(error: unknown, url: string): ErrorData {
    return new ErrorData(
      'BAD_GATEWAY',
      INFRASTRUCTURE_ERROR_MESSAGES.EXCHANGE_RATE_UNAVAILABLE,
      ErrorLayer.INFRASTRUCTURE,
      {
        adapterName: DolarApiExchangeRateAdapter.name,
        portName: 'IExchangeRateProvider',
        operation: 'getCurrent',
        module: 'exchange-rate',
        metadata: { url },
      },
      error instanceof Error ? error : undefined,
    );
  }
}
