import type { Either } from '@core/types';
import type { ErrorData } from '@core/errors';

/**
 * Tasa oficial del BCV del día (USD -> VES).
 * `date` es la fecha de vigencia informada por la fuente (YYYY-MM-DD).
 */
export interface ExchangeRate {
  readonly rate: number;
  readonly date: string;
}

export interface IExchangeRateProvider {
  getCurrent(): Promise<Either<ErrorData, ExchangeRate>>;
}
