import { Inject, Injectable } from '@nestjs/common';
import { Either } from '@core/types';
import { AppErrorFactory, createApplicationContext } from '@core/errors';
import type { ErrorData } from '@core/errors';
import { APPLICATION_ERROR_MESSAGES } from '@core/errors/contracts/application/application-error-messages';
import type { IQueryHandler } from '@core/application/cqrs/query-handler.interface';
import { QueryHandler } from '@core/infrastructure/cqrs/decorators/query-handler.decorator';
import { Log } from '@core/application/aspects/log/log.decorator';
import { RequestContext } from '@core/infrastructure/context/request-context';
import { EXPEDIENTES_TOKENS } from '../../dependency-tokens/expedientes.tokens';
import type { IExpedienteRepository } from '../../ports/i-expediente-repository.interface';
import type { ExpedienteDetailReadModel } from '../../dtos/queries/expediente.read-model.dto';
import { GetExpedienteByIdQuery } from './get-expediente-by-id.query';

@Injectable()
@Log()
@QueryHandler(GetExpedienteByIdQuery)
export class GetExpedienteByIdHandler
  implements IQueryHandler<GetExpedienteByIdQuery, ExpedienteDetailReadModel>
{
  public constructor(
    @Inject(EXPEDIENTES_TOKENS.REPOSITORY)
    private readonly expedienteRepository: IExpedienteRepository,
  ) {}

  public async execute(
    query: GetExpedienteByIdQuery,
  ): Promise<Either<ErrorData, ExpedienteDetailReadModel>> {
    const loaded = await this.expedienteRepository.findById(query.expedienteId);
    if (loaded.isLeft()) return Either.left(loaded.getLeft());

    const record = loaded.getRight();
    const actor = RequestContext.get()?.actor;
    const isForeignAgent =
      actor?.role === 'CUSTOMS_AGENT' && record && record.customsAgentId !== actor.id;

    // Por ownership (http-api-standards.md), un agente aduanal ajeno recibe 404
    if (!record || isForeignAgent) {
      return Either.left(
        AppErrorFactory.notFound(
          createApplicationContext('getExpedienteById', {
            resourceType: 'Expediente',
            resourceTargetId: query.expedienteId,
          }),
          APPLICATION_ERROR_MESSAGES.EXPEDIENTE_NOT_FOUND,
        ),
      );
    }

    const houseBlsResult = await this.expedienteRepository.findHouseBlsByExpedienteId(record.id);
    if (houseBlsResult.isLeft()) return Either.left(houseBlsResult.getLeft());

    return Either.right({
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
      houseBlsCount: houseBlsResult.getRight().length,
      createdAt: record.createdAt.toISOString(),
      updatedAt: record.updatedAt.toISOString(),
      houseBls: houseBlsResult.getRight().map((hbl) => ({
        id: hbl.id,
        expedienteId: hbl.expedienteId,
        houseBlNumber: hbl.houseBlNumber,
        consigneeName: hbl.consigneeName,
        description: hbl.description,
        createdAt: hbl.createdAt.toISOString(),
      })),
    });
  }
}
