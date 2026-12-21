import { Global, Module } from '@nestjs/common';
import { EXCHANGE_RATE_TOKENS } from '../../application/dependency-tokens/exchange-rate.tokens';
import { PostgresExchangeRateRepository } from '../postgres/exchange-rate.repository.postgres';
import { DolarApiExchangeRateAdapter } from '../dolarapi/dolar-api-exchange-rate.adapter';

@Global()
@Module({
  providers: [
    PostgresExchangeRateRepository,
    {
      provide: EXCHANGE_RATE_TOKENS.REPOSITORY,
      useExisting: PostgresExchangeRateRepository,
    },
    DolarApiExchangeRateAdapter,
    {
      provide: EXCHANGE_RATE_TOKENS.PROVIDER,
      useExisting: DolarApiExchangeRateAdapter,
    },
  ],
  exports: [EXCHANGE_RATE_TOKENS.PROVIDER, EXCHANGE_RATE_TOKENS.REPOSITORY],
})
export class ExchangeRateModule {}
