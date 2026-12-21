import { Inject, Injectable } from '@nestjs/common';
import { Either } from '@core/types';
import type { ErrorData } from '@core/errors';
import type { IQueryHandler } from '@core/application/cqrs/query-handler.interface';
import { QueryHandler } from '@core/infrastructure/cqrs/decorators/query-handler.decorator';
import { Log } from '@core/application/aspects/log/log.decorator';
import { RequestContext } from '@core/infrastructure/context/request-context';
import { BILLING_PROJECTION_TOKENS } from '../../dependency-tokens/billing-projection.tokens';
import type { IPreliquidationRepository } from '../../ports/i-preliquidation-repository.interface';
import {
  toPreliquidationReadModel,
  type PreliquidationReadModel,
} from '../../dtos/queries/preliquidation.read-model.dto';
import { ListPreliquidationsQuery } from './list-preliquidations.query';

@Injectable()
@Log()
@QueryHandler(ListPreliquidationsQuery)
export class ListPreliquidationsHandler
  implements IQueryHandler<ListPreliquidationsQuery, PreliquidationReadModel[]>
{
  public constructor(
    @Inject(BILLING_PROJECTION_TOKENS.REPOSITORY)
    private readonly repository: IPreliquidationRepository,
  ) {}

  public async execute(
    query: ListPreliquidationsQuery,
  ): Promise<Either<ErrorData, PreliquidationReadModel[]>> {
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
      search: query.search,
    });

    if (loaded.isLeft()) return Either.left(loaded.getLeft());
    return Either.right(loaded.getRight().map(toPreliquidationReadModel));
  }
}
