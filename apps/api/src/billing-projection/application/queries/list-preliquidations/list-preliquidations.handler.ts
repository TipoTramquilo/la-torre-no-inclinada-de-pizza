import { Inject, Injectable } from '@nestjs/common';
import { Either } from '@core/types';
import type { ErrorData } from '@core/errors';
import type { IQueryHandler } from '@core/application/cqrs/query-handler.interface';
import { QueryHandler } from '@core/infrastructure/cqrs/decorators/query-handler.decorator';
import { Log } from '@core/application/aspects/log/log.decorator';
import { RequestContext } from '@core/infrastructure/context/request-context';
import { BILLING_PROJECTION_TOKENS } from '../../dependency-tokens/billing-projection.tokens';
import type { IPreliquidationRepository } from '../../ports/i-preliquidation-repository.interface';
import type { PreliquidationsPageContract } from '@almacen/contracts';
import { toPreliquidationReadModel } from '../../dtos/queries/preliquidation.read-model.dto';
import { ListPreliquidationsQuery } from './list-preliquidations.query';

@Injectable()
@Log()
@QueryHandler(ListPreliquidationsQuery)
export class ListPreliquidationsHandler implements IQueryHandler<
  ListPreliquidationsQuery,
  PreliquidationsPageContract
> {
  public constructor(
    @Inject(BILLING_PROJECTION_TOKENS.REPOSITORY)
    private readonly repository: IPreliquidationRepository,
  ) {}

  public async execute(
    query: ListPreliquidationsQuery,
  ): Promise<Either<ErrorData, PreliquidationsPageContract>> {
    const actor = RequestContext.get()?.actor;
    const isCustomsAgent = actor?.role === 'CUSTOMS_AGENT';
    const isGlobalWarehouseRole =
      actor?.role === 'ADMINISTRATION' ||
      actor?.role === 'MANAGEMENT' ||
      actor?.role === 'EXECUTIVE';
    const warehouseId = isGlobalWarehouseRole
      ? (query.warehouseId ?? actor?.warehouseId)
      : (actor?.warehouseId ?? query.warehouseId);

    const loaded = await this.repository.findAll({
      warehouseId,
      customsAgentId: isCustomsAgent ? actor.id : undefined,
      status: query.status,
      sortOrder: query.sortOrder,
      search: query.search,
      cursor: query.cursor,
      limit: query.limit,
    });

    if (loaded.isLeft()) return Either.left(loaded.getLeft());
    const page = loaded.getRight();
    return Either.right({
      items: page.items.map(toPreliquidationReadModel),
      nextCursor: page.nextCursor,
      hasMore: page.hasMore,
      summary: page.summary,
    });
  }
}
