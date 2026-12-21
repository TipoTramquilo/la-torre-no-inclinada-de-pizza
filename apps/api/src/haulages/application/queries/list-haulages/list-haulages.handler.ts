import { Inject, Injectable } from '@nestjs/common';
import { Either } from '@core/types';
import type { ErrorData } from '@core/errors';
import type { IQueryHandler } from '@core/application/cqrs/query-handler.interface';
import { QueryHandler } from '@core/infrastructure/cqrs/decorators/query-handler.decorator';
import { Log } from '@core/application/aspects/log/log.decorator';
import { RequestContext } from '@core/infrastructure/context/request-context';
import { HAULAGES_TOKENS } from '../../dependency-tokens/haulages.tokens';
import type { IHaulageRepository } from '../../ports/i-haulage-repository.interface';
import {
  toHaulageReadModel,
  type HaulageReadModel,
} from '../../dtos/queries/haulage.read-model.dto';
import { ListHaulagesQuery } from './list-haulages.query';

@Injectable()
@Log()
@QueryHandler(ListHaulagesQuery)
export class ListHaulagesHandler implements IQueryHandler<ListHaulagesQuery, HaulageReadModel[]> {
  public constructor(
    @Inject(HAULAGES_TOKENS.REPOSITORY)
    private readonly haulageRepository: IHaulageRepository,
  ) {}

  public async execute(query: ListHaulagesQuery): Promise<Either<ErrorData, HaulageReadModel[]>> {
    const actor = RequestContext.get()?.actor;
    const warehouseId = query.warehouseId ?? actor?.warehouseId;

    const loaded = await this.haulageRepository.findAll({
      warehouseId,
      carrierType: query.carrierType,
      status: query.status,
      search: query.search,
    });

    if (loaded.isLeft()) return Either.left(loaded.getLeft());
    return Either.right(loaded.getRight().map(toHaulageReadModel));
  }
}
