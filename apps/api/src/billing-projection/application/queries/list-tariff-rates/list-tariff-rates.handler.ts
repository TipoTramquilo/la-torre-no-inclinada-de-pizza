import { Inject, Injectable } from '@nestjs/common';
import { Either } from '@core/types';
import type { ErrorData } from '@core/errors';
import type { IQueryHandler } from '@core/application/cqrs/query-handler.interface';
import { QueryHandler } from '@core/infrastructure/cqrs/decorators/query-handler.decorator';
import { Log } from '@core/application/aspects/log/log.decorator';
import { RequestContext } from '@core/infrastructure/context/request-context';
import type { TariffRateContract } from '@almacen/contracts';
import { BILLING_PROJECTION_TOKENS } from '../../dependency-tokens/billing-projection.tokens';
import type { IPreliquidationRepository } from '../../ports/i-preliquidation-repository.interface';
import { ListTariffRatesQuery } from './list-tariff-rates.query';

@Injectable()
@Log()
@QueryHandler(ListTariffRatesQuery)
export class ListTariffRatesHandler
  implements IQueryHandler<ListTariffRatesQuery, TariffRateContract[]>
{
  public constructor(
    @Inject(BILLING_PROJECTION_TOKENS.REPOSITORY)
    private readonly repository: IPreliquidationRepository,
  ) {}

  public async execute(
    query: ListTariffRatesQuery,
  ): Promise<Either<ErrorData, TariffRateContract[]>> {
    const actor = RequestContext.get()?.actor;
    const loaded = await this.repository.listTariffRates(query.warehouseId ?? actor?.warehouseId);
    if (loaded.isLeft()) return Either.left(loaded.getLeft());

    return Either.right(
      loaded.getRight().map((r) => ({
        id: r.id,
        warehouseId: r.warehouseId,
        code: r.code,
        name: r.name,
        priceUsd: r.priceUsd,
        isActive: r.isActive,
        createdAt: r.createdAt.toISOString(),
      })),
    );
  }
}
