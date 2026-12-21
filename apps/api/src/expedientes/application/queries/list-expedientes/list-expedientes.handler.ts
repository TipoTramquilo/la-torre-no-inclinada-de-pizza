import { Inject, Injectable } from '@nestjs/common';
import { Either } from '@core/types';
import type { ErrorData } from '@core/errors';
import type { IQueryHandler } from '@core/application/cqrs/query-handler.interface';
import { QueryHandler } from '@core/infrastructure/cqrs/decorators/query-handler.decorator';
import { Log } from '@core/application/aspects/log/log.decorator';
import { RequestContext } from '@core/infrastructure/context/request-context';
import { EXPEDIENTES_TOKENS } from '../../dependency-tokens/expedientes.tokens';
import type { IExpedienteRepository } from '../../ports/i-expediente-repository.interface';
import type { ExpedienteReadModel } from '../../dtos/queries/expediente.read-model.dto';
import { ListExpedientesQuery } from './list-expedientes.query';

@Injectable()
@Log()
@QueryHandler(ListExpedientesQuery)
export class ListExpedientesHandler
  implements IQueryHandler<ListExpedientesQuery, ExpedienteReadModel[]>
{
  public constructor(
    @Inject(EXPEDIENTES_TOKENS.REPOSITORY)
    private readonly expedienteRepository: IExpedienteRepository,
  ) {}

  public async execute(
    query: ListExpedientesQuery,
  ): Promise<Either<ErrorData, ExpedienteReadModel[]>> {
    const actor = RequestContext.get()?.actor;
    const isCustomsAgent = actor?.role === 'CUSTOMS_AGENT';
    const warehouseId = query.warehouseId ?? actor?.warehouseId;

    const loaded = await this.expedienteRepository.findAll({
      warehouseId,
      customsAgentId: isCustomsAgent ? actor.id : undefined,
      status: query.status,
      search: query.search,
    });

    if (loaded.isLeft()) return Either.left(loaded.getLeft());

    return Either.right(
      loaded.getRight().map((record) => ({
        id: record.id,
        warehouseId: record.warehouseId,
        correlative: record.correlative,
        masterBl: record.masterBl,
        vesselName: record.vesselName,
        voyageNumber: record.voyageNumber,
        shippingLine: record.shippingLine,
        entryModality: record.entryModality,
        cargoType: record.cargoType,
        customsAgentId: record.customsAgentId,
        consigneeName: record.consigneeName,
        seniatRequestNumber: record.seniatRequestNumber,
        status: record.status,
        houseBlsCount: record.houseBlsCount,
        createdAt: record.createdAt.toISOString(),
        updatedAt: record.updatedAt.toISOString(),
      })),
    );
  }
}
