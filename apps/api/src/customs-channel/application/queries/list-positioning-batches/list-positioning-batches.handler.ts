import { Inject, Injectable } from '@nestjs/common';
import { Either } from '@core/types';
import type { ErrorData } from '@core/errors';
import type { IQueryHandler } from '@core/application/cqrs/query-handler.interface';
import { QueryHandler } from '@core/infrastructure/cqrs/decorators/query-handler.decorator';
import { Log } from '@core/application/aspects/log/log.decorator';
import { RequestContext } from '@core/infrastructure/context/request-context';
import type { PositioningBatchesPageContract } from '@almacen/contracts';
import { CUSTOMS_CHANNEL_TOKENS } from '../../dependency-tokens/customs-channel.tokens';
import type { ICustomsChannelRepository } from '../../ports/i-customs-channel-repository.interface';
import { ListPositioningBatchesQuery } from './list-positioning-batches.query';

@Injectable()
@Log()
@QueryHandler(ListPositioningBatchesQuery)
export class ListPositioningBatchesHandler implements IQueryHandler<
  ListPositioningBatchesQuery,
  PositioningBatchesPageContract
> {
  public constructor(
    @Inject(CUSTOMS_CHANNEL_TOKENS.REPOSITORY)
    private readonly repository: ICustomsChannelRepository,
  ) {}

  public async execute(
    query: ListPositioningBatchesQuery,
  ): Promise<Either<ErrorData, PositioningBatchesPageContract>> {
    const actor = RequestContext.get()?.actor;
    const warehouseId = query.warehouseId ?? actor?.warehouseId;

    const loaded = await this.repository.listPositioningBatches({
      warehouseId,
      scheduledFor: query.scheduledFor,
      limit: query.limit,
      cursor: query.cursor,
    });
    if (loaded.isLeft()) return Either.left(loaded.getLeft());

    const page = loaded.getRight();
    return Either.right({
      items: page.items.map((b) => ({
        id: b.id,
        warehouseId: b.warehouseId,
        scheduledFor: b.scheduledFor,
        sourceFileName: b.sourceFileName,
        totalRequested: b.totalRequested,
        matchedInYard: b.matchedInYard,
        notInYard: b.notInYard,
        createdAt: b.createdAt.toISOString(),
      })),
      nextCursor: page.nextCursor,
      hasMore: page.hasMore,
      limit: page.limit,
      summary: page.summary,
    });
  }
}
