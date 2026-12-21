import { Inject, Injectable } from '@nestjs/common';
import { Either } from '@core/types';
import { AppErrorFactory, createApplicationContext } from '@core/errors';
import type { ErrorData } from '@core/errors';
import type { IQueryHandler } from '@core/application/cqrs/query-handler.interface';
import { QueryHandler } from '@core/infrastructure/cqrs/decorators/query-handler.decorator';
import { Log } from '@core/application/aspects/log/log.decorator';
import type { PositioningBatchDetailContract } from '@almacen/contracts';
import { CUSTOMS_CHANNEL_TOKENS } from '../../dependency-tokens/customs-channel.tokens';
import type { ICustomsChannelRepository } from '../../ports/i-customs-channel-repository.interface';
import { GetPositioningBatchDetailQuery } from './get-positioning-batch-detail.query';

@Injectable()
@Log()
@QueryHandler(GetPositioningBatchDetailQuery)
export class GetPositioningBatchDetailHandler implements IQueryHandler<
  GetPositioningBatchDetailQuery,
  PositioningBatchDetailContract
> {
  public constructor(
    @Inject(CUSTOMS_CHANNEL_TOKENS.REPOSITORY)
    private readonly repository: ICustomsChannelRepository,
  ) {}

  public async execute(
    query: GetPositioningBatchDetailQuery,
  ): Promise<Either<ErrorData, PositioningBatchDetailContract>> {
    const loaded = await this.repository.findPositioningBatchDetail(query.batchId);
    if (loaded.isLeft()) return Either.left(loaded.getLeft());

    const detail = loaded.getRight();
    if (!detail) {
      return Either.left(
        AppErrorFactory.notFound(
          createApplicationContext('getPositioningBatchDetail', {
            resourceType: 'PositioningBatch',
            resourceTargetId: query.batchId,
          }),
          'El lote de posicionamiento solicitado no existe.',
        ),
      );
    }

    return Either.right({
      id: detail.id,
      warehouseId: detail.warehouseId,
      scheduledFor: detail.scheduledFor,
      sourceFileName: detail.sourceFileName,
      totalRequested: detail.totalRequested,
      matchedInYard: detail.matchedInYard,
      notInYard: detail.notInYard,
      createdAt: detail.createdAt.toISOString(),
      items: detail.items,
    });
  }
}
