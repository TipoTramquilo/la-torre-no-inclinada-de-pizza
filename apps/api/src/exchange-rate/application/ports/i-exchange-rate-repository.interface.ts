import type { Either } from '@core/types';
import type { ErrorData } from '@core/errors';
import type { ExchangeRate } from './i-exchange-rate-provider.interface';

export interface StoredExchangeRate extends ExchangeRate {
  readonly fetchedOn: string;
}

export interface IExchangeRateRepository {
  findLatest(): Promise<Either<ErrorData, StoredExchangeRate | undefined>>;
  upsert(rate: ExchangeRate): Promise<Either<ErrorData, void>>;
}
