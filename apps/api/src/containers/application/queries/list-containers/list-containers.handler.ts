import { Inject, Injectable } from '@nestjs/common';
import { Either } from '@core/types';
import type { ErrorData } from '@core/errors';
import type { IQueryHandler } from '@core/application/cqrs/query-handler.interface';
import { QueryHandler } from '@core/infrastructure/cqrs/decorators/query-handler.decorator';
import { Log } from '@core/application/aspects/log/log.decorator';
import { RequestContext } from '@core/infrastructure/context/request-context';
import { CONTAINERS_TOKENS } from '../../dependency-tokens/containers.tokens';
import type { IContainerRepository } from '../../ports/i-container-repository.interface';
import {
  toContainerReadModel,
  type ContainerReadModel,
} from '../../dtos/queries/container.read-model.dto';
import { ListContainersQuery } from './list-containers.query';

@Injectable()
@Log()
@QueryHandler(ListContainersQuery)
export class ListContainersHandler
  implements IQueryHandler<ListContainersQuery, ContainerReadModel[]>
{
  public constructor(
    @Inject(CONTAINERS_TOKENS.REPOSITORY)
    private readonly containerRepository: IContainerRepository,
  ) {}

  public async execute(
    query: ListContainersQuery,
  ): Promise<Either<ErrorData, ContainerReadModel[]>> {
    const actor = RequestContext.get()?.actor;
    const isCustomsAgent = actor?.role === 'CUSTOMS_AGENT';
    const warehouseId = query.warehouseId ?? actor?.warehouseId;

    const loaded = await this.containerRepository.findAll({
      warehouseId,
      expedienteId: query.expedienteId,
      customsAgentId: isCustomsAgent ? actor.id : undefined,
      status: query.status,
      search: query.search,
    });

    if (loaded.isLeft()) return Either.left(loaded.getLeft());
    return Either.right(loaded.getRight().map(toContainerReadModel));
  }
}
