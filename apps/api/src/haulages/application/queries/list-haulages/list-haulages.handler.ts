import { Inject, Injectable } from '@nestjs/common';
import { Either } from '@core/types';
import type { ErrorData } from '@core/errors';
import type { IQueryHandler } from '@core/application/cqrs/query-handler.interface';
import { QueryHandler } from '@core/infrastructure/cqrs/decorators/query-handler.decorator';
import { Log } from '@core/application/aspects/log/log.decorator';
import { RequestContext } from '@core/infrastructure/context/request-context';
import type { HaulagesPageContract } from '@almacen/contracts';
import { HAULAGES_TOKENS } from '../../dependency-tokens/haulages.tokens';
import type { IHaulageRepository } from '../../ports/i-haulage-repository.interface';
import { toHaulageReadModel } from '../../dtos/queries/haulage.read-model.dto';
import { ListHaulagesQuery } from './list-haulages.query';

@Injectable()
@Log()
@QueryHandler(ListHaulagesQuery)
export class ListHaulagesHandler implements IQueryHandler<ListHaulagesQuery, HaulagesPageContract> {
  public constructor(
    @Inject(HAULAGES_TOKENS.REPOSITORY)
    private readonly haulageRepository: IHaulageRepository,
  ) {}

  public async execute(query: ListHaulagesQuery): Promise<Either<ErrorData, HaulagesPageContract>> {
    const actor = RequestContext.get()?.actor;
    const warehouseId = query.warehouseId ?? actor?.warehouseId;

    const loaded = await this.haulageRepository.findAll({
      warehouseId,
      carrierType: query.carrierType,
      status: query.status,
      date: query.date,
      sortOrder: query.sortOrder,
      search: query.search,
      limit: query.limit,
      cursor: query.cursor,
    });

    if (loaded.isLeft()) return Either.left(loaded.getLeft());
    const page = loaded.getRight();
    return Either.right({
      items: page.items.map(toHaulageReadModel),
      nextCursor: page.nextCursor,
      hasMore: page.hasMore,
      limit: page.limit,
      summary: page.summary,
    });
  }
}
