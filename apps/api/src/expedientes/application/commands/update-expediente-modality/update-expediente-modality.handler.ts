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
import { OperationsOrAdminAuthorizer } from '../../authorizers/expediente.authorizers';
import { EXPEDIENTES_TOKENS } from '../../dependency-tokens/expedientes.tokens';
import type { IExpedienteRepository } from '../../ports/i-expediente-repository.interface';
import type { CreateExpedienteResponse } from '../../dtos/commands/expediente.response.dto';
import { UpdateExpedienteModalityCommand } from './update-expediente-modality.command';

@Injectable()
@Log()
@Authorize(OperationsOrAdminAuthorizer)
@Audit<UpdateExpedienteModalityCommand>({
  action: 'EXPEDIENTE_MODALITY_UPDATED',
  resourceType: 'Expediente',
  resourceIdFrom: (cmd) => cmd.expedienteId,
})
@CommandHandler(UpdateExpedienteModalityCommand)
export class UpdateExpedienteModalityHandler implements ICommandHandler<
  UpdateExpedienteModalityCommand,
  CreateExpedienteResponse
> {
  public constructor(
    @Inject(EXPEDIENTES_TOKENS.REPOSITORY)
    private readonly expedienteRepository: IExpedienteRepository,
  ) {}

  public async execute(
    command: UpdateExpedienteModalityCommand,
  ): Promise<Either<ErrorData, CreateExpedienteResponse>> {
    const updated = await this.expedienteRepository.updateEntryModality(
      command.expedienteId,
      command.entryModality,
    );
    if (updated.isLeft()) return Either.left(updated.getLeft());

    const record = updated.getRight();
    if (!record) {
      return Either.left(
        AppErrorFactory.notFound(
          createApplicationContext('updateExpedienteModality', {
            resourceType: 'Expediente',
            resourceTargetId: command.expedienteId,
          }),
          APPLICATION_ERROR_MESSAGES.EXPEDIENTE_NOT_FOUND,
        ),
      );
    }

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
      houseBlsCount: record.houseBlsCount,
      createdAt: record.createdAt.toISOString(),
      updatedAt: record.updatedAt.toISOString(),
    });
  }
}
