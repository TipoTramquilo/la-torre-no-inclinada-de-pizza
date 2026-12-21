import { Inject, Injectable } from '@nestjs/common';
import { Either } from '@core/types';
import type { ErrorData } from '@core/errors';
import type { IQueryHandler } from '@core/application/cqrs/query-handler.interface';
import { QueryHandler } from '@core/infrastructure/cqrs/decorators/query-handler.decorator';
import { Log } from '@core/application/aspects/log/log.decorator';
import { RequestContext } from '@core/infrastructure/context/request-context';
import type { YardServiceCatalogItemContract } from '@almacen/contracts';
import { YARD_SERVICES_TOKENS } from '../../dependency-tokens/yard-services.tokens';
import type { IYardServicesRepository } from '../../ports/i-yard-services-repository.interface';
import { ListYardServiceCatalogQuery } from './list-catalog.query';

@Injectable()
@Log()
@QueryHandler(ListYardServiceCatalogQuery)
export class ListYardServiceCatalogHandler implements IQueryHandler<
  ListYardServiceCatalogQuery,
  YardServiceCatalogItemContract[]
> {
  public constructor(
    @Inject(YARD_SERVICES_TOKENS.REPOSITORY)
    private readonly repository: IYardServicesRepository,
  ) {}

  public async execute(
    query: ListYardServiceCatalogQuery,
  ): Promise<Either<ErrorData, YardServiceCatalogItemContract[]>> {
    const actor = RequestContext.get()?.actor;
    const result = await this.repository.listCatalogItems(
      query.warehouseId ?? actor?.warehouseId,
      query.includeInactive,
    );
    if (result.isLeft()) return Either.left(result.getLeft());

    return Either.right(
      result.getRight().map((r) => ({
        id: r.id,
        warehouseId: r.warehouseId,
        code: r.code,
        name: r.name,
        providerType: r.providerType,
        defaultProviderName: r.defaultProviderName,
        priceUsd: r.priceUsd,
        isActive: r.isActive,
        createdAt: r.createdAt.toISOString(),
        updatedAt: r.updatedAt.toISOString(),
      })),
    );
  }
}
