import { Inject, Injectable } from '@nestjs/common';
import { Either } from '@core/types';
import type { ErrorData } from '@core/errors';
import type { IQueryHandler } from '@core/application/cqrs/query-handler.interface';
import { QueryHandler } from '@core/infrastructure/cqrs/decorators/query-handler.decorator';
import { Log } from '@core/application/aspects/log/log.decorator';
import { RequestContext } from '@core/infrastructure/context/request-context';
import type { SealingActContract } from '@almacen/contracts';
import { YARD_SERVICES_TOKENS } from '../../dependency-tokens/yard-services.tokens';
import type { IYardServicesRepository } from '../../ports/i-yard-services-repository.interface';
import { ListSealingActsQuery } from './list-sealing-acts.query';

@Injectable()
@Log()
@QueryHandler(ListSealingActsQuery)
export class ListSealingActsHandler implements IQueryHandler<
  ListSealingActsQuery,
  SealingActContract[]
> {
  public constructor(
    @Inject(YARD_SERVICES_TOKENS.REPOSITORY)
    private readonly repository: IYardServicesRepository,
  ) {}

  public async execute(
    query: ListSealingActsQuery,
  ): Promise<Either<ErrorData, SealingActContract[]>> {
    const actor = RequestContext.get()?.actor;
    const result = await this.repository.listSealingActs(query.warehouseId ?? actor?.warehouseId);
    if (result.isLeft()) return Either.left(result.getLeft());

    return Either.right(
      result.getRight().map((r) => ({
        id: r.id,
        warehouseId: r.warehouseId,
        containerId: r.containerId,
        containerSiglas: r.containerSiglas,
        previousSealCode: r.previousSealCode,
        newSealCode: r.newSealCode,
        reason: r.reason,
        issuedAt: r.issuedAt.toISOString(),
      })),
    );
  }
}
