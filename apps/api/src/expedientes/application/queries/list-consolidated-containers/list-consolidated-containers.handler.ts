import { Inject, Injectable } from '@nestjs/common';
import type { Either } from '@core/types';
import type { ErrorData } from '@core/errors';
import type { IQueryHandler } from '@core/application/cqrs/query-handler.interface';
import { QueryHandler } from '@core/infrastructure/cqrs/decorators/query-handler.decorator';
import { Log } from '@core/application/aspects/log/log.decorator';
import { Authorize } from '@core/application/aspects/auth/authorize.decorator';
import { RequestContext } from '@core/infrastructure/context/request-context';
import type { ConsolidatedContainerItemContract } from '@almacen/contracts';
import { OperationsOrAdminAuthorizer } from '../../authorizers/expediente.authorizers';
import { EXPEDIENTES_TOKENS } from '../../dependency-tokens/expedientes.tokens';
import type { IExpedienteRepository } from '../../ports/i-expediente-repository.interface';
import { ListConsolidatedContainersQuery } from './list-consolidated-containers.query';

@Injectable()
@Log()
@Authorize(OperationsOrAdminAuthorizer)
@QueryHandler(ListConsolidatedContainersQuery)
export class ListConsolidatedContainersHandler implements IQueryHandler<
  ListConsolidatedContainersQuery,
  ConsolidatedContainerItemContract[]
> {
  public constructor(
    @Inject(EXPEDIENTES_TOKENS.REPOSITORY)
    private readonly expedienteRepository: IExpedienteRepository,
  ) {}

  public execute(
    query: ListConsolidatedContainersQuery,
  ): Promise<Either<ErrorData, ConsolidatedContainerItemContract[]>> {
    const actor = RequestContext.get()?.actor;
    const warehouseId = query.warehouseId ?? actor?.warehouseId;
    return this.expedienteRepository.findConsolidatedContainers({
      warehouseId,
      vesselName: query.vesselName,
      voyageNumber: query.voyageNumber,
    });
  }
}
