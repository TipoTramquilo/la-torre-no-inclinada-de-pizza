import { Inject, Injectable } from '@nestjs/common';
import { Either } from '@core/types';
import { DatabaseType, ERROR_TOKENS } from '@core/errors';
import type { ErrorData, IDatabaseErrorContext, IInfrastructureErrorMapper } from '@core/errors';
import { APPLICATION_CORE_TOKENS } from '@core/application/dependency-tokens/core.tokens';
import type { IIdGenerator } from '@core/application/ports/i-id-generator.interface';
import { PostgresClient } from '../../../database/infrastructure/postgres/client/postgres.client';
import type { ExchangeRate } from '../../application/ports/i-exchange-rate-provider.interface';
import type {
  IExchangeRateRepository,
  StoredExchangeRate,
} from '../../application/ports/i-exchange-rate-repository.interface';
import { EXCHANGE_RATE_SQL } from './constants/exchange-rate.postgres-constants';

interface ExchangeRateRow {
  rate: number;
  effective_date: string;
  fetched_on: string;
}

@Injectable()
export class PostgresExchangeRateRepository implements IExchangeRateRepository {
  public constructor(
    private readonly db: PostgresClient,
    @Inject(APPLICATION_CORE_TOKENS.UTILS.ID_GENERATOR)
    private readonly idGenerator: IIdGenerator<string>,
    @Inject(ERROR_TOKENS.MAPPERS.POSTGRES)
    private readonly pgErrorMapper: IInfrastructureErrorMapper<unknown, IDatabaseErrorContext>,
  ) {}

  public findLatest(): Promise<Either<ErrorData, StoredExchangeRate | undefined>> {
    return Either.tryCatchAsync(
      async () => {
        const result = await this.db.query<ExchangeRateRow>(EXCHANGE_RATE_SQL.FIND_LATEST);
        const row = result.rows[0];
        if (!row) return undefined;
        return {
          rate: row.rate,
          date: row.effective_date,
          fetchedOn: row.fetched_on,
        };
      },
      (error) => this.pgErrorMapper.toErrorData(error, this.ctx('findLatest')),
    );
  }

  public upsert(rate: ExchangeRate): Promise<Either<ErrorData, void>> {
    return Either.tryCatchAsync(
      async () => {
        await this.db.query(EXCHANGE_RATE_SQL.UPSERT, [
          this.idGenerator.generateId(),
          rate.rate,
          rate.date,
        ]);
      },
      (error) => this.pgErrorMapper.toErrorData(error, this.ctx('upsert')),
    );
  }

  private ctx(operation: string): IDatabaseErrorContext {
    return {
      databaseType: DatabaseType.POSTGRES,
      adapterName: PostgresExchangeRateRepository.name,
      portName: 'IExchangeRateRepository',
      operation,
      module: 'exchange-rate',
    };
  }
}
