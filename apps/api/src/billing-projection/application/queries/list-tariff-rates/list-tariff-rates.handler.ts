import { Inject, Injectable } from '@nestjs/common';
import { Either } from '@core/types';
import type { ErrorData } from '@core/errors';
import type { IQueryHandler } from '@core/application/cqrs/query-handler.interface';
import { QueryHandler } from '@core/infrastructure/cqrs/decorators/query-handler.decorator';
import { Log } from '@core/application/aspects/log/log.decorator';
import { RequestContext } from '@core/infrastructure/context/request-context';
import type { TariffRateContract } from '@almacen/contracts';
import { EXCHANGE_RATE_TOKENS } from '../../../../exchange-rate/application/dependency-tokens/exchange-rate.tokens';
import type { IExchangeRateProvider } from '../../../../exchange-rate/application/ports/i-exchange-rate-provider.interface';
import { BILLING_PROJECTION_TOKENS } from '../../dependency-tokens/billing-projection.tokens';
import type { IPreliquidationRepository } from '../../ports/i-preliquidation-repository.interface';
import { ListTariffRatesQuery } from './list-tariff-rates.query';

function round2(value: number): number {
  return Math.round(value * 100) / 100;
}

@Injectable()
@Log()
@QueryHandler(ListTariffRatesQuery)
export class ListTariffRatesHandler implements IQueryHandler<
  ListTariffRatesQuery,
  TariffRateContract[]
> {
  public constructor(
    @Inject(BILLING_PROJECTION_TOKENS.REPOSITORY)
    private readonly repository: IPreliquidationRepository,
    @Inject(EXCHANGE_RATE_TOKENS.PROVIDER)
    private readonly exchangeRateProvider: IExchangeRateProvider,
  ) {}

  public async execute(
    query: ListTariffRatesQuery,
  ): Promise<Either<ErrorData, TariffRateContract[]>> {
    const actor = RequestContext.get()?.actor;
    const loaded = await this.repository.listTariffRates(
      query.warehouseId ?? actor?.warehouseId,
      query.includeInactive,
    );
    if (loaded.isLeft()) return Either.left(loaded.getLeft());

    const rateRes = await this.exchangeRateProvider.getCurrent();
    const bcvRate = rateRes.isRight() ? rateRes.getRight().rate : null;

    return Either.right(
      loaded.getRight().map((r) => {
        const item: TariffRateContract = {
          id: r.id,
          warehouseId: r.warehouseId,
          code: r.code,
          name: r.name,
          kind: r.kind,
          priceUsd: r.priceUsd,
          isActive: r.isActive,
          createdAt: r.createdAt.toISOString(),
        };
        if (bcvRate !== null) {
          item.priceVes = round2(r.priceUsd * bcvRate);
        }
        return item;
      }),
    );
  }
}
