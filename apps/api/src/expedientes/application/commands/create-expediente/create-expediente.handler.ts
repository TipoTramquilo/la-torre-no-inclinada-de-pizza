import { Inject, Injectable } from '@nestjs/common';
import { Either } from '@core/types';
import { AppErrorFactory, createApplicationContext } from '@core/errors';
import type { ErrorData } from '@core/errors';
import { APPLICATION_ERROR_MESSAGES } from '@core/errors/contracts/application/application-error-messages';
import type { ICommandHandler } from '@core/application/cqrs/command-handler.interface';
import { CommandHandler } from '@core/infrastructure/cqrs/decorators/command-handler.decorator';
import { Log } from '@core/application/aspects/log/log.decorator';
import { Authorize } from '@core/application/aspects/auth/authorize.decorator';
import { Audit } from '@core/application/aspects/audit/audit.decorator';
import { APPLICATION_CORE_TOKENS } from '@core/application/dependency-tokens/core.tokens';
import type { IIdGenerator } from '@core/application/ports/i-id-generator.interface';
import { CreateExpedienteAuthorizer } from '../../authorizers/expediente.authorizers';
import { EXPEDIENTES_TOKENS } from '../../dependency-tokens/expedientes.tokens';
import type {
  ExpedienteRecord,
  IExpedienteRepository,
} from '../../ports/i-expediente-repository.interface';
import type { CreateExpedienteResponse } from '../../dtos/commands/expediente.response.dto';
import { CreateExpedienteCommand } from './create-expediente.command';

function toExpedienteReadModel(record: ExpedienteRecord): CreateExpedienteResponse {
  return {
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
  };
}

@Injectable()
@Log()
@Authorize(CreateExpedienteAuthorizer)
@Audit<CreateExpedienteCommand>({
  action: 'EXPEDIENTE_CREATED',
  resourceType: 'Expediente',
  resourceIdFrom: (cmd) => cmd.masterBl,
  warehouseIdFrom: (cmd) => cmd.warehouseId,
})
@CommandHandler(CreateExpedienteCommand)
export class CreateExpedienteHandler
  implements ICommandHandler<CreateExpedienteCommand, CreateExpedienteResponse>
{
  public constructor(
    @Inject(EXPEDIENTES_TOKENS.REPOSITORY)
    private readonly expedienteRepository: IExpedienteRepository,
    @Inject(APPLICATION_CORE_TOKENS.UTILS.ID_GENERATOR)
    private readonly idGenerator: IIdGenerator<string>,
  ) {}

  public async execute(
    command: CreateExpedienteCommand,
  ): Promise<Either<ErrorData, CreateExpedienteResponse>> {
    const saved = await this.expedienteRepository.create({
      id: this.idGenerator.generateId(),
      warehouseId: command.warehouseId,
      masterBl: command.masterBl,
      vesselName: command.vesselName,
      voyageNumber: command.voyageNumber,
      shippingLine: command.shippingLine,
      entryModality: command.entryModality,
      cargoType: command.cargoType,
      customsAgentId: command.customsAgentId,
      consigneeName: command.consigneeName,
    });

    if (saved.isLeft()) {
      const err = saved.getLeft();
      if (err.code === 'DUPLICATE_RESOURCE_CONSTRAINT') {
        return Either.left(
          AppErrorFactory.conflict(
            createApplicationContext('createExpediente', {
              resourceType: 'Expediente',
              resourceTargetId: command.masterBl,
            }),
            APPLICATION_ERROR_MESSAGES.EXPEDIENTE_MASTER_BL_ALREADY_EXISTS(command.masterBl),
          ),
        );
      }
      if (err.code === 'FOREIGN_KEY_CONSTRAINT') {
        return Either.left(
          AppErrorFactory.notFound(
            createApplicationContext('createExpediente', {
              resourceType: 'Warehouse',
              resourceTargetId: command.warehouseId,
            }),
            APPLICATION_ERROR_MESSAGES.WAREHOUSE_NOT_FOUND,
          ),
        );
      }
      return Either.left(err);
    }

    return Either.right(toExpedienteReadModel(saved.getRight()));
  }
}
